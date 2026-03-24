import { Router } from 'express';

import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { ApiError } from '../../utils/api-error.js';
import { logAuditEvent } from '../../utils/audit-log.js';
import {
  findUserByEmail,
  findUserById,
  normalizeEmail,
} from '../auth/auth.repository.js';
import {
  assignGroupContestsToStudent,
  listContestsByGroupId,
  removeGroupContestsFromStudent,
} from '../contests/contests.repository.js';
import {
  attachStudentToGroup,
  deleteGroupById,
  detachStudentFromGroup,
  findGroupById,
  getSubmissionTotalsByStudentIds,
  insertGroup,
  listGroupsForUser,
  listProblemsByGroupId,
  listProgressRows,
  listStudentsByGroupId,
} from './groups.repository.js';

const groupsRouter = Router();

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

function parsePositiveInteger(value, fieldName) {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isSafeInteger(parsedValue) || parsedValue <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive integer`);
  }

  return parsedValue;
}

function toStudentPayload(userRecord) {
  return {
    id: Number(userRecord.id),
    name: userRecord.name,
    firstName: userRecord.first_name ?? null,
    lastName: userRecord.last_name ?? null,
    login: userRecord.email,
    email: userRecord.email,
  };
}

function getActorAuditDetails(user) {
  return {
    actorId: user.id,
    actorRole: user.role,
    actorLogin: user.login ?? user.email,
  };
}

function getGroupAuditDetails(group) {
  return {
    groupId: group.id,
    groupName: group.name,
  };
}

function getStudentAuditDetails(userRecord) {
  if (!userRecord) {
    return {};
  }

  return {
    studentId: Number(userRecord.id),
    studentLogin: userRecord.email,
    studentName: userRecord.name,
  };
}

function getManagedTeacherId(userRecord) {
  if (!userRecord) {
    return null;
  }

  if (userRecord.teacher_id === null || userRecord.teacher_id === undefined) {
    return null;
  }

  return Number(userRecord.teacher_id);
}

async function ensureGroupAccess(groupId, currentUser, db = pool) {
  const group = await findGroupById(groupId, db);

  if (!group) {
    throw new ApiError(404, 'Group not found');
  }

  if (currentUser.role !== 'admin' && group.teacherId !== currentUser.id) {
    throw new ApiError(403, 'You do not have permission to access this group');
  }

  return group;
}

function buildProgressByStudent(students, problems, progressRows, submissionTotals) {
  const progressByStudent = new Map(
    students.map((student) => [student.id, new Map()]),
  );

  for (const row of progressRows) {
    const studentProgress = progressByStudent.get(row.userId);

    if (!studentProgress) {
      continue;
    }

    const existingProgress = studentProgress.get(row.problemId);

    if (!existingProgress) {
      studentProgress.set(row.problemId, {
        problemId: row.problemId,
        status: row.status,
        attempts: 1,
      });
      continue;
    }

    existingProgress.attempts += 1;

    if (row.status === 'OK') {
      existingProgress.status = 'OK';
    }
  }

  return students.map((student) => {
    const studentProgress = progressByStudent.get(student.id) ?? new Map();
    const totals = submissionTotals.get(student.id) ?? {
      totalSubmissions: 0,
      attempted: 0,
      solved: 0,
    };

    return {
      ...student,
      totalSubmissions: totals.totalSubmissions,
      attempted: totals.attempted,
      solved: totals.solved,
      progress: problems.map((problem) => studentProgress.get(problem.id) ?? {
        problemId: problem.id,
        status: null,
        attempts: 0,
      }),
    };
  });
}

groupsRouter.use(requireAuth);
groupsRouter.use(requireRole('teacher', 'admin'));

groupsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const groups = await listGroupsForUser(req.user);
    res.status(200).json(groups);
  }),
);

groupsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const name = getRequiredString(req.body?.name, 'Group name');
    const group = await insertGroup({
      name,
      teacherId: req.user.id,
    });

    logAuditEvent('groups', 'created', {
      ...getActorAuditDetails(req.user),
      ...getGroupAuditDetails(group),
    });

    res.status(201).json(group);
  }),
);

groupsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const groupId = parsePositiveInteger(req.params.id, 'Group id');
    const group = await ensureGroupAccess(groupId, req.user);
    const [students, problems, contests] = await Promise.all([
      listStudentsByGroupId(groupId),
      listProblemsByGroupId(groupId),
      listContestsByGroupId(groupId),
    ]);
    const studentIds = students.map((student) => student.id);
    const problemIds = problems.map((problem) => problem.id);
    const [submissionTotals, progressRows] = await Promise.all([
      getSubmissionTotalsByStudentIds(studentIds, problemIds),
      listProgressRows(studentIds, problemIds),
    ]);

    res.status(200).json({
      ...group,
      students: buildProgressByStudent(students, problems, progressRows, submissionTotals),
      problems,
      contests,
    });
  }),
);

groupsRouter.post(
  '/:id/students',
  asyncHandler(async (req, res) => {
    const groupId = parsePositiveInteger(req.params.id, 'Group id');
    const group = await ensureGroupAccess(groupId, req.user);

    const login = normalizeEmail(
      getRequiredString(req.body?.login ?? req.body?.email, 'Login'),
    );
    const password = getOptionalString(req.body?.password);

    if (password) {
      throw new ApiError(
        400,
        'Student creation is handled separately. Create the student first, then add them to the group',
      );
    }

    const existingUser = await findUserByEmail(login);

    if (!existingUser || existingUser.role !== 'student') {
      throw new ApiError(404, 'Student with this login was not found');
    }

    if (req.user.role === 'teacher' && getManagedTeacherId(existingUser) !== req.user.id) {
      throw new ApiError(403, 'You can only add students that belong to your account');
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const attached = await attachStudentToGroup(groupId, existingUser.id, client);

      if (!attached) {
        throw new ApiError(409, 'Student is already in this group');
      }

      await assignGroupContestsToStudent(groupId, existingUser.id, client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    logAuditEvent('groups', 'student added', {
      ...getActorAuditDetails(req.user),
      ...getGroupAuditDetails(group),
      ...getStudentAuditDetails(existingUser),
      source: 'existing',
    });

    res.status(201).json(toStudentPayload(existingUser));
  }),
);

groupsRouter.delete(
  '/:id/students/:studentId',
  asyncHandler(async (req, res) => {
    const groupId = parsePositiveInteger(req.params.id, 'Group id');
    const studentId = parsePositiveInteger(req.params.studentId, 'Student id');
    const group = await ensureGroupAccess(groupId, req.user);
    const studentRecord = await findUserById(studentId);

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const removed = await detachStudentFromGroup(groupId, studentId, client);

      if (!removed) {
        throw new ApiError(404, 'Student is not in this group');
      }

      await removeGroupContestsFromStudent(groupId, studentId, client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    logAuditEvent('groups', 'student removed', {
      ...getActorAuditDetails(req.user),
      ...getGroupAuditDetails(group),
      studentId,
      ...getStudentAuditDetails(studentRecord),
    });

    res.status(200).json({ success: true });
  }),
);

groupsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const groupId = parsePositiveInteger(req.params.id, 'Group id');
    const group = await ensureGroupAccess(groupId, req.user);
    await deleteGroupById(groupId);

    logAuditEvent('groups', 'deleted', {
      ...getActorAuditDetails(req.user),
      ...getGroupAuditDetails(group),
    });

    res.status(200).json({ success: true });
  }),
);

export { groupsRouter };
