import { pool } from '../../db/pool.js';

const USER_COLUMNS = `
  id,
  email,
  password_hash,
  name,
  first_name,
  last_name,
  role,
  teacher_id,
  avatar_url,
  google_id,
  created_at,
  updated_at
`;

function toIsoString(value) {
  if (!value) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : value;
}

export function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

function normalizeOptionalNamePart(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalizedValue = value.trim();
  return normalizedValue || null;
}

function splitNameParts(name) {
  const normalizedName = typeof name === 'string' ? name.trim() : '';

  if (!normalizedName) {
    return {
      firstName: null,
      lastName: null,
    };
  }

  const [firstName, ...rest] = normalizedName.split(/\s+/);
  const lastName = rest.join(' ').trim();

  return {
    firstName: firstName || null,
    lastName: lastName || null,
  };
}

function resolveNameParts({ name, firstName, lastName }) {
  const normalizedFirstName = normalizeOptionalNamePart(firstName);
  const normalizedLastName = normalizeOptionalNamePart(lastName);

  if (normalizedFirstName || normalizedLastName) {
    return {
      firstName: normalizedFirstName,
      lastName: normalizedLastName,
    };
  }

  return splitNameParts(name);
}

export function serializeUser(row) {
  if (!row) {
    return null;
  }

  const avatar = row.avatar_url ?? null;
  const firstName = row.first_name ?? null;
  const lastName = row.last_name ?? null;

  return {
    id: Number(row.id),
    login: row.email,
    email: row.email,
    name: row.name,
    firstName,
    lastName,
    role: row.role,
    teacherId: row.teacher_id === null || row.teacher_id === undefined ? null : Number(row.teacher_id),
    avatar,
    avatarUrl: avatar,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

export async function findUserByEmail(email, db = pool) {
  const result = await db.query(
    `SELECT ${USER_COLUMNS} FROM users WHERE email = $1 LIMIT 1`,
    [normalizeEmail(email)],
  );

  return result.rows[0] ?? null;
}

export async function findUserById(id, db = pool) {
  const result = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1 LIMIT 1`, [id]);

  return result.rows[0] ?? null;
}

export async function insertUser(
  {
    email,
    passwordHash = null,
    name,
    firstName = null,
    lastName = null,
    role,
    teacherId = null,
    avatarUrl = null,
    googleId = null,
  },
  db = pool,
) {
  const resolvedName = name.trim();
  const resolvedParts = resolveNameParts({
    name: resolvedName,
    firstName,
    lastName,
  });

  const result = await db.query(
    `
      INSERT INTO users (
        email,
        password_hash,
        name,
        first_name,
        last_name,
        role,
        teacher_id,
        avatar_url,
        google_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING ${USER_COLUMNS}
    `,
    [
      normalizeEmail(email),
      passwordHash,
      resolvedName,
      resolvedParts.firstName,
      resolvedParts.lastName,
      role,
      teacherId,
      avatarUrl,
      googleId,
    ],
  );

  return result.rows[0];
}

export async function updateUserCredentials(
  {
    id,
    passwordHash = null,
    name,
    firstName = null,
    lastName = null,
    role,
    teacherId = null,
    avatarUrl = null,
    googleId = null,
  },
  db = pool,
) {
  const resolvedName = name.trim();
  const resolvedParts = resolveNameParts({
    name: resolvedName,
    firstName,
    lastName,
  });

  const result = await db.query(
    `
      UPDATE users
      SET
        password_hash = COALESCE($2, password_hash),
        name = $3,
        first_name = $4,
        last_name = $5,
        role = $6,
        teacher_id = COALESCE($7, teacher_id),
        avatar_url = COALESCE($8, avatar_url),
        google_id = COALESCE($9, google_id),
        updated_at = NOW()
      WHERE id = $1
      RETURNING ${USER_COLUMNS}
    `,
    [
      id,
      passwordHash,
      resolvedName,
      resolvedParts.firstName,
      resolvedParts.lastName,
      role,
      teacherId,
      avatarUrl,
      googleId,
    ],
  );

  return result.rows[0] ?? null;
}
