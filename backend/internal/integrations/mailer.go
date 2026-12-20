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
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"html"
	"log/slog"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"sync"
	"time"
)

type EmailButton struct {
	Label   string
	URL     string
	Primary bool
}

type EmailField struct {
	Label string
	Value string
}

type EmailMessage struct {
	To       []string
	Bcc      []string
	Subject  string
	Badge    string
	Accent   string
	Headline string
	Intro    string
	Fields   []EmailField
	BodyNote string
	Buttons  []EmailButton
}

type SMTPMailer struct {
	host     string
	port     int
	username string
	password string
	fromName string
	log      *slog.Logger

	queue chan EmailMessage
	wg    sync.WaitGroup
	once  sync.Once
}

func NewSMTPMailer(host string, port int, username, password, fromName string, log *slog.Logger) *SMTPMailer {
	m := &SMTPMailer{
		host:     strings.TrimSpace(host),
		port:     port,
		username: strings.TrimSpace(username),
		password: strings.TrimSpace(password),
		fromName: strings.TrimSpace(fromName),
		log:      log,
		queue:    make(chan EmailMessage, 256),
	}
	if len(m.fromName) == 0 {
		m.fromName = "SC SC Photo Gallery"
	}
	if m.Enabled() {
		m.wg.Add(1)
		go m.worker()
		m.log.Info("smtp_mailer_enabled", "host", m.host, "port", m.port, "sender", m.username)
	} else {
		m.log.Info("smtp_mailer_disabled")
	}
	return m
}

func (m *SMTPMailer) Enabled() bool {
	return len(m.host) > 0 && m.port > 0 && len(m.username) > 0 && len(m.password) > 0
}

func (m *SMTPMailer) Enqueue(msg EmailMessage) {
	if !m.Enabled() {
		return
	}
	if len(msg.To) == 0 && len(msg.Bcc) == 0 {
		return
	}
	select {
	case m.queue <- msg:
	default:
		m.log.Warn("smtp_queue_full_dropped", "subject", msg.Subject)
	}
}

// SendSync sends an email immediately and returns any SMTP error (used for Super Admin SMTP test).
func (m *SMTPMailer) SendSync(msg EmailMessage) error {
	if !m.Enabled() {
		return fmt.Errorf("ระบบส่งอีเมล SMTP ยังไม่ได้ตั้งค่าใน .env")
	}
	return m.deliverChunked(msg)
}

func (m *SMTPMailer) Close() {
	if !m.Enabled() {
		return
	}
	m.once.Do(func() {
		close(m.queue)
		m.wg.Wait()
	})
}

func (m *SMTPMailer) worker() {
	defer m.wg.Done()
	for msg := range m.queue {
		if err := m.deliverChunked(msg); err != nil {
			m.log.Warn("smtp_send_retrying", "subject", msg.Subject, "error", err.Error())
			time.Sleep(3 * time.Second)
			if retryErr := m.deliverChunked(msg); retryErr != nil {
				m.log.Error("smtp_send_failed", "subject", msg.Subject, "error", retryErr.Error())
			}
		}
	}
}

func (m *SMTPMailer) deliverChunked(msg EmailMessage) error {
	toList := dedupeAddresses(msg.To)
	bccList := dedupeAddressesExcluding(msg.Bcc, toList)

	if len(toList) == 0 && len(bccList) == 0 {
		return nil
	}
	// If only BCC recipients exist, set visible To header to the sender mailbox so Gmail never rejects empty To.
	visibleTo := toList
	if len(visibleTo) == 0 {
		visibleTo = []string{m.username}
	}

	const maxBccPerChunk = 40
	if len(bccList) == 0 {
		return m.sendOnce(visibleTo, toList, msg)
	}
	for start := 0; start < len(bccList); start += maxBccPerChunk {
		end := start + maxBccPerChunk
		if end > len(bccList) {
			end = len(bccList)
		}
		chunk := bccList[start:end]
		rcpts := make([]string, 0, len(toList)+len(chunk))
		if start == 0 {
			rcpts = append(rcpts, toList...)
		}
		rcpts = append(rcpts, chunk...)
		if err := m.sendOnce(visibleTo, rcpts, msg); err != nil {
			return err
		}
	}
	return nil
}

func (m *SMTPMailer) sendOnce(visibleTo, envelopeRcpts []string, msg EmailMessage) error {
	if len(envelopeRcpts) == 0 {
		return nil
	}
	raw := m.buildMIME(visibleTo, msg)
	addr := net.JoinHostPort(m.host, strconv.Itoa(m.port))

	dialer := &net.Dialer{Timeout: 15 * time.Second}
	conn, err := dialer.Dial("tcp", addr)
	if err != nil {
		return fmt.Errorf("smtp dial: %w", err)
	}
	_ = conn.SetDeadline(time.Now().Add(30 * time.Second))

	client, err := smtp.NewClient(conn, m.host)
	if err != nil {
		_ = conn.Close()
		return fmt.Errorf("smtp client init: %w", err)
	}
	defer func() {
		_ = client.Quit()
	}()

	if ok, _ := client.Extension("STARTTLS"); ok {
		tlsCfg := &tls.Config{
			ServerName: m.host,
			MinVersion: tls.VersionTLS12,
		}
		if err := client.StartTLS(tlsCfg); err != nil {
			return fmt.Errorf("smtp starttls: %w", err)
		}
	}

	auth := smtp.PlainAuth("", m.username, m.password, m.host)
	if err := client.Auth(auth); err != nil {
		return fmt.Errorf("smtp auth: %w", err)
	}
	if err := client.Mail(m.username); err != nil {
		return fmt.Errorf("smtp mail from: %w", err)
	}
	accepted := 0
	for _, rcpt := range envelopeRcpts {
		if err := client.Rcpt(rcpt); err != nil {
			m.log.Warn("smtp_rcpt_rejected", "rcpt", rcpt, "error", err.Error())
			continue
		}
		accepted++
	}
	if accepted == 0 {
		return fmt.Errorf("smtp: zero recipients accepted")
	}
	wc, err := client.Data()
	if err != nil {
		return fmt.Errorf("smtp data: %w", err)
	}
	if _, err := wc.Write(raw); err != nil {
		_ = wc.Close()
		return fmt.Errorf("smtp write body: %w", err)
	}
	if err := wc.Close(); err != nil {
		return fmt.Errorf("smtp close data: %w", err)
	}
	m.log.Info("smtp_email_sent", "subject", msg.Subject, "rcpt_count", len(envelopeRcpts))
	return nil
}

func (m *SMTPMailer) buildMIME(visibleTo []string, msg EmailMessage) []byte {
	boundary := fmt.Sprintf("scphoto_%d", time.Now().UnixNano())
	encodedFrom := mime.BEncoding.Encode("utf-8", m.fromName)
	encodedSubj := mime.BEncoding.Encode("utf-8", msg.Subject)

	var buf bytes.Buffer
	buf.WriteString(fmt.Sprintf("From: %s <%s>\r\n", encodedFrom, m.username))
	buf.WriteString(fmt.Sprintf("To: %s\r\n", strings.Join(visibleTo, ", ")))
	buf.WriteString(fmt.Sprintf("Subject: %s\r\n", encodedSubj))
	buf.WriteString(fmt.Sprintf("Date: %s\r\n", time.Now().Format(time.RFC1123Z)))
	buf.WriteString("MIME-Version: 1.0\r\n")
	buf.WriteString(fmt.Sprintf("Content-Type: multipart/alternative; boundary=\"%s\"\r\n", boundary))
	buf.WriteString("\r\n")

	plainText := renderPlainTextEmail(msg)
	buf.WriteString(fmt.Sprintf("--%s\r\n", boundary))
	buf.WriteString("Content-Type: text/plain; charset=\"UTF-8\"\r\n")
	buf.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
	buf.WriteString(wrapBase64(plainText))
	buf.WriteString("\r\n")

	htmlBody := renderHTMLEmail(msg)
	buf.WriteString(fmt.Sprintf("--%s\r\n", boundary))
	buf.WriteString("Content-Type: text/html; charset=\"UTF-8\"\r\n")
	buf.WriteString("Content-Transfer-Encoding: base64\r\n\r\n")
	buf.WriteString(wrapBase64(htmlBody))
	buf.WriteString("\r\n")

	buf.WriteString(fmt.Sprintf("--%s--\r\n", boundary))
	return buf.Bytes()
}

func wrapBase64(s string) string {
	enc := base64.StdEncoding.EncodeToString([]byte(s))
	var out strings.Builder
	for i := 0; i < len(enc); i += 76 {
		end := i + 76
		if end > len(enc) {
			end = len(enc)
		}
		out.WriteString(enc[i:end])
		out.WriteString("\r\n")
	}
	return out.String()
}

func renderPlainTextEmail(msg EmailMessage) string {
	var b strings.Builder
	b.WriteString(msg.Headline + "\n")
	b.WriteString(strings.Repeat("=", 48) + "\n\n")
	if len(msg.Intro) > 0 {
		b.WriteString(msg.Intro + "\n\n")
	}
	for _, f := range msg.Fields {
		if len(f.Value) == 0 {
			continue
		}
		b.WriteString(fmt.Sprintf("- %s: %s\n", f.Label, f.Value))
	}
	if len(msg.BodyNote) > 0 {
		b.WriteString("\n" + msg.BodyNote + "\n")
	}
	if len(msg.Buttons) > 0 {
		b.WriteString("\nลิงก์ด่วน:\n")
		for _, btn := range msg.Buttons {
			b.WriteString(fmt.Sprintf("* %s: %s\n", btn.Label, btn.URL))
		}
	}
	b.WriteString("\n--\nคณะกรรมการสภานักเรียน โรงเรียนของคุณ (Your School) (สภาฝ่าย IT)\n")
	b.WriteString("Instagram ทางการ: https://www.instagram.com/your_organization_ig\n")
	b.WriteString("ติดต่อสภาฝ่าย IT: https://www.instagram.com/your_it_support_ig\n")
	return b.String()
}

func renderHTMLEmail(msg EmailMessage) string {
	accent := msg.Accent
	if len(accent) == 0 {
		accent = "#7c3aed"
	}
	badge := msg.Badge
	if len(badge) == 0 {
		badge = "แจ้งเตือนระบบคลังภาพสภานักเรียน"
	}

	var rowsHTML strings.Builder
	for _, f := range msg.Fields {
		if len(strings.TrimSpace(f.Value)) == 0 {
			continue
		}
		rowsHTML.WriteString(fmt.Sprintf(`
<tr>
  <td style="padding:8px 12px;border-bottom:1px solid #ececf2;color:#6b7280;font-size:13px;width:34%%;vertical-align:top;">%s</td>
  <td style="padding:8px 12px;border-bottom:1px solid #ececf2;color:#111827;font-size:13px;font-weight:600;vertical-align:top;word-break:break-word;">%s</td>
</tr>`, html.EscapeString(f.Label), html.EscapeString(f.Value)))
	}

	var noteHTML string
	if len(strings.TrimSpace(msg.BodyNote)) > 0 {
		noteHTML = fmt.Sprintf(`
<div style="margin-top:16px;padding:14px 16px;border-radius:12px;background:#f7f7fb;border:1px solid #e5e7eb;color:#1f2937;font-size:13px;line-height:1.65;white-space:pre-line;">%s</div>`,
			html.EscapeString(msg.BodyNote))
	}

	var buttonsHTML strings.Builder
	if len(msg.Buttons) > 0 {
		buttonsHTML.WriteString(`<div style="margin-top:22px;">`)
		for _, btn := range msg.Buttons {
			if len(strings.TrimSpace(btn.URL)) == 0 {
				continue
			}
			bg := "#f3f4f6"
			fg := "#111827"
			border := "1px solid #d1d5db"
			if btn.Primary {
				bg = accent
				fg = "#ffffff"
				border = "1px solid " + accent
			}
			buttonsHTML.WriteString(fmt.Sprintf(
				`<a href="%s" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:0 8px 8px 0;padding:11px 20px;border-radius:999px;background:%s;color:%s;border:%s;font-size:13px;font-weight:600;text-decoration:none;">%s</a>`,
				html.EscapeString(btn.URL), bg, fg, border, html.EscapeString(btn.Label),
			))
		}
		buttonsHTML.WriteString(`</div>`)
	}

	return fmt.Sprintf(`<!DOCTYPE html>
<html lang="th">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:24px 12px;background:#f4f4f8;font-family:'IBM Plex Sans Thai','Segoe UI',Tahoma,sans-serif;color:#111827;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr><td style="height:5px;background:%s;font-size:0;line-height:0;">&nbsp;</td></tr>
    <tr>
      <td style="padding:26px 26px 22px 26px;">
        <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:#f3e8ff;color:#6d28d9;font-size:11px;font-weight:700;letter-spacing:0.02em;">%s</div>
        <h1 style="margin:12px 0 8px 0;font-size:20px;line-height:1.35;color:#111827;">%s</h1>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:1.65;color:#4b5563;">%s</p>
        <table role="presentation" cellpadding="0" cellspacing="0" width="100%%" style="border-collapse:collapse;border:1px solid #ececf2;border-radius:12px;overflow:hidden;">
          %s
        </table>
        %s
        %s
      </td>
    </tr>
    <tr>
      <td style="padding:16px 26px;background:#fafafa;border-top:1px solid #ececf2;font-size:11px;line-height:1.6;color:#6b7280;">
        <div><strong>ระบบคลังภาพกิจกรรม สภานักเรียนโรงเรียนของคุณ (Your School)</strong> (พัฒนาโดย สภาฝ่าย IT)</div>
        <div>อีเมลนี้ส่งโดยระบบอัตโนมัติ • ติดต่อสภาฝ่าย IT ได้ที่ <a href="https://www.instagram.com/your_it_support_ig" style="color:#7c3aed;text-decoration:none;">@your_it_support_ig</a> หรือ <a href="mailto:council@example.org" style="color:#7c3aed;text-decoration:none;">council@example.org</a></div>
      </td>
    </tr>
  </table>
</body>
</html>`,
		accent,
		html.EscapeString(badge),
		html.EscapeString(msg.Headline),
		html.EscapeString(msg.Intro),
		rowsHTML.String(),
		noteHTML,
		buttonsHTML.String(),
	)
}

func sanitizeSMTPAddress(raw string) (string, bool) {
	trimmed := strings.ToLower(strings.TrimSpace(raw))
	if len(trimmed) < 3 || len(trimmed) > 254 {
		return "", false
	}
	if strings.ContainsAny(trimmed, "\r\n\t <>\",;:\\") {
		return "", false
	}
	parsed, err := mail.ParseAddress(trimmed)
	if err != nil || !strings.EqualFold(parsed.Address, trimmed) {
		return "", false
	}
	return trimmed, true
}

func dedupeAddresses(list []string) []string {
	seen := make(map[string]struct{}, len(list))
	out := make([]string, 0, len(list))
	for _, raw := range list {
		c, ok := sanitizeSMTPAddress(raw)
		if !ok {
			continue
		}
		if _, dup := seen[c]; dup {
			continue
		}
		seen[c] = struct{}{}
		out = append(out, c)
	}
	return out
}

func dedupeAddressesExcluding(list, exclude []string) []string {
	blocked := make(map[string]struct{}, len(exclude))
	for _, raw := range exclude {
		if c, ok := sanitizeSMTPAddress(raw); ok {
			blocked[c] = struct{}{}
		}
	}
	seen := make(map[string]struct{}, len(list))
	out := make([]string, 0, len(list))
	for _, raw := range list {
		c, ok := sanitizeSMTPAddress(raw)
		if !ok {
			continue
		}
		if _, skip := blocked[c]; skip {
			continue
		}
		if _, dup := seen[c]; dup {
			continue
		}
		seen[c] = struct{}{}
		out = append(out, c)
	}
	return out
}
