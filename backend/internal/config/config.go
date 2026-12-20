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
package config

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds strictly validated runtime settings.
// Zero fallback/default values are permitted anywhere in this loader.
type Config struct {
	AppEnv      string
	AppTimezone string
	LogLevel    string

	APIPort          int
	WorkerHealthPort int
	DBHost           string
	DBPort           int
	DBUser           string
	DBName           string
	DBPassword       string

	GalleryPublicHost string
	GalleryAdminHost  string
	GalleryImgHost    string
	CookieDomain      string
	SessionCookieName string
	CSRFCookieName    string
	OAuthCookieName   string

	MediaRoot     string
	OriginalsRoot string

	SessionHMACKey []byte
	CSRFHMACKey    []byte
	SessionTTL     time.Duration

	GoogleClientID      string
	GoogleClientSecret  string
	AllowedSchoolDomain string
	InitialAdminEmails  []string

	CloudflareZoneID        string
	CloudflarePurgeAPIToken string
	TakedownWebhookURL      string

	SMTPHost            string
	SMTPPort            int
	SMTPUsername        string
	SMTPPassword        string
	SMTPFromName        string
	CouncilCentralEmail string
	MonitorSilentEmails []string

	WorkerConcurrency     int
	WorkerStuckTimeout    time.Duration
	WorkerMaxAttempts     int
	UploadMaxFileBytes    int64
	BulkZIPMaxPhotos      int
	BulkZIPMaxConcurrent  int
}

func Load() (*Config, error) {
	c := &Config{}
	var err error

	if c.AppEnv, err = reqString("APP_ENV"); err != nil {
		return nil, err
	}
	if c.AppTimezone, err = reqString("APP_TIMEZONE"); err != nil {
		return nil, err
	}
	if c.LogLevel, err = reqString("LOG_LEVEL"); err != nil {
		return nil, err
	}

	if c.APIPort, err = reqPort("SCPHOTO_API_PORT"); err != nil {
		return nil, err
	}
	if c.WorkerHealthPort, err = reqPort("SCPHOTO_WORKER_HEALTH_PORT"); err != nil {
		return nil, err
	}
	if c.DBHost, err = reqString("SCPHOTO_DB_HOST"); err != nil {
		return nil, err
	}
	if c.DBPort, err = reqPort("SCPHOTO_DB_PORT"); err != nil {
		return nil, err
	}
	if c.DBUser, err = reqNonDefaultIdentifier("SCPHOTO_DB_USER"); err != nil {
		return nil, err
	}
	if c.DBName, err = reqNonDefaultIdentifier("SCPHOTO_DB_NAME"); err != nil {
		return nil, err
	}
	if c.DBPassword, err = reqSecret("SCPHOTO_DB_PASSWORD", 24); err != nil {
		return nil, err
	}

	if c.GalleryPublicHost, err = reqString("GALLERY_PUBLIC_HOST"); err != nil {
		return nil, err
	}
	if c.GalleryAdminHost, err = reqString("GALLERY_ADMIN_HOST"); err != nil {
		return nil, err
	}
	if c.GalleryImgHost, err = reqString("GALLERY_IMG_HOST"); err != nil {
		return nil, err
	}
	if c.CookieDomain, err = reqString("COOKIE_DOMAIN"); err != nil {
		return nil, err
	}
	if c.SessionCookieName, err = reqString("SESSION_COOKIE_NAME"); err != nil {
		return nil, err
	}
	if c.CSRFCookieName, err = reqString("CSRF_COOKIE_NAME"); err != nil {
		return nil, err
	}
	if c.OAuthCookieName, err = reqString("OAUTH_STATE_COOKIE_NAME"); err != nil {
		return nil, err
	}

	if c.MediaRoot, err = reqString("MEDIA_ROOT"); err != nil {
		return nil, err
	}
	if c.OriginalsRoot, err = reqString("ORIGINALS_ROOT"); err != nil {
		return nil, err
	}

	sessKey, err := reqSecret("SESSION_HMAC_KEY", 32)
	if err != nil {
		return nil, err
	}
	c.SessionHMACKey = []byte(sessKey)

	csrfKey, err := reqSecret("CSRF_HMAC_KEY", 32)
	if err != nil {
		return nil, err
	}
	c.CSRFHMACKey = []byte(csrfKey)

	ttlHours, err := reqPositiveInt("SESSION_TTL_HOURS")
	if err != nil {
		return nil, err
	}
	c.SessionTTL = time.Duration(ttlHours) * time.Hour

	if c.GoogleClientID, err = reqString("GOOGLE_OAUTH_CLIENT_ID"); err != nil {
		return nil, err
	}
	if c.GoogleClientSecret, err = reqSecret("GOOGLE_OAUTH_CLIENT_SECRET", 16); err != nil {
		return nil, err
	}
	if c.AllowedSchoolDomain, err = reqString("ALLOWED_SCHOOL_DOMAIN"); err != nil {
		return nil, err
	}
	rawAdmins, err := reqString("INITIAL_ADMIN_EMAILS")
	if err != nil {
		return nil, err
	}
	for _, part := range strings.Split(rawAdmins, ",") {
		cleaned := strings.ToLower(strings.TrimSpace(part))
		if cleaned != "" {
			c.InitialAdminEmails = append(c.InitialAdminEmails, cleaned)
		}
	}
	if len(c.InitialAdminEmails) < 1 {
		return nil, fmt.Errorf("INITIAL_ADMIN_EMAILS must contain at least one email address")
	}

	// Optional integration credentials (empty disables that integration cleanly)
	c.CloudflareZoneID = strings.TrimSpace(os.Getenv("CLOUDFLARE_ZONE_ID"))
	c.CloudflarePurgeAPIToken = strings.TrimSpace(os.Getenv("CLOUDFLARE_PURGE_API_TOKEN"))
	c.TakedownWebhookURL = strings.TrimSpace(os.Getenv("TAKEDOWN_WEBHOOK_URL"))

	c.SMTPHost = strings.TrimSpace(os.Getenv("SMTP_HOST"))
	if rawSMTPPort := strings.TrimSpace(os.Getenv("SMTP_PORT")); rawSMTPPort != "" {
		p, pErr := strconv.Atoi(rawSMTPPort)
		if pErr != nil || p < 1 || p > 65535 {
			return nil, fmt.Errorf("SMTP_PORT must be a valid TCP port")
		}
		c.SMTPPort = p
	}
	c.SMTPUsername = strings.TrimSpace(os.Getenv("SMTP_USERNAME"))
	c.SMTPPassword = strings.TrimSpace(os.Getenv("SMTP_PASSWORD"))
	c.SMTPFromName = strings.TrimSpace(os.Getenv("SMTP_FROM_NAME"))
	c.CouncilCentralEmail = strings.ToLower(strings.TrimSpace(os.Getenv("COUNCIL_CENTRAL_EMAIL")))
	if rawMonitor := strings.TrimSpace(os.Getenv("MONITOR_SILENT_EMAILS")); rawMonitor != "" {
		for _, part := range strings.Split(rawMonitor, ",") {
			if cleaned := strings.ToLower(strings.TrimSpace(part)); cleaned != "" {
				c.MonitorSilentEmails = append(c.MonitorSilentEmails, cleaned)
			}
		}
	}

	if c.WorkerConcurrency, err = reqPositiveInt("WORKER_CONCURRENCY"); err != nil {
		return nil, err
	}
	stuckMinutes, err := reqPositiveInt("WORKER_STUCK_TIMEOUT_MINUTES")
	if err != nil {
		return nil, err
	}
	c.WorkerStuckTimeout = time.Duration(stuckMinutes) * time.Minute
	if c.WorkerMaxAttempts, err = reqPositiveInt("WORKER_MAX_ATTEMPTS"); err != nil {
		return nil, err
	}

	maxUpload, err := reqPositiveInt64("UPLOAD_MAX_FILE_BYTES")
	if err != nil {
		return nil, err
	}
	if maxUpload > 100*1024*1024 {
		return nil, fmt.Errorf("UPLOAD_MAX_FILE_BYTES (%d) exceeds Cloudflare 100 MB request limit", maxUpload)
	}
	c.UploadMaxFileBytes = maxUpload

	if c.BulkZIPMaxPhotos, err = reqPositiveInt("BULK_ZIP_MAX_PHOTOS"); err != nil {
		return nil, err
	}
	if c.BulkZIPMaxConcurrent, err = reqPositiveInt("BULK_ZIP_MAX_CONCURRENT"); err != nil {
		return nil, err
	}

	if err := validateConfig(c); err != nil {
		return nil, err
	}
	return c, nil
}

// LoadWorker loads strictly the minimal configuration needed by scphoto_worker,
// avoiding exposure of web/auth/tunnel/SMTP secrets to the image-processing container.
func LoadWorker() (*Config, error) {
	c := &Config{}
	var err error

	if c.AppEnv, err = reqString("APP_ENV"); err != nil {
		return nil, err
	}
	if c.AppTimezone, err = reqString("APP_TIMEZONE"); err != nil {
		return nil, err
	}
	if c.LogLevel, err = reqString("LOG_LEVEL"); err != nil {
		return nil, err
	}
	if c.WorkerHealthPort, err = reqPort("SCPHOTO_WORKER_HEALTH_PORT"); err != nil {
		return nil, err
	}
	if c.DBHost, err = reqString("SCPHOTO_DB_HOST"); err != nil {
		return nil, err
	}
	if c.DBPort, err = reqPort("SCPHOTO_DB_PORT"); err != nil {
		return nil, err
	}
	if c.DBUser, err = reqNonDefaultIdentifier("SCPHOTO_DB_USER"); err != nil {
		return nil, err
	}
	if c.DBName, err = reqNonDefaultIdentifier("SCPHOTO_DB_NAME"); err != nil {
		return nil, err
	}
	if c.DBPassword, err = reqSecret("SCPHOTO_DB_PASSWORD", 24); err != nil {
		return nil, err
	}
	if c.MediaRoot, err = reqString("MEDIA_ROOT"); err != nil {
		return nil, err
	}
	if c.OriginalsRoot, err = reqString("ORIGINALS_ROOT"); err != nil {
		return nil, err
	}
	if c.WorkerConcurrency, err = reqPositiveInt("WORKER_CONCURRENCY"); err != nil {
		return nil, err
	}
	stuckMinutes, err := reqPositiveInt("WORKER_STUCK_TIMEOUT_MINUTES")
	if err != nil {
		return nil, err
	}
	c.WorkerStuckTimeout = time.Duration(stuckMinutes) * time.Minute
	if c.WorkerMaxAttempts, err = reqPositiveInt("WORKER_MAX_ATTEMPTS"); err != nil {
		return nil, err
	}
	if c.WorkerHealthPort == c.DBPort {
		return nil, fmt.Errorf("worker and db ports must be distinct (worker=%d, db=%d)", c.WorkerHealthPort, c.DBPort)
	}
	return c, nil
}

// WorkerInternalAuthToken derives a domain-separated internal authentication token
// shared strictly between scphoto_api and scphoto_worker for detailed metrics probing.
func (c *Config) WorkerInternalAuthToken() string {
	mac := hmac.New(sha256.New, []byte(c.DBPassword))
	_, _ = mac.Write([]byte("scphoto-worker-internal-metrics-v1"))
	return hex.EncodeToString(mac.Sum(nil))
}

func (c *Config) DatabaseURL() string {
	sslMode := strings.TrimSpace(os.Getenv("DB_SSLMODE"))
	if sslMode == "" {
		sslMode = "disable"
	}
	q := url.Values{}
	q.Set("sslmode", sslMode)
	q.Set("TimeZone", c.AppTimezone)
	u := &url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(c.DBUser, c.DBPassword),
		Host:     fmt.Sprintf("%s:%d", c.DBHost, c.DBPort),
		Path:     "/" + c.DBName,
		RawQuery: q.Encode(),
	}
	return u.String()
}

func (c *Config) ImgBaseURL() string {
	return "https://" + c.GalleryImgHost
}

// IsMonitorEmail returns true for dedicated silent monitor accounts (such as the central council
// account council@example.org) that must not generate database logs or telemetry writes.
func (c *Config) IsMonitorEmail(email string) bool {
	clean := strings.ToLower(strings.TrimSpace(email))
	if clean == "" {
		return false
	}
	if clean == "council@example.org" {
		return true
	}
	if c.CouncilCentralEmail != "" && clean == c.CouncilCentralEmail {
		return true
	}
	for _, m := range c.MonitorSilentEmails {
		if clean == m {
			return true
		}
	}
	return false
}

func reqString(key string) (string, error) {
	v := strings.TrimSpace(os.Getenv(key))
	if len(v) < 1 {
		return "", fmt.Errorf("missing required environment variable: %s", key)
	}
	return v, nil
}

func reqPositiveInt(key string) (int, error) {
	raw, err := reqString(key)
	if err != nil {
		return 0, err
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 1 {
		return 0, fmt.Errorf("environment variable %s must be a positive integer", key)
	}
	return n, nil
}

func reqPositiveInt64(key string) (int64, error) {
	raw, err := reqString(key)
	if err != nil {
		return 0, err
	}
	n, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || n < 1 {
		return 0, fmt.Errorf("environment variable %s must be a positive integer", key)
	}
	return n, nil
}
