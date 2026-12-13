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
	"log/slog"
	"net/http"
	"time"
)

type WebhookNotifier struct {
	url        string
	httpClient *http.Client
	log        *slog.Logger
}

func NewWebhookNotifier(webhookURL string, log *slog.Logger) *WebhookNotifier {
	return &WebhookNotifier{
		url:        webhookURL,
		httpClient: &http.Client{Timeout: 6 * time.Second},
		log:        log,
	}
}

func (w *WebhookNotifier) NotifyTakedownAsync(shortCode, reporterEmail, category, detail string) {
	if w.url == "" {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
		defer cancel()

		msg := fmt.Sprintf("[PDPA Takedown] Photo %s reported by %s | Category: %s | Detail: %s",
			shortCode, reporterEmail, category, detail)
		body, _ := json.Marshal(map[string]any{"content": msg})
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, w.url, bytes.NewReader(body))
		if err != nil {
			return
		}
		req.Header.Set("Content-Type", "application/json")
		resp, err := w.httpClient.Do(req)
		if err != nil {
			w.log.Warn("takedown webhook delivery failed", "short_code", shortCode, "error", err.Error())
			return
		}
		_ = resp.Body.Close()
	}()
}
