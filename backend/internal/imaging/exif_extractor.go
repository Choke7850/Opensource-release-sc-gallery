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

package imaging

import (
	"os"
	"strings"
	"time"

	"github.com/rwcarlsen/goexif/exif"
)

// SafeEXIF holds strictly PDPA-safe camera metadata.
// GPS coordinates and camera serial numbers are intentionally NEVER extracted or stored.
type SafeEXIF struct {
	TakenAt     time.Time
	CameraModel string
	LensModel   string
}

func ExtractSafeEXIF(absPath string, fallbackTime time.Time, loc *time.Location) (res SafeEXIF) {
	res = SafeEXIF{TakenAt: fallbackTime}
	// Recover from any panic inside goexif when parsing malformed TIFF/EXIF headers
	defer func() {
		if r := recover(); r != nil {
			res = SafeEXIF{TakenAt: fallbackTime}
		}
	}()

	f, err := os.Open(absPath)
	if err != nil {
		return res
	}
	defer f.Close()

	x, err := exif.Decode(f)
	if err != nil {
		return res
	}

	if dtTag, err := x.Get(exif.DateTimeOriginal); err == nil {
		if raw, err := dtTag.StringVal(); err == nil {
			if parsed, err := time.ParseInLocation("2006:01:02 15:04:05", strings.TrimSpace(raw), loc); err == nil {
				res.TakenAt = parsed
			}
		}
	} else if dt, err := x.DateTime(); err == nil {
		res.TakenAt = dt
	}

	var makeStr, modelStr string
	if tag, err := x.Get(exif.Make); err == nil {
		if v, err := tag.StringVal(); err == nil {
			makeStr = cleanEXIFString(v)
		}
	}
	if tag, err := x.Get(exif.Model); err == nil {
		if v, err := tag.StringVal(); err == nil {
			modelStr = cleanEXIFString(v)
		}
	}
	if modelStr != "" {
		if makeStr != "" && !strings.HasPrefix(strings.ToLower(modelStr), strings.ToLower(makeStr)) {
			res.CameraModel = makeStr + " " + modelStr
		} else {
			res.CameraModel = modelStr
		}
	} else if makeStr != "" {
		res.CameraModel = makeStr
	}

	if tag, err := x.Get(exif.LensModel); err == nil {
		if v, err := tag.StringVal(); err == nil {
			res.LensModel = cleanEXIFString(v)
		}
	}

	res.CameraModel = truncateEXIF(res.CameraModel, 120)
	res.LensModel = truncateEXIF(res.LensModel, 120)
	return res
}

func cleanEXIFString(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range s {
		if r == 0 || r < 0x20 || r == 0x7f {
			continue
		}
		b.WriteRune(r)
	}
	return strings.TrimSpace(b.String())
}

func truncateEXIF(s string, maxRunes int) string {
	runes := []rune(s)
	if len(runes) <= maxRunes {
		return s
	}
	return strings.TrimSpace(string(runes[:maxRunes]))
}
