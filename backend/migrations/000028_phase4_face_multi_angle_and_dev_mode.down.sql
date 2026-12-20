DELETE FROM system_runtime_settings WHERE setting_key = 'face_dev_mode_enabled';
DROP TABLE IF EXISTS user_face_named_profiles;
ALTER TABLE user_face_profiles
    DROP COLUMN IF EXISTS angles_count,
    DROP COLUMN IF EXISTS angle_embeddings_json;
