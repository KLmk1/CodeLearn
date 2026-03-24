ALTER TABLE users
ADD COLUMN IF NOT EXISTS teacher_id BIGINT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_teacher_id ON users(teacher_id);

UPDATE users u
SET teacher_id = inferred.teacher_id
FROM (
  SELECT
    gs.student_id,
    MIN(g.teacher_id) AS teacher_id
  FROM group_students gs
  JOIN groups g ON g.id = gs.group_id
  GROUP BY gs.student_id
  HAVING COUNT(DISTINCT g.teacher_id) = 1
) AS inferred
WHERE u.id = inferred.student_id
  AND u.role = 'student'
  AND u.teacher_id IS NULL;
