# `backend/migrations/`

> **Overview:** Ordered, embedded SQL schema migrations (`000001` through `000018`) automatically applied on startup, covering users, sessions, events, albums, photos, jobs, takedowns, announcements, notifications, likes/favorites, event drop alerts, 90-day activity logs, and AI face embeddings.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`000001_init_enums_and_users.up.sql`](./000001_init_enums_and_users.up.sql) | PostgreSQL schema/migration (57 lines). Modifies/creates: `user_role`, `photo_processing_status`, `photo_visibility`, `image_job_status`, `takedown_status`, `announcement_level`, `users`, `idx_users_role_active`. |
| [`000002_create_sessions.up.sql`](./000002_create_sessions.up.sql) | PostgreSQL schema/migration (29 lines). Modifies/creates: `sessions`, `idx_sessions_user_active`, `idx_sessions_expires`. |
| [`000003_create_events_and_albums.up.sql`](./000003_create_events_and_albums.up.sql) | PostgreSQL schema/migration (44 lines). Modifies/creates: `events`, `idx_events_published_date`, `albums`, `idx_albums_event_sort`. |
| [`000004_create_photos_and_indexes.up.sql`](./000004_create_photos_and_indexes.up.sql) | PostgreSQL schema/migration (86 lines). Modifies/creates: `photos`, `events`, `idx_photos_gallery_latest`, `idx_photos_gallery_event`, `idx_photos_gallery_album`, `idx_photos_gallery_photographer`, `idx_photos_gallery_uploaded`, `idx_photos_gallery_downloads`, `idx_photos_gallery_orientation`. |
| [`000005_create_image_jobs.up.sql`](./000005_create_image_jobs.up.sql) | PostgreSQL schema/migration (34 lines). Modifies/creates: `image_jobs`, `idx_image_jobs_claim`, `idx_image_jobs_photo`. |
| [`000006_create_takedown_reports.up.sql`](./000006_create_takedown_reports.up.sql) | PostgreSQL schema/migration (31 lines). Modifies/creates: `takedown_reports`, `idx_takedown_admin_queue`, `idx_takedown_reporter`, `idx_takedown_photo`. |
| [`000007_create_announcements.up.sql`](./000007_create_announcements.up.sql) | PostgreSQL schema/migration (29 lines). Modifies/creates: `announcements`, `idx_announcements_active`. |
| [`000008_create_audit_logs.up.sql`](./000008_create_audit_logs.up.sql) | PostgreSQL schema/migration (30 lines). Modifies/creates: `audit_logs`, `idx_audit_target`, `idx_audit_created`, `idx_audit_actor`. |
| [`000009_add_super_admin_role.up.sql`](./000009_add_super_admin_role.up.sql) | PostgreSQL SQL script (15 lines). |
| [`000010_user_profiles_and_school_roster.up.sql`](./000010_user_profiles_and_school_roster.up.sql) | PostgreSQL schema/migration (40 lines). Modifies/creates: `users`, `idx_users_student_id`, `idx_users_is_photographer`, `school_students`, `idx_school_students_class`. |
| [`000011_create_notifications.up.sql`](./000011_create_notifications.up.sql) | PostgreSQL schema/migration (51 lines). Modifies/creates: `notifications`, `idx_notifications_audience_created`, `idx_notifications_target_user_created`, `notification_reads`, `idx_notification_reads_user`. |
| [`000012_create_telemetry_metrics.up.sql`](./000012_create_telemetry_metrics.up.sql) | PostgreSQL schema/migration (65 lines). Modifies/creates: `traffic_hourly_stats`, `idx_traffic_hourly_stats_bucket_desc`, `system_health_samples`, `idx_system_health_samples_desc`, `system_runtime_settings`. |
| [`000013_create_zip_upload_sessions.up.sql`](./000013_create_zip_upload_sessions.up.sql) | PostgreSQL schema/migration (48 lines). Modifies/creates: `zip_upload_sessions`, `idx_zip_upload_sessions_resume`, `idx_zip_upload_sessions_user_created`. |
| [`000014_add_event_album_priority.up.sql`](./000014_add_event_album_priority.up.sql) | PostgreSQL schema/migration (28 lines). Modifies/creates: `events`, `albums`, `idx_events_priority_date`, `idx_albums_event_priority_sort`. |
| [`000015_create_photo_likes_and_favorites.up.sql`](./000015_create_photo_likes_and_favorites.up.sql) | PostgreSQL schema/migration (65 lines). Modifies/creates: `photos`, `photo_likes`, `idx_photo_likes_actor`, `idx_photo_likes_user`, `photo_favorites`, `idx_photo_favorites_user`, `user_activity_logs`, `idx_user_activity_logs_user`, `client_error_reports`, `idx_client_error_reports_dedup`. |
| [`000016_create_event_drop_alerts.up.sql`](./000016_create_event_drop_alerts.up.sql) | PostgreSQL schema/migration (31 lines). Modifies/creates: `event_drop_alerts`, `idx_event_drop_alerts_pending`, `idx_event_drop_alerts_user`. |
| [`000017_comprehensive_90day_logs.up.sql`](./000017_comprehensive_90day_logs.up.sql) | PostgreSQL schema/migration (90 lines). Modifies/creates: `system_health_samples`, `idx_system_health_samples_sampled_desc`, `system_activity_logs`, `idx_sys_logs_created_desc`, `idx_sys_logs_category_created`, `idx_sys_logs_severity_created`, `idx_sys_logs_actor_created`, `idx_sys_logs_ip_created`, `idx_sys_logs_action_created`, `idx_sys_logs_errors_created` (+2 more). |
| [`000018_create_ai_face_search.up.sql`](./000018_create_ai_face_search.up.sql) | PostgreSQL schema/migration (66 lines). Modifies/creates: `photos`, `idx_photos_face_unindexed`, `photo_faces`, `idx_photo_faces_photo_id`, `user_face_consents`, `idx_user_face_consents_user_active`, `user_face_profiles`. |
| [`000019_face_security_and_limits.up.sql`](./000019_face_security_and_limits.up.sql) | PostgreSQL schema/migration (50 lines). Modifies/creates: `user_face_security`, `user_face_change_logs`, `idx_user_face_change_logs_user_time`. |
| [`000020_create_issue_reports.up.sql`](./000020_create_issue_reports.up.sql) | PostgreSQL schema/migration (68 lines). Modifies/creates: `issue_reports`, `idx_issue_reports_status_created`, `idx_issue_reports_source_urgency`, `idx_issue_reports_fingerprint_recent`, `issue_report_attachments`, `idx_issue_report_attachments_report_id`. |
| [`000021_create_photo_vision_ai.up.sql`](./000021_create_photo_vision_ai.up.sql) | PostgreSQL schema/migration (39 lines). Modifies/creates: `photo_vision_index`, `idx_photo_vision_category`, `idx_photo_vision_status_updated`. |
| [`embed.go`](./embed.go) | Go source (24 lines). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
