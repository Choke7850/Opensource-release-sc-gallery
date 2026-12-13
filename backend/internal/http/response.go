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

package httpserver

import (
	"encoding/json"
	"io"
	"net/http"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/http/middleware"
)

type PaginationMeta struct {
	NextCursor string `json:"next_cursor,omitempty"`
	HasMore    bool   `json:"has_more"`
	Limit      int    `json:"limit"`
}

func WriteJSON(w http.ResponseWriter, r *http.Request, status int, data any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"data": data,
		"meta": map[string]any{"request_id": middleware.GetRequestID(r.Context())},
	})
}

func WritePaginatedJSON(w http.ResponseWriter, r *http.Request, data any, page PaginationMeta) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"data":       data,
		"pagination": page,
		"meta":       map[string]any{"request_id": middleware.GetRequestID(r.Context())},
	})
}

func WriteError(w http.ResponseWriter, r *http.Request, err error) {
	status := http.StatusInternalServerError
	code := "INTERNAL_ERROR"
	msg := "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่อีกครั้ง"
	var details map[string]any

	if ae, ok := domain.AsAppError(err); ok {
		status = ae.HTTPStatus
		code = ae.Code
		msg = ae.Message
		details = ae.Details
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	errObj := map[string]any{
		"code":    code,
		"message": msg,
	}
	if len(details) > 0 {
		errObj["details"] = details
	}
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": errObj,
		"meta":  map[string]any{"request_id": middleware.GetRequestID(r.Context())},
	})
}

func DecodeJSON(r *http.Request, dst any, maxBytes int64) error {
	if maxBytes < 1024 {
		maxBytes = 1024 * 1024
	}
	dec := json.NewDecoder(io.LimitReader(r.Body, maxBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return domain.NewError(http.StatusBadRequest, "INVALID_JSON", "รูปแบบข้อมูล JSON ไม่ถูกต้อง", nil)
	}
	return nil
}
