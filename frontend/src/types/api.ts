/*
 * ==============================================================================
 * SC Gallery Open-Source / Source-Available Edition
 * Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
 * License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
 * Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
 * Commercial Licensing & Inquiries:
 *   Email: choke16614@gmail.com | toolscenter.co@gmail.com
 *   Web: https://www.toolscenter.co | https://www.toolscenter.site
 *   Fastwork: https://fastwork.com/user/tool
 *   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
 *   GitHub: https://github.com/Choke7850
 * ==============================================================================
 */

export type UserRole = "student" | "photographer" | "admin" | "super_admin";

export function isAdminRole(role?: UserRole): boolean {
  return role === "admin" || role === "super_admin";
}

export function isStaffRole(role?: UserRole): boolean {
  return role === "photographer" || role === "admin" || role === "super_admin";
}

export function canUseMonitorMode(user?: User | null): boolean {
  if (!user) return false;
  return Boolean(user.is_monitor_account);
}

/** True ONLY when the council monitor account currently has Monitor Mode switched ON. */
export function isMonitorAccount(user?: User | null): boolean {
  if (!user) return false;
  return Boolean(user.monitor_mode_active);
}

export const ROLE_LABELS_TH: Record<UserRole, string> = {
  super_admin: "แอดมินระดับสูง",
  admin: "แอดมินสภา",
  photographer: "ช่างภาพ",
  student: "นักเรียน",
};
export type SortOrder =
  | "newest_taken"
  | "oldest_taken"
  | "recently_uploaded"
  | "most_downloaded"
  | "most_liked"
  | "trending"
  | "for_you";
export type OrientationFilter = "" | "landscape" | "portrait" | "square";
export type AnnouncementLevel = "info" | "warning" | "urgent";

export interface User {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string;
  role: UserRole;
  allow_external_domain: boolean;
  is_active: boolean;
  student_id?: string;
  nickname?: string;
  class_room?: string;
  study_plan?: string;
  department?: string;
  position?: string;
  instagram_handle?: string;
  bio?: string;
  is_photographer?: boolean;
  is_locked_root_admin?: boolean;
  is_monitor_account?: boolean;
  monitor_mode_active?: boolean;
  last_login_at?: string;
  created_at: string;
}

export interface LiveVisitorMonitorSnapshot {
  sampled_at: string;
  server_time?: string;
  active_visitors: number;
  active_public_visitors: number;
  active_admin_visitors: number;
  total_online: number;
  requests_per_min?: number;
  congestion_level: "normal" | "busy" | "congested";
  monitor_mode_enabled?: boolean;
}

export interface PublicConfig {
  gallery_public_host: string;
  gallery_admin_host: string;
  img_base_url: string;
  allowed_school_domain: string;
  bulk_zip_max_photos: number;
  upload_max_file_bytes: number;
  csrf_cookie_name: string;
}

export interface EventSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  event_date: string;
  cover_photo_id?: string;
  cover_thumb_url?: string;
  cover_blurhash?: string;
  priority?: number;
  is_published: boolean;
  photo_count: number;
  total_likes?: number;
  total_downloads?: number;
  total_views?: number;
  alert_count?: number;
  created_at: string;
}

export interface AlbumSummary {
  id: string;
  event_id: string;
  slug: string;
  title: string;
  description: string;
  sort_order: number;
  priority?: number;
  is_published: boolean;
  photo_count: number;
}

export interface EventDetail extends EventSummary {
  albums: AlbumSummary[];
}

export interface PhotographerBrief {
  id: string;
  display_name: string;
  nickname?: string;
  department?: string;
  instagram_handle?: string;
  avatar_url?: string;
  photo_count?: number;
}

export interface PhotoCard {
  id: string;
  short_code: string;
  event: { id: string; slug: string; title: string };
  album: { id: string; slug: string; title: string };
  photographer: PhotographerBrief;
  thumb_url: string;
  preview_url: string;
  download_url: string;
  blurhash: string;
  width: number;
  height: number;
  orientation: string;
  file_size: number;
  camera_model: string;
  lens_model: string;
  taken_at: string;
  download_count: number;
  like_count?: number;
  favorite_count?: number;
  uploaded_at: string;
  processing_status?: "pending" | "ready" | "failed";
  visibility?: "public" | "hidden" | "deleted";
  uploaded_by?: string;
  is_external_submission?: boolean;
}

export interface DateFacet {
  date: string;
  count: number;
}

export interface HourBucket {
  hour: number;
  count: number;
}

export interface PhotoFacets {
  total_matching: number;
  dates: DateFacet[];
  hourly_histogram: HourBucket[];
  albums: AlbumSummary[];
  photographers: PhotographerBrief[];
  orientations: {
    landscape: number;
    portrait: number;
    square: number;
  };
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  level: AnnouncementLevel;
  is_pinned: boolean;
  starts_at: string;
  expires_at?: string;
  created_at: string;
}

export interface TakedownReport {
  id: string;
  photo_id: string;
  photo_short_code: string;
  photo_thumb_url?: string;
  event_title?: string;
  album_title?: string;
  reporter_user_id: string;
  reporter_email: string;
  reason_category: string;
  reason_detail: string;
  status: "open" | "approved" | "rejected";
  reviewer_email?: string;
  review_note: string;
  created_at: string;
  resolved_at?: string;
}

export interface ImageJob {
  id: number;
  photo_id: string;
  short_code?: string;
  status: "queued" | "processing" | "done" | "failed";
  attempts: number;
  max_attempts: number;
  last_error: string;
  created_at: string;
  finished_at?: string;
}

export interface JobCounts {
  queued: number;
  processing: number;
  done: number;
  failed: number;
}

export interface DiskUsage {
  path: string;
  total_bytes: number;
  free_bytes: number;
  used_bytes: number;
}

export interface DashboardStats {
  total_photos: number;
  ready_photos: number;
  pending_photos: number;
  hidden_photos: number;
  total_downloads: number;
  open_takedowns: number;
  jobs: JobCounts;
  ssd_media: DiskUsage;
  hdd_originals: DiskUsage;
}

export interface PhotoAdminDetail extends PhotoCard {
  original_filename: string;
  mime_type: string;
  file_hash_sha256: string;
  original_path: string;
  preview_path: string;
  thumb_path: string;
  photographer_email: string;
  uploaded_by_name: string;
  uploaded_by_email: string;
  takedown_count: number;
  latest_job?: ImageJob;
}

export interface AuditLog {
  id: number;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  metadata: Record<string, unknown>;
  ip_address: string;
  request_id: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  audience: "all" | "admins" | "user";
  target_user_id?: string;
  kind: string;
  severity: "info" | "success" | "warning" | "urgent";
  title: string;
  message: string;
  actor_name?: string;
  primary_action_label?: string;
  primary_action_url?: string;
  secondary_action_label?: string;
  secondary_action_url?: string;
  ref_type?: string;
  ref_id?: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationFeedResponse {
  items: AppNotification[];
  unread_count: number;
}

export interface GalleryFilterState {
  event: string;
  albums: string[];
  photographers: string[];
  date: string;
  dateFrom: string;
  dateTo: string;
  timeFrom: string;
  timeTo: string;
  orientation: OrientationFilter;
  q: string;
  aiCategory?: string;
  sort: SortOrder;
  uploadedBy: string;
  uploadedFrom: string;
  uploadedTo: string;
  batchLabel: string;
}

export interface WrappedTopEvent {
  slug: string;
  title: string;
  count: number;
  cover_thumb_url?: string;
}

export interface WrappedTopPhotographer {
  display_name: string;
  nickname?: string;
  department?: string;
  instagram_handle?: string;
  count: number;
}

export interface WrappedPhotoHighlight {
  id: string;
  short_code: string;
  thumb_url: string;
  preview_url: string;
  event_title: string;
  album_title: string;
}

export interface UserWrappedStats {
  year_be: number;
  display_name: string;
  class_room?: string;
  study_plan?: string;
  student_id?: string;
  total_likes: number;
  total_favorites: number;
  total_downloads: number;
  total_interactions: number;
  active_days: number;
  peak_hour: number;
  has_peak_hour: boolean;
  persona_title: string;
  persona_subtitle: string;
  favorite_orientation: string;
  top_percentile: number;
  first_activity_at?: string;
  top_event?: WrappedTopEvent;
  top_photographer?: WrappedTopPhotographer;
  highlight_photos: WrappedPhotoHighlight[];
}

export type CongestionLevel = "normal" | "busy" | "congested";
export type CongestionAlertMode =
  | "auto"
  | "force_congested"
  | "force_busy"
  | "force_normal";

export interface PublicTrafficStatus {
  level: CongestionLevel;
  show_alert: boolean;
  title: string;
  message: string;
  updated_at: string;
}

export interface CongestionSettings {
  mode: CongestionAlertMode;
  congested_visitors: number;
  congested_ping_ms: number;
  congested_rpm: number;
  busy_visitors: number;
  busy_ping_ms: number;
  custom_congested_message: string;
}

export interface WorkerTelemetry {
  status: string;
  reachable: boolean;
  ping_ms: number;
  cpu_pct: number;
  mem_used_bytes: number;
  mem_max_bytes: number;
  gpu_name?: string;
  gpu_util_pct: number;
  gpu_mem_used_mb: number;
  gpu_mem_total_mb: number;
  gpu_temp_c: number;
  gpu_available: boolean;
}

export interface SystemLiveMetrics {
  sampled_at: string;
  uptime_seconds: number;
  congestion_level: CongestionLevel;
  congestion_reason: string;
  cpu_cores: number;
  host_cpu_pct: number;
  container_cpu_pct: number;
  load_avg_1: number;
  load_avg_5: number;
  load_avg_15: number;
  host_ram_total_bytes: number;
  host_ram_used_bytes: number;
  host_ram_avail_bytes: number;
  host_ram_pct: number;
  container_ram_bytes: number;
  container_ram_max_bytes: number;
  go_heap_alloc_bytes: number;
  go_sys_bytes: number;
  go_goroutines: number;
  go_num_gc: number;
  net_rx_bps: number;
  net_tx_bps: number;
  net_rx_total_bytes: number;
  net_tx_total_bytes: number;
  db_ping_ms: number;
  worker_ping_ms: number;
  wan_ping_ms: number;
  wan_reachable: boolean;
  api_avg_ms: number;
  api_p95_ms: number;
  db_pool_acquired: number;
  db_pool_idle: number;
  db_pool_total: number;
  db_pool_max: number;
  active_visitors: number;
  active_public_visitors?: number;
  active_admin_visitors?: number;
  requests_per_min: number;
  downloads_per_min: number;
  in_flight_requests: number;
  active_zip_streams: number;
  max_zip_streams: number;
  errors_5xx_last_min: number;
  worker: WorkerTelemetry;
  ssd_media: DiskUsage;
  hdd_originals: DiskUsage;
}

export type TelemetryRange =
  | "1m"
  | "5m"
  | "15m"
  | "1h"
  | "4h"
  | "12h"
  | "24h"
  | "3d"
  | "7d"
  | "14d"
  | "30d"
  | "custom";

export interface TrafficBucket {
  bucket_start: string;
  label: string;
  requests_total: number;
  page_views: number;
  unique_visitors: number;
  single_downloads: number;
  zip_downloads: number;
  zip_photos_downloaded: number;
  total_downloads: number;
  download_bytes: number;
  peak_active_visitors: number;
  peak_in_flight: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  errors_4xx?: number;
  errors_5xx: number;
}

export interface TrafficSummaryTotals {
  requests_total: number;
  page_views: number;
  peak_active_visitors: number;
  single_downloads: number;
  zip_downloads: number;
  zip_photos_downloaded: number;
  total_downloads: number;
  download_bytes: number;
  avg_latency_ms: number;
  errors_4xx?: number;
  errors_5xx: number;
}

export interface HealthSamplePoint {
  sampled_at: string;
  label?: string;
  cpu_pct: number;
  api_cpu_pct?: number;
  api_mem_bytes?: number;
  load_avg_1m?: number;
  ram_pct: number;
  go_goroutines?: number;
  db_pool_acquired?: number;
  db_pool_idle?: number;
  net_rx_bps: number;
  net_tx_bps: number;
  db_ping_ms: number;
  worker_ping_ms: number;
  wan_ping_ms: number;
  api_avg_ms: number;
  api_p95_ms: number;
  active_visitors: number;
  in_flight_requests: number;
  active_zip_streams: number;
  worker_cpu_pct?: number;
  worker_mem_bytes?: number;
  gpu_util_pct?: number;
  gpu_mem_used_mb?: number;
  gpu_temp_c?: number;
  errors_4xx?: number;
  errors_5xx?: number;
  congestion_level: CongestionLevel;
}

export interface EndpointMetric {
  method: string;
  path: string;
  count: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  error_4xx: number;
  error_5xx: number;
  total_bytes: number;
}

export interface BreakdownItem {
  label: string;
  count: number;
}

export interface StatusCodeBreakdown {
  ok_2xx: number;
  redir_3xx: number;
  client_4xx: number;
  server_5xx: number;
  rate_limit_429: number;
}

export interface RangeAnalytics {
  status_codes: StatusCodeBreakdown;
  endpoints: EndpointMetric[];
  devices: BreakdownItem[];
  browsers: BreakdownItem[];
  operating_systems: BreakdownItem[];
  categories: BreakdownItem[];
  unique_logged_users: number;
  unique_ips: number;
  total_log_events: number;
}

export interface LogRetentionSummary {
  retention_days: number;
  activity_log_rows: number;
  health_sample_rows: number;
  audit_log_rows: number;
  total_log_bytes_db: number;
  oldest_activity_log_at?: string;
  backup_count: number;
  backup_total_bytes: number;
  last_backup_at?: string;
  last_backup_status?: string;
  backup_schedule_label: string;
}

export interface SystemActivityLog {
  id: number;
  created_at: string;
  category: string;
  severity: string;
  action: string;
  actor_type: string;
  actor_user_id?: string;
  actor_email?: string;
  actor_name?: string;
  actor_role?: string;
  visitor_key?: string;
  method?: string;
  path?: string;
  query_string?: string;
  status_code: number;
  latency_ms: number;
  bytes_sent: number;
  ip_address?: string;
  user_agent?: string;
  device_type?: string;
  browser_name?: string;
  os_name?: string;
  referer?: string;
  request_id?: string;
  target_type?: string;
  target_id?: string;
  detail?: Record<string, unknown>;
}

export interface TrackedUserSummary {
  actor_key: string;
  actor_type: string;
  user_id?: string;
  display_name: string;
  email?: string;
  role: string;
  visitor_key?: string;
  total_events: number;
  page_views: number;
  downloads: number;
  likes_favs: number;
  admin_actions: number;
  error_count: number;
  avg_latency_ms: number;
  total_bytes: number;
  last_ip: string;
  last_device: string;
  last_browser: string;
  last_os: string;
  last_action: string;
  last_path: string;
  first_seen_at: string;
  last_seen_at: string;
}

export interface LogBackupRun {
  id: number;
  backup_date: string;
  trigger_reason: string;
  filename: string;
  period_start: string;
  period_end: string;
  row_count: number;
  file_size_bytes: number;
  sha256: string;
  status: string;
  error_message?: string;
  created_at: string;
}

export interface TopDownloadedPhoto {
  id: string;
  short_code: string;
  event_title: string;
  album_title: string;
  thumb_url: string;
  download_count: number;
}

export interface AdminTelemetryOverview {
  range: TelemetryRange;
  from_at?: string;
  to_at?: string;
  bucket_seconds?: number;
  sample_points?: number;
  is_custom_range?: boolean;
  live: SystemLiveMetrics;
  public_status: PublicTrafficStatus;
  settings: CongestionSettings;
  totals: TrafficSummaryTotals;
  traffic_series: TrafficBucket[];
  health_history: HealthSamplePoint[];
  top_downloaded: TopDownloadedPhoto[];
  analytics?: RangeAnalytics;
  retention?: LogRetentionSummary;
}

export type ZIPUploadStatus =
  | "uploading"
  | "assembling"
  | "extracting"
  | "completed"
  | "failed"
  | "cancelled";

export interface ZIPUploadSession {
  id: string;
  user_id: string;
  event_id: string;
  album_id: string;
  photographer_id: string;
  filename: string;
  file_fingerprint: string;
  total_size: number;
  chunk_size: number;
  total_chunks: number;
  uploaded_chunks: number[];
  uploaded_bytes: number;
  status: ZIPUploadStatus;
  extracted_total: number;
  enqueued_count: number;
  skipped_count: number;
  failed_count: number;
  error_message: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export type IssueReportSource = "manual" | "auto";
export type IssueReportUrgency = "normal" | "urgent";
export type IssueReportStatus = "open" | "investigating" | "resolved" | "dismissed";

export interface IssueReportAttachment {
  id: string;
  report_id: string;
  media_type: "image" | "video";
  filename: string;
  mime_type: string;
  size_bytes: number;
  media_url: string;
  created_at: string;
}

export interface IssueReport {
  id: string;
  ticket_code: string;
  tracking_token?: string;
  source: IssueReportSource;
  urgency: IssueReportUrgency;
  category: string;
  title: string;
  description: string;
  technical_details?: string;
  attachment_note: string;
  page_url: string;
  error_fingerprint?: string;
  error_stack?: string;
  status: IssueReportStatus;
  reporter_user_id?: string;
  reporter_name: string;
  reporter_email?: string;
  reporter_ip?: string;
  user_agent?: string;
  admin_note: string;
  resolved_by?: string;
  resolved_at?: string;
  occurrence_count: number;
  last_occurred_at: string;
  created_at: string;
  updated_at: string;
  attachments: IssueReportAttachment[];
}

export interface IssueReportTrackingView {
  ticket_code: string;
  urgency: IssueReportUrgency;
  category: string;
  title: string;
  status: IssueReportStatus;
  admin_note: string;
  attachment_count: number;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
}

export interface IssueReportSummaryStats {
  total: number;
  open: number;
  investigating: number;
  resolved: number;
  urgent_open: number;
  auto_detected: number;
}

export interface IssueReportAdminList {
  stats: IssueReportSummaryStats;
  reports: IssueReport[];
}

export interface VisionTag {
  tag: string;
  category: string;
  score: number;
}

export interface VisionCategoryCount {
  category: string;
  group?: string;
  is_auto_discovered?: boolean;
  count: number;
}

export interface PublicVisionStatus {
  ready: boolean;
  indexed_photos: number;
  total_categories?: number;
  categories: VisionCategoryCount[];
}

export interface AdminVisionOverview {
  available: boolean;
  ready: boolean;
  model: string;
  device: string;
  taxonomy_version?: string;
  taxonomy_size: number;
  curated_count?: number;
  dynamic_count?: number;
  indexed_photos: number;
  total_ready_photos: number;
  remaining_photos: number;
  outdated_photos?: number;
  failed_photos: number;
  active_category_count?: number;
  auto_discovered_categories?: number;
  reindex_running?: boolean;
  error_message?: string;
  categories: VisionCategoryCount[];
}

export interface AdminVisionPhotoItem {
  photo_id: string;
  short_code: string;
  thumb_url: string;
  preview_url: string;
  event_title: string;
  album_title: string;
  primary_category: string;
  category_group?: string;
  is_auto_discovered?: boolean;
  primary_confidence?: number;
  taxonomy_version?: string;
  tags: VisionTag[];
  scene_summary: string;
  dominant_tone: string;
  status: string;
  error_message?: string;
  indexed_at: string;
}

export interface AdminVisionPhotoList {
  items: AdminVisionPhotoItem[];
  total: number;
  limit: number;
  offset: number;
}

export type AIAnalyticsRange = "24h" | "7d" | "30d" | "90d";

export interface AIUsageSummary {
  total_unique_users: number;
  face_search_users: number;
  vision_search_users: number;
  total_face_consented: number;
  total_face_profiles: number;
  total_face_banned: number;
  total_ai_searches: number;
  face_searches: number;
  vision_text_searches: number;
  vision_category_filters: number;
  face_avg_latency_ms: number;
  vision_avg_latency_ms: number;
  peak_hour: number;
  peak_hour_count: number;
}

export interface AIUsageTimelinePoint {
  label: string;
  bucket_iso: string;
  face_searches: number;
  vision_text: number;
  vision_category: number;
  unique_users: number;
}

export interface AIUsageHourBucket {
  hour: number;
  label: string;
  face_searches: number;
  vision_searches: number;
  total: number;
}

export interface AIUsageGradeBucket {
  grade: string;
  unique_users: number;
  face_users: number;
  vision_users: number;
  consented_users: number;
  face_searches: number;
  vision_searches: number;
  total_uses: number;
}

export interface AIUsageClassroomBucket {
  class_room: string;
  grade: string;
  unique_users: number;
  consented_users: number;
  face_searches: number;
  vision_searches: number;
  total_uses: number;
}

export interface AIUsageQueryStat {
  query: string;
  count: number;
  unique_users: number;
}

export interface AIUsageCategoryStat {
  category: string;
  count: number;
  unique_users: number;
}

export interface AIUsageDeviceStat {
  device: string;
  count: number;
  unique_users: number;
}

export interface AIUsageAnalytics {
  range: AIAnalyticsRange;
  generated_at: string;
  summary: AIUsageSummary;
  timeline: AIUsageTimelinePoint[];
  hourly_frequency: AIUsageHourBucket[];
  by_grade: AIUsageGradeBucket[];
  top_classrooms: AIUsageClassroomBucket[];
  top_queries: AIUsageQueryStat[];
  top_categories: AIUsageCategoryStat[];
  by_device: AIUsageDeviceStat[];
}

export type NSFWStatus = "pending" | "safe" | "warning" | "nsfw" | "manual_review";
export type SubmissionStatus = "pending" | "approved" | "rejected";

export interface ExternalUploadLink {
  id: string;
  slug: string;
  is_random_token: boolean;
  title: string;
  description: string;
  created_by: string;
  created_by_name?: string;
  require_login: boolean;
  max_photos?: number | null;
  max_per_uploader?: number | null;
  uploaded_count: number;
  pending_count: number;
  approved_count: number;
  rejected_count: number;
  flagged_count: number;
  starts_at?: string | null;
  expires_at?: string | null;
  default_event_id?: string | null;
  default_event_title?: string;
  default_album_id?: string | null;
  default_album_title?: string;
  ai_nsfw_mode: "quarantine" | "auto_reject";
  is_active: boolean;
  share_url: string;
  created_at: string;
  updated_at: string;
}

export interface PublicUploadLinkInfo {
  slug: string;
  title: string;
  description: string;
  require_login: boolean;
  max_photos?: number | null;
  max_per_uploader?: number | null;
  uploaded_count: number;
  remaining_photos?: number | null;
  user_uploaded_count: number;
  user_remaining_photos?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
  is_active: boolean;
  can_upload: boolean;
  closed_reason?: string;
  upload_max_file_bytes: number;
  ai_nsfw_mode: "quarantine" | "auto_reject";
  logged_in: boolean;
  logged_in_name?: string;
  logged_in_instagram?: string;
}

export interface ExternalSubmission {
  id: string;
  link_id: string;
  link_slug?: string;
  link_title?: string;
  contributor_user_id?: string | null;
  contributor_email?: string;
  contributor_name: string;
  contributor_instagram?: string;
  show_credit_public: boolean;
  note?: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  width: number;
  height: number;
  nsfw_status: NSFWStatus;
  nsfw_score: number;
  nsfw_labels: string[];
  ai_suggested_category?: string;
  ai_tags: { tag: string; category: string; score: number }[];
  ai_scene_summary?: string;
  status: SubmissionStatus;
  reviewed_by?: string | null;
  reviewed_by_name?: string;
  reviewed_at?: string | null;
  reject_reason?: string;
  promoted_photo_id?: string | null;
  promoted_short_code?: string;
  promoted_event_id?: string | null;
  promoted_album_id?: string | null;
  default_event_id?: string | null;
  default_album_id?: string | null;
  preview_url: string;
  original_url: string;
  created_at: string;
}

export interface ExternalSubmissionStats {
  total_links: number;
  active_links: number;
  pending_count: number;
  flagged_pending_count: number;
  approved_count: number;
  rejected_count: number;
}

export interface ApproveSubmissionsResult {
  approved_count: number;
  failed_count: number;
  photo_ids: string[];
  errors?: string[];
}
