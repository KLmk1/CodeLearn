ALTER TABLE submissions
ADD COLUMN IF NOT EXISTS contest_id BIGINT REFERENCES contests(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS contest_students (
  contest_id BIGINT NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (contest_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_contest_students_student_id ON contest_students(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_contest_id_created_at ON submissions(contest_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_contest_student_problem
ON submissions(contest_id, user_id, problem_id, created_at DESC);

INSERT INTO contest_students (contest_id, student_id, assigned_at)
SELECT
  c.id,
  gs.student_id,
  COALESCE(c.created_at, NOW())
FROM contests c
JOIN group_students gs ON gs.group_id = c.group_id
JOIN users u ON u.id = gs.student_id
WHERE u.role = 'student'
ON CONFLICT (contest_id, student_id) DO NOTHING;
