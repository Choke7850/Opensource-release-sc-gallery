# `backend/migrations/`

> **Overview:** Ordered, embedded SQL schema migrations (`000001` through `000031`) automatically applied on startup, covering users, sessions, one-time OAuth states, events, albums, photos, jobs, takedowns, guest-trackable issue reports & DB-backed video sessions, announcements, notifications, likes/favorites, event drop alerts, 90-day activity logs, AI face embeddings & 3-angle profiles, Vision AI 300+ taxonomy, external submissions, single-copy per-album dedup, SSD hot cache, Rewards / For-You engine, and exact `pg_trgm` GIN search indexes.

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
| [`000022_add_user_notification_preferences.up.sql`](./000022_add_user_notification_preferences.up.sql) | Adds per-user email & browser notification preference columns to `users`. |
| [`000023_create_external_submissions.up.sql`](./000023_create_external_submissions.up.sql) | Creates `external_upload_links`, `external_submissions`, and external credit attribution columns on `photos`. |
| [`000024_auto_like_downloads_and_monitor_cleanup.up.sql`](./000024_auto_like_downloads_and_monitor_cleanup.up.sql) | Backfills automatic likes on downloaded photos and adds persistent Monitor Mode controls. |
| [`000025_phase1_per_album_dedup_views_and_defaults.up.sql`](./000025_phase1_per_album_dedup_views_and_defaults.up.sql) | Switches SHA-256 deduplication to per-album (`idx_photos_album_file_hash`) with single-copy canonical path indexes, adds `photos.view_count`, and defaults logged-in notifications ON. |
| [`000026_smart_ssd_hot_cache.up.sql`](./000026_smart_ssd_hot_cache.up.sql) | Creates `media_hot_cache` tracking access heat, SSD/HDD residency, and 30/90-day eviction timestamps. |
| [`000027_phase3_granular_ai_vision.up.sql`](./000027_phase3_granular_ai_vision.up.sql) | Extends `photo_vision_index` with `taxonomy_version`, `category_group`, `is_auto_discovered`, `primary_confidence`, and `ai_vision_categories`. |
| [`000028_phase4_face_multi_angle_and_dev_mode.up.sql`](./000028_phase4_face_multi_angle_and_dev_mode.up.sql) | Adds 3-angle face enrollment columns (`angle_embeddings_json`, `angles_count`), `user_face_named_profiles`, and `face_dev_mode_enabled` setting. |
| [`000029_phase6_rewards_and_for_you.up.sql`](./000029_phase6_rewards_and_for_you.up.sql) | Creates `user_activity_counters`, `user_reward_unlocks`, and `user_feed_affinity` with canonical backfill from `photo_likes` / `photo_favorites`. |
| [`000030_trgm_search_indexes.up.sql`](./000030_trgm_search_indexes.up.sql) | Enables `pg_trgm`, adds stored `photo_vision_index.search_blob`, and creates 5 exact GIN trigram indexes (`idx_pvi_search_blob_trgm`, `idx_photos_short_code_trgm`, `idx_photos_camera_model_trgm`, `idx_albums_title_trgm`, `idx_events_title_trgm`). |
| [`000031_hardening_tracking_oauth_and_zip.up.sql`](./000031_hardening_tracking_oauth_and_zip.up.sql) | Creates `oauth_consumed_states` for one-time server-side OAuth replay prevention, adds `tracking_token_hash` & `technical_details` to `issue_reports`, and creates persistent `report_video_sessions` for restart/multi-instance safe video chunk uploads. |
| [`embed.go`](./embed.go) | Go source (24 lines). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
