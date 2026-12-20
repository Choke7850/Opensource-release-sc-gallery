//go:build windows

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
	"unsafe"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

var (
	kernel32DLL         = syscall.NewLazyDLL("kernel32.dll")
	procGetDiskFreeExW  = kernel32DLL.NewProc("GetDiskFreeSpaceExW")
)

// StatDiskUsage reports free/total/used bytes on Windows hosts using GetDiskFreeSpaceExW.
func StatDiskUsage(path string) domain.DiskUsage {
	du := domain.DiskUsage{Path: path}
	p, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return du
	}
	var freeBytesAvail, totalBytes, totalFreeBytes uint64
	ret, _, _ := procGetDiskFreeExW.Call(
		uintptr(unsafe.Pointer(p)),
		uintptr(unsafe.Pointer(&freeBytesAvail)),
		uintptr(unsafe.Pointer(&totalBytes)),
		uintptr(unsafe.Pointer(&totalFreeBytes)),
	)
	if ret == 0 {
		return du
	}
	du.TotalBytes = totalBytes
	du.FreeBytes = freeBytesAvail
	if du.TotalBytes >= du.FreeBytes {
		du.UsedBytes = du.TotalBytes - du.FreeBytes
	}
	return du
}
