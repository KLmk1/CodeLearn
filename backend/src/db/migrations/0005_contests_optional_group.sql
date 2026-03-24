ALTER TABLE contests
ALTER COLUMN group_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contests_teacher_id
ON contests(teacher_id);
