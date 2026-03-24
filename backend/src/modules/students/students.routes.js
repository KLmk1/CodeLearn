import { Router } from 'express';

import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { ApiError } from '../../utils/api-error.js';
import { logAuditEvent } from '../../utils/audit-log.js';
import { hashPassword } from '../../utils/password.js';
import {
  findUserByEmail,
  insertUser,
  normalizeEmail,
} from '../auth/auth.repository.js';
import { assignGroupContestsToStudent } from '../contests/contests.repository.js';
import {
  attachStudentToGroup,
  findGroupById,
} from '../groups/groups.repository.js';
import {
  deleteStudentByIdForTeacher,
  findStudentByIdForTeacher,
  listStudentsForTeacher,
  updateStudentByIdForTeacher,
} from './students.repository.js';

const studentsRouter = Router();

function getRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, `${fieldName} is required`);
  }

  return value.trim();
}

function getOptionalString(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function getRowNumber(value, fallback) {
  const parsedValue = Number(value);

  if (Number.isSafeInteger(parsedValue) && parsedValue > 0) {
    return parsedValue;
  }

  return fallback;
}

function buildStudentName(firstName, lastName, fallbackLogin) {
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  return fullName || fallbackLogin;
}

function getRequiredStudentNameParts(body, fallbackLogin = '') {
  const firstName = getRequiredString(body?.firstName, 'First name');
  const lastName = getRequiredString(body?.lastName, 'Last name');

  return {
    firstName,
    lastName,
    name: buildStudentName(firstName, lastName, fallbackLogin),
  };
}

function parsePositiveInteger(value, fieldName) {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isSafeInteger(parsedValue) || parsedValue <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive integer`);
  }

  return parsedValue;
}

function parsePositiveIntegerList(values, fieldName) {
  if (values === undefined || values === null) {
    return [];
  }

  if (!Array.isArray(values)) {
    throw new ApiError(400, `${fieldName} must be an array`);
  }

  return [...new Set(values.map((value, index) => (
    parsePositiveInteger(value, `${fieldName}[${index}]`)
  )))];
}

function isUniqueViolation(error) {
  return error?.code === '23505';
}

function toStudentPayload(userRecord) {
  return {
    id: Number(userRecord.id),
    name: userRecord.name,
    firstName: userRecord.first_name ?? null,
    lastName: userRecord.last_name ?? null,
    login: userRecord.email,
    email: userRecord.email,
    teacherId:
      userRecord.teacher_id === null || userRecord.teacher_id === undefined
        ? null
        : Number(userRecord.teacher_id),
    createdAt: userRecord.created_at instanceof Date
      ? userRecord.created_at.toISOString()
      : userRecord.created_at,
    updatedAt: userRecord.updated_at instanceof Date
      ? userRecord.updated_at.toISOString()
      : userRecord.updated_at,
  };
}

function getActorAuditDetails(user) {
  return {
    actorId: user.id,
    actorRole: user.role,
    actorLogin: user.login ?? user.email,
  };
}

function getStudentAuditDetails(userRecord) {
  return {
    studentId: Number(userRecord.id),
    studentLogin: userRecord.email,
    studentName: userRecord.name,
  };
}

studentsRouter.use(requireAuth);
studentsRouter.use(requireRole('teacher'));

studentsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const students = await listStudentsForTeacher(req.user.id);
    res.status(200).json(students);
  }),
);

studentsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const login = normalizeEmail(
      getRequiredString(req.body?.login ?? req.body?.email, 'Login'),
    );
    const password = getRequiredString(req.body?.password, 'Password');
    const { firstName, lastName, name } = getRequiredStudentNameParts(req.body, login);

    if (password.length < 6) {
      throw new ApiError(400, 'Password must be at least 6 characters long');
    }

    const existingUser = await findUserByEmail(login);

    if (existingUser) {
      throw new ApiError(409, 'User with this login already exists');
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const passwordHash = await hashPassword(password);
      const insertedUser = await insertUser(
        {
          email: login,
          passwordHash,
          name,
          firstName,
          lastName,
          role: 'student',
          teacherId: req.user.id,
        },
        client,
      );

      await client.query('COMMIT');
      logAuditEvent('users', 'student created', {
        ...getActorAuditDetails(req.user),
        ...getStudentAuditDetails(insertedUser),
        role: 'student',
      });

      res.status(201).json(toStudentPayload(insertedUser));
    } catch (error) {
      await client.query('ROLLBACK');

      if (isUniqueViolation(error)) {
        throw new ApiError(409, 'User with this login already exists');
      }

      throw error;
    } finally {
      client.release();
    }
  }),
);

studentsRouter.post(
  '/import',
  asyncHandler(async (req, res) => {
    const rawStudents = Array.isArray(req.body?.students) ? req.body.students : null;
    const groupIds = parsePositiveIntegerList(req.body?.groupIds, 'Group ids');

    if (!rawStudents || rawStudents.length === 0) {
      throw new ApiError(400, 'Students list is required');
    }

    if (rawStudents.length > 500) {
      throw new ApiError(400, 'You can import up to 500 students at once');
    }

    const importGroups = [];

    for (const groupId of groupIds) {
      const group = await findGroupById(groupId);

      if (!group) {
        throw new ApiError(404, `Group with id ${groupId} was not found`);
      }

      if (group.teacherId !== req.user.id) {
        throw new ApiError(403, 'You can only import students into your groups');
      }

      importGroups.push(group);
    }

    const createdStudents = [];
    const errors = [];
    const seenLogins = new Set();
    const client = await pool.connect();

    try {
      for (const [index, rawStudent] of rawStudents.entries()) {
        const rowNumber = getRowNumber(rawStudent?.rowNumber, index + 2);
        const firstName = getOptionalString(rawStudent?.firstName);
        const lastName = getOptionalString(rawStudent?.lastName);
        const rawLogin = getOptionalString(rawStudent?.login ?? rawStudent?.email);
        const password = getOptionalString(rawStudent?.password);

        if (!firstName || !lastName || !rawLogin || !password) {
          errors.push({
            rowNumber,
            login: rawLogin || null,
            message: 'Each row must contain first name, last name, login and password',
          });
          continue;
        }

        if (password.length < 6) {
          errors.push({
            rowNumber,
            login: rawLogin,
            message: 'Password must be at least 6 characters long',
          });
          continue;
        }

        const login = normalizeEmail(rawLogin);

        if (seenLogins.has(login)) {
          errors.push({
            rowNumber,
            login,
            message: 'Duplicate login in the imported file',
          });
          continue;
        }

        const existingUser = await findUserByEmail(login, client);

        if (existingUser) {
          errors.push({
            rowNumber,
            login,
            message: 'User with this login already exists',
          });
          continue;
        }

        seenLogins.add(login);

        try {
          await client.query('BEGIN');

          const passwordHash = await hashPassword(password);
          const insertedUser = await insertUser(
            {
              email: login,
              passwordHash,
              name: buildStudentName(firstName, lastName, login),
              firstName,
              lastName,
              role: 'student',
              teacherId: req.user.id,
            },
            client,
          );

          for (const group of importGroups) {
            await attachStudentToGroup(group.id, insertedUser.id, client);
            await assignGroupContestsToStudent(group.id, insertedUser.id, client);
          }

          await client.query('COMMIT');
          createdStudents.push(toStudentPayload(insertedUser));
          logAuditEvent('users', 'student imported', {
            ...getActorAuditDetails(req.user),
            ...getStudentAuditDetails(insertedUser),
            rowNumber,
            source: 'excel',
            groupIds: importGroups.map((group) => group.id),
            groupNames: importGroups.map((group) => group.name),
          });
        } catch (error) {
          await client.query('ROLLBACK');

          if (isUniqueViolation(error)) {
            errors.push({
              rowNumber,
              login,
              message: 'User with this login already exists',
            });
            continue;
          }

          throw error;
        }
      }

      logAuditEvent('users', 'students imported', {
        ...getActorAuditDetails(req.user),
        source: 'excel',
        totalRows: rawStudents.length,
        createdCount: createdStudents.length,
        skippedCount: errors.length,
        groupIds: importGroups.map((group) => group.id),
        groupNames: importGroups.map((group) => group.name),
      });

      const responsePayload = {
        totalRows: rawStudents.length,
        createdCount: createdStudents.length,
        skippedCount: errors.length,
        createdStudents,
        groups: importGroups.map((group) => ({
          id: group.id,
          name: group.name,
        })),
        errors,
      };

      res.status(errors.length === 0 ? 201 : 200).json(responsePayload);
    } finally {
      client.release();
    }
  }),
);

studentsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const studentId = parsePositiveInteger(req.params.id, 'Student id');
    const existingStudent = await findStudentByIdForTeacher(studentId, req.user.id);

    if (!existingStudent) {
      throw new ApiError(404, 'Student not found');
    }

    const login = normalizeEmail(
      getRequiredString(req.body?.login ?? req.body?.email, 'Login'),
    );
    const { firstName, lastName, name } = getRequiredStudentNameParts(req.body, login);
    const password = getOptionalString(req.body?.password);

    if (password && password.length < 6) {
      throw new ApiError(400, 'Password must be at least 6 characters long');
    }

    const userWithSameLogin = await findUserByEmail(login);

    if (userWithSameLogin && Number(userWithSameLogin.id) !== studentId) {
      throw new ApiError(409, 'User with this login already exists');
    }

    const passwordHash = password ? await hashPassword(password) : null;

    try {
      const updatedStudent = await updateStudentByIdForTeacher(
        {
          studentId,
          teacherId: req.user.id,
          email: login,
          name,
          firstName,
          lastName,
          passwordHash,
        },
      );

      if (!updatedStudent) {
        throw new ApiError(404, 'Student not found');
      }

      logAuditEvent('users', 'student updated', {
        ...getActorAuditDetails(req.user),
        studentId,
        previousLogin: existingStudent.login,
        nextLogin: login,
        previousName: existingStudent.name,
        nextName: name,
      });

      res.status(200).json(toStudentPayload(updatedStudent));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, 'User with this login already exists');
      }

      throw error;
    }
  }),
);

studentsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const studentId = parsePositiveInteger(req.params.id, 'Student id');
    const existingStudent = await findStudentByIdForTeacher(studentId, req.user.id);

    if (!existingStudent) {
      throw new ApiError(404, 'Student not found');
    }

    const deleted = await deleteStudentByIdForTeacher(studentId, req.user.id);

    if (!deleted) {
      throw new ApiError(404, 'Student not found');
    }

    logAuditEvent('users', 'student deleted', {
      ...getActorAuditDetails(req.user),
      studentId,
      studentLogin: existingStudent.login,
      studentName: existingStudent.name,
    });

    res.status(200).json({ success: true });
  }),
);

export { studentsRouter };
