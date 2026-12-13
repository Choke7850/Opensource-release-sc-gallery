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

package security

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"
)

// ContentValidationResult represents the outcome of server-side Layer-2 profanity, spam, gibberish, and code filtering.
type ContentValidationResult struct {
	Valid bool
	Error string
}

var profanityList = []string{
	// Thai Sexual / Anatomical
	"หี", "แตด", "ควย", "เย็ด", "เยด", "เเย็ด", "เงี่ยน", "จิ๋ม", "จ๋ิม", "หำ", "หํา", "กะหรี่", "กะหรี",
	"อมควย", "เลียหี", "เย็ดแม่", "เย็ดแม่ง", "เย็ดหมา", "เย็ดตูด", "เย็ดตรูด", "ตูด", "แคม", "บิ๋ม", "หีเหม็น", "ควยเล็ก",
	// Thai Insults & Swears
	"เหี้ย", "เหีย", "เห้", "สัส", "สัด", "สัสๆ", "เชี่ย", "เชีย", "กู", "มึง", "ส้นตีน", "ชั่ว", "ดอกทอง", "อีดอก",
	"อีสัตว์", "อีเหี้ย", "อีควาย", "อีเปรต", "อีห่า", "อีหน้าหมา", "อีชั่ว", "ห่า", "เฆี่ยน",
	// Disguised / Leetspeak / Spaced Thai
	"คvย", "ค.ว.ย", "ค ว ย", "ค*ย", "ห.ี", "ห ี", "ห*ี", "แ.ต.ด", "แ ต ด", "เ.ย็.ด", "เย็d", "เp็ด", "กxุ", "mึง",
	// English Profanity & Leetspeak
	"fuck", "shit", "bitch", "asshole", "dick", "pussy", "cunt", "bastard", "slut", "whore", "nigger", "faggot",
	"f*ck", "b!tch", "s*it", "a$$hole", "f.u.c.k", "d!ck", "p*ssy",
}

var profanityRegexes = []*regexp.Regexp{
	regexp.MustCompile(`(?i)ห[.\s\*_~-]*ี`),
	regexp.MustCompile(`(?i)แ[.\s\*_~-]*ต[.\s\*_~-]*ด`),
	regexp.MustCompile(`(?i)ค[.\s\*_~-]*[วv][.\s\*_~-]*ย`),
	regexp.MustCompile(`(?i)เ[.\s\*_~-]*ย[.\s\*_~-]*[็d][.\s\*_~-]*ด`),
	regexp.MustCompile(`(?i)จ[.\s\*_~-]*ิ[.\s\*_~-]*๋[.\s\*_~-]*ม`),
	regexp.MustCompile(`(?i)เงี[.\s\*_~-]*่[.\s\*_~-]*ย[.\s\*_~-]*น`),
	regexp.MustCompile(`(?i)ก[.\s\*_~-]*ะ[.\s\*_~-]*ห[.\s\*_~-]*ร[.\s\*_~-]*ี่`),
	regexp.MustCompile(`(?i)f[.\s\*_~-]*u[.\s\*_~-]*c[.\s\*_~-]*k`),
	regexp.MustCompile(`(?i)s[.\s\*_~-]*h[.\s\*_~-]*i[.\s\*_~-]*t`),
	regexp.MustCompile(`(?i)b[.\s\*_~-]*i[.\s\*_~-]*t[.\s\*_~-]*c[.\s\*_~-]*h`),
	regexp.MustCompile(`(?i)p[.\s\*_~-]*u[.\s\*_~-]*s[.\s\*_~-]*s[.\s\*_~-]*y`),
	regexp.MustCompile(`(?i)c[.\s\*_~-]*u[.\s\*_~-]*n[.\s\*_~-]*t`),
	regexp.MustCompile(`(?i)d[.\s\*_~-]*i[.\s\*_~-]*c[.\s\*_~-]*k`),
}

var (
	rePureDigits       = regexp.MustCompile(`^\d+$`)
	reSymbolOnly       = regexp.MustCompile(`^[\/*\-+=._!@#$%^&(),?:;'"<>{}\[\]\\~` + "`" + `|]+$`)
	reSymbolRun        = regexp.MustCompile(`[\/*\-+=._!@#$%^&(),?:;'"<>{}\[\]\\~` + "`" + `|]{4,}`)
	reThaiVowelOrTone  = regexp.MustCompile(`[ะ-ูเ-์]`)
	reCodePatterns     = []*regexp.Regexp{
		regexp.MustCompile(`(?i)<[a-zA-Z\/][^>]*>`),                                               // HTML tags
		regexp.MustCompile(`(?i)<\?php`),                                                          // PHP start tag
		regexp.MustCompile(`%>`),                                                                  // ASP/JSP end tag
		regexp.MustCompile(`(?i)\b(function|const|let|var|console\.log|eval|exec)\b`),             // JS/TS keywords
		regexp.MustCompile(`=>\s*\{`),                                                             // Arrow function
		regexp.MustCompile(`(?i)\bdocument\.(getElementById|querySelector|cookie|write)\b`),       // DOM access
		regexp.MustCompile(`(?i)\bwindow\.(location|alert|eval)\b`),                               // Window access
		regexp.MustCompile(`(?i)\bimport\s+.*from\b`),                                             // JS/Python import
		regexp.MustCompile(`(?i)\bexport\s+(default|const|function|class)\b`),                     // JS/TS export
		regexp.MustCompile(`(?i)\bdef\s+[a-zA-Z_]\w*\s*\(`),                                       // Python def
		regexp.MustCompile(`(?i)\bclass\s+[a-zA-Z_]\w*[\s*:{]`),                                   // Class definition
		regexp.MustCompile(`(?i)#include\s*<[^>]+>`),                                              // C/C++ include
		regexp.MustCompile(`(?i)\busing\s+System\b`),                                              // C# using
		regexp.MustCompile(`(?i)\bpublic\s+static\s+void\s+main\b`),                               // Java/C# main
		regexp.MustCompile(`(?i)\bSystem\.out\.print`),                                            // Java print
		regexp.MustCompile(`(?i)\bstd::(cout|cin|string)\b`),                                      // C++ std
		regexp.MustCompile(`(?i)\b(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\s+(FROM|INTO|TABLE|DATABASE|SET)\b`), // SQL
		regexp.MustCompile(`(?i)\{\s*(color|background|margin|padding|display)\s*:`),              // CSS
		regexp.MustCompile(`(?i)\b(sudo|chmod|chown|rm\s+-rf|echo|bash|sh)\b`),                    // Shell commands
	}
)

func hasConsecutiveRepeatRunes(s string, minRun int) bool {
	var prev rune
	run := 0
	for _, r := range s {
		lr := unicode.ToLower(r)
		if lr == prev {
			run++
			if run >= minRun {
				return true
			}
		} else {
			prev = lr
			run = 1
		}
	}
	return false
}

// ValidateTextFast runs the exact 7-step content validation (Layer 2 Backend enforcement).
// If minLen <= 0, defaults to 10 characters. Pass allowEmpty=true for optional fields.
func ValidateTextFast(text string, minLen int, allowEmpty bool) ContentValidationResult {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" {
		if allowEmpty {
			return ContentValidationResult{Valid: true}
		}
		return ContentValidationResult{Valid: false, Error: "กรุณาระบุรายละเอียดอย่างน้อย 10 ตัวอักษร"}
	}

	if minLen <= 0 {
		minLen = 10
	}
	runes := []rune(trimmed)
	if len(runes) < minLen {
		if minLen == 10 {
			return ContentValidationResult{Valid: false, Error: "กรุณาระบุเหตุผลอย่างน้อย 10 ตัวอักษร"}
		}
		return ContentValidationResult{Valid: false, Error: fmt.Sprintf("กรุณาระบุข้อความอย่างน้อย %d ตัวอักษร", minLen)}
	}

	// 1. Block pure numbers or numeric-dominated input (>50% digits)
	if rePureDigits.MatchString(trimmed) {
		return ContentValidationResult{Valid: false, Error: "ข้อความต้องไม่เป็นตัวเลขอย่างเดียว"}
	}
	digitCount := 0
	for _, r := range runes {
		if r >= '0' && r <= '9' {
			digitCount++
		}
	}
	if float64(digitCount)/float64(len(runes)) > 0.5 {
		return ContentValidationResult{Valid: false, Error: "ข้อความมีตัวเลขมากเกินไป กรุณาระบุเป็นข้อความบรรยาย"}
	}

	// 2. Block repeated symbols/punctuation
	if reSymbolOnly.MatchString(trimmed) {
		return ContentValidationResult{Valid: false, Error: "ข้อความต้องไม่เป็นสัญลักษณ์หรือเครื่องหมายซ้ำๆ"}
	}
	if reSymbolRun.MatchString(trimmed) {
		return ContentValidationResult{Valid: false, Error: "ห้ามใส่สัญลักษณ์หรือเครื่องหมายซ้ำติดกันเกินไป"}
	}

	// 3. Block consecutive repeated character spam (5+ identical chars in a row, e.g. "aaaaa", "กกกกก")
	if hasConsecutiveRepeatRunes(trimmed, 5) {
		return ContentValidationResult{Valid: false, Error: "ห้ามพิมพ์ตัวอักษรซ้ำติดต่อกัน"}
	}

	// 4. Block Code & Script syntax across HTML, PHP, ASP/JSP, JS/TS, Python, C/C++, C#, Java, SQL, CSS, Shell
	for _, pattern := range reCodePatterns {
		if pattern.MatchString(trimmed) {
			return ContentValidationResult{Valid: false, Error: "ระบบตรวจพบโค้ดหรือสคริปต์ ห้ามใส่ซอร์สโค้ดในช่องข้อความ"}
		}
	}

	// 5. Block English keyboard mashing / gibberish (>= 8 Latin letters with <12% vowels)
	engCount := 0
	engVowels := 0
	for _, r := range runes {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') {
			engCount++
			switch unicode.ToLower(r) {
			case 'a', 'e', 'i', 'o', 'u', 'y':
				engVowels++
			}
		}
	}
	if engCount >= 8 {
		if engVowels == 0 || float64(engVowels)/float64(engCount) < 0.12 {
			return ContentValidationResult{Valid: false, Error: "ข้อความภาษาอังกฤษไม่มีความหมาย หรือเป็นการกดคีย์บอร์ดสุ่ม"}
		}
	}

	// 6. Block Thai keyboard mashing / gibberish (>= 10 Thai consonants ก-ฮ with 0 vowels/tone marks)
	thaiConsonants := 0
	for _, r := range runes {
		if r >= 'ก' && r <= 'ฮ' {
			thaiConsonants++
		}
	}
	if thaiConsonants >= 10 && !reThaiVowelOrTone.MatchString(trimmed) {
		return ContentValidationResult{Valid: false, Error: "ข้อความภาษาไทยไม่มีความหมาย หรือเป็นการสุ่มตัวอักษร"}
	}

	// 7. Check profanity from word list and obfuscated regex patterns
	lower := strings.ToLower(trimmed)
	for _, bad := range profanityList {
		if strings.Contains(lower, bad) {
			return ContentValidationResult{Valid: false, Error: "ห้ามใช้คำไม่สุภาพ คำหยาบ หรือคำลามก"}
		}
	}
	for _, rx := range profanityRegexes {
		if rx.MatchString(trimmed) {
			return ContentValidationResult{Valid: false, Error: "ห้ามใช้คำไม่สุภาพ คำหยาบ หรือคำลามก (รวมถึงการเว้นวรรคหรือใส่อักขระแทรก)"}
		}
	}

	return ContentValidationResult{Valid: true}
}

// ValidateShortField checks short fields (like titles or optional captions) against code injection, symbol spam,
// consecutive character spam, keyboard mashing, and profanity without forcing a 10-char minimum.
func ValidateShortField(text string, minLen int, allowEmpty bool) ContentValidationResult {
	return ValidateTextFast(text, minLen, allowEmpty)
}
