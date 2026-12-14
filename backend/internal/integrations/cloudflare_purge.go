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

package integrations

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"regexp"
	"strings"
	"time"
)

var cloudflareZoneIDPattern = regexp.MustCompile(`^[a-fA-F0-9]{32}$`)

type CloudflarePurger struct {
	zoneID     string
	apiToken   string
	httpClient *http.Client
	log        *slog.Logger
}

func NewCloudflarePurger(zoneID, apiToken string, log *slog.Logger) *CloudflarePurger {
	cleanedZone := strings.TrimSpace(zoneID)
	if cleanedZone != "" && !cloudflareZoneIDPattern.MatchString(cleanedZone) {
		if log != nil {
			log.Warn("invalid_cloudflare_zone_id_disabled")
		}
		cleanedZone = ""
	}
	return &CloudflarePurger{
		zoneID:     cleanedZone,
		apiToken:   strings.TrimSpace(apiToken),
		httpClient: &http.Client{Timeout: 10 * time.Second},
		log:        log,
	}
}

func (c *CloudflarePurger) Configured() bool {
	return cloudflareZoneIDPattern.MatchString(c.zoneID) && len(c.apiToken) > 0
}

// PurgeURLs purges specific image URLs (thumb + preview) from Cloudflare Edge Cache immediately on Takedown.
func (c *CloudflarePurger) PurgeURLs(ctx context.Context, urls []string) (bool, error) {
	if len(urls) < 1 {
		return false, nil
	}
	if !c.Configured() {
		c.log.Warn("cloudflare cache purge skipped (CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_API_TOKEN not set)", "url_count", len(urls))
		return false, nil
	}

	payload, err := json.Marshal(map[string]any{"files": urls})
	if err != nil {
		return false, err
	}

	endpoint := fmt.Sprintf("https://api.cloudflare.com/client/v4/zones/%s/purge_cache", c.zoneID)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return false, err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiToken)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return false, fmt.Errorf("cloudflare purge request failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 16*1024))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return false, fmt.Errorf("cloudflare purge status %d: %s", resp.StatusCode, string(body))
	}
	return true, nil
}
