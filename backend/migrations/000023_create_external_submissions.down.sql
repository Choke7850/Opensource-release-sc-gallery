DROP TABLE IF EXISTS external_submissions;
DROP TABLE IF EXISTS external_upload_links;

ALTER TABLE photos
    DROP COLUMN IF EXISTS external_credit_instagram,
    DROP COLUMN IF EXISTS external_credit_name,
    DROP COLUMN IF EXISTS is_external_submission;
