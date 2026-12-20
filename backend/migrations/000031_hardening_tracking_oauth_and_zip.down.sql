DROP TABLE IF EXISTS report_video_sessions;
ALTER TABLE issue_reports
    DROP COLUMN IF EXISTS technical_details,
    DROP COLUMN IF EXISTS tracking_token_hash;
DROP TABLE IF EXISTS oauth_consumed_states;
