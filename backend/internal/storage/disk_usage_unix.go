//go:build !windows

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
	"syscall"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

// StatDiskUsage reports free/total/used bytes for a mounted Unix/Linux directory inside Docker.
func StatDiskUsage(path string) domain.DiskUsage {
	du := domain.DiskUsage{Path: path}
	var st syscall.Statfs_t
	if err := syscall.Statfs(path, &st); err != nil {
		return du
	}
	bsize := uint64(st.Bsize)
	du.TotalBytes = st.Blocks * bsize
	du.FreeBytes = st.Bavail * bsize
	if du.TotalBytes >= du.FreeBytes {
		du.UsedBytes = du.TotalBytes - du.FreeBytes
	}
	return du
}
