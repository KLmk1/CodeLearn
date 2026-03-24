ALTER TABLE users
ADD COLUMN IF NOT EXISTS first_name VARCHAR(120),
ADD COLUMN IF NOT EXISTS last_name VARCHAR(120);

UPDATE users
SET
  first_name = CASE
    WHEN COALESCE(BTRIM(name), '') = '' THEN NULL
    WHEN POSITION(' ' IN BTRIM(name)) > 0 THEN SPLIT_PART(BTRIM(name), ' ', 1)
    ELSE BTRIM(name)
  END,
  last_name = CASE
    WHEN COALESCE(BTRIM(name), '') = '' THEN NULL
    WHEN POSITION(' ' IN BTRIM(name)) > 0 THEN NULLIF(BTRIM(SUBSTRING(BTRIM(name) FROM POSITION(' ' IN BTRIM(name)) + 1)), '')
    ELSE NULL
  END
WHERE first_name IS NULL
  AND last_name IS NULL
  AND COALESCE(BTRIM(name), '') <> '';
