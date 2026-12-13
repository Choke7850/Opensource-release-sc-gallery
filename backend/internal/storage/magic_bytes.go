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

package storage

import (
	"bytes"
	"fmt"
	"io"
)

type DetectedImage struct {
	MIME string
	Ext  string
}

var (
	jpegMagic = []byte{0xFF, 0xD8, 0xFF}
	pngMagic  = []byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}
	ftypBox   = []byte("ftyp")
	heifBrands = [][]byte{
		[]byte("heic"), []byte("heix"), []byte("hevc"), []byte("hevx"),
		[]byte("mif1"), []byte("msf1"), []byte("heim"), []byte("heis"),
	}
)

// DetectImageMagic validates real file headers (never trusting file extensions or Content-Type).
func DetectImageMagic(header []byte) (*DetectedImage, error) {
	if len(header) < 12 {
		return nil, fmt.Errorf("file header too short to be a valid image")
	}
	if bytes.HasPrefix(header, jpegMagic) {
		return &DetectedImage{MIME: "image/jpeg", Ext: "jpg"}, nil
	}
	if bytes.HasPrefix(header, pngMagic) {
		return &DetectedImage{MIME: "image/png", Ext: "png"}, nil
	}
	// ISO Base Media File Format (HEIC/HEIF): bytes 4..7 == "ftyp", bytes 8..11 == brand
	if bytes.Equal(header[4:8], ftypBox) {
		brand := header[8:12]
		for _, allowed := range heifBrands {
			if bytes.Equal(brand, allowed) {
				return &DetectedImage{MIME: "image/heic", Ext: "heic"}, nil
			}
		}
	}
	return nil, fmt.Errorf("unsupported or invalid image file signature (allowed: JPEG, PNG, HEIC)")
}

// DetectReader reads the first 32 bytes from r and validates magic bytes.
func DetectReader(r io.Reader) (*DetectedImage, []byte, error) {
	head := make([]byte, 32)
	n, err := io.ReadFull(r, head)
	if err != nil && err != io.EOF && err != io.ErrUnexpectedEOF {
		return nil, nil, fmt.Errorf("read file header: %w", err)
	}
	head = head[:n]
	det, err := DetectImageMagic(head)
	if err != nil {
		return nil, nil, err
	}
	return det, head, nil
}
