-- Rich student / council / photographer profile fields on users
ALTER TABLE users ADD COLUMN IF NOT EXISTS student_id TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS class_room TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS study_plan TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS position TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS instagram_handle TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_photographer BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_users_student_id ON users (student_id) WHERE student_id <> '';
CREATE INDEX IF NOT EXISTS idx_users_is_photographer ON users (is_photographer, is_active);

-- Official Nonthaburi Wittayalai School student roster (auto-populated on @school.edu login)
CREATE TABLE IF NOT EXISTS school_students (
    student_id TEXT PRIMARY KEY,
    raw_student_id TEXT NOT NULL,
    full_name TEXT NOT NULL,
    class_room TEXT NOT NULL DEFAULT '',
    study_plan TEXT NOT NULL DEFAULT '',
    seat_no TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_school_students_class ON school_students (class_room);
