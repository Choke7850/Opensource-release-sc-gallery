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
package domain

import (
	"errors"
	"net/http"
)

type AppError struct {
	HTTPStatus int            `json:"-"`
	Code       string         `json:"code"`
	Message    string         `json:"message"`
	Details    map[string]any `json:"details,omitempty"`
}

func (e *AppError) Error() string {
	return e.Code + ": " + e.Message
}

func NewError(status int, code, message string, details map[string]any) *AppError {
	return &AppError{
		HTTPStatus: status,
		Code:       code,
		Message:    message,
		Details:    details,
	}
}

func AsAppError(err error) (*AppError, bool) {
	var ae *AppError
	if errors.As(err, &ae) {
		return ae, true
	}
	return nil, false
}

var (
	ErrUnauthorized     = NewError(http.StatusUnauthorized, "AUTH_REQUIRED", "กรุณาเข้าสู่ระบบก่อนดำเนินการ", nil)
	ErrForbidden        = NewError(http.StatusForbidden, "FORBIDDEN", "คุณไม่มีสิทธิ์ดำเนินการในส่วนนี้", nil)
	ErrDomainNotAllowed = NewError(http.StatusForbidden, "AUTH_DOMAIN_NOT_ALLOWED", "กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียน (@example.edu) หรือบัญชีที่ได้รับอนุญาต", nil)
	ErrCSRFInvalid      = NewError(http.StatusForbidden, "CSRF_INVALID", "โทเคนความปลอดภัยไม่ถูกต้อง กรุณารีเฟรชหน้าเว็บแล้วลองใหม่", nil)
	ErrNotFound         = NewError(http.StatusNotFound, "NOT_FOUND", "ไม่พบข้อมูลที่ต้องการ", nil)
	ErrRateLimited      = NewError(http.StatusTooManyRequests, "RATE_LIMITED", "คุณส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่", nil)
	ErrBusy             = NewError(http.StatusServiceUnavailable, "SERVICE_BUSY", "ระบบกำลังเตรียมไฟล์ให้ผู้ใช้อื่นอยู่ กรุณาลองใหม่ในอีกสักครู่", nil)
	ErrJobLeaseLost     = errors.New("worker job lease lost to another worker or reaper")
)
