"use client";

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

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Loader2, X } from "lucide-react";
import {
  reportDownloadErrorToAdmin,
  smartDownloadBulkZIP,
} from "@/lib/smart-download";
import { useToast } from "@/components/ui/toast-provider";

interface MultiSelectDockProps {
  visible: boolean;
  selectedIds: string[];
  maxPhotos: number;
  onClear: () => void;
  onDownloaded?: (ids: string[]) => void;
}

function randomZipSuffix(): string {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let out = "";
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function parseFilenameFromHeader(disposition: string | null): string | null {
  if (!disposition) return null;
  const match = /filename="?([^";\n]+)"?/i.exec(disposition);
  return match?.[1]?.trim() || null;
}

export function MultiSelectDock({
  visible,
  selectedIds,
  maxPhotos,
  onClear,
  onDownloaded,
}: MultiSelectDockProps) {
  const [downloading, setDownloading] = useState(false);
  const { pushToast } = useToast();

  const handleBulkZIP = async () => {
    if (selectedIds.length === 0 || downloading) return;
    setDownloading(true);
    try {
      const fallbackFilename = `SCGALLERY-GALLERY-${selectedIds.length}photos-${randomZipSuffix()}.zip`;
      const result = await smartDownloadBulkZIP({
        photoIds: selectedIds,
        fallbackFilename,
      });

      if (result.ok) {
        onDownloaded?.(selectedIds);
        pushToast({
          title: `ดาวน์โหลด ${selectedIds.length} รูปเรียบร้อย`,
          description: `บันทึกไฟล์ ${result.filename ?? fallbackFilename} ลงอุปกรณ์แล้ว`,
          tone: "success",
        });
        return;
      }

      pushToast({
        title: result.userTitle ?? "ดาวน์โหลด ZIP ไม่สำเร็จ",
        description: result.userDescription,
        tone: result.reportableToAdmin ? "error" : "warning",
        retryLabel: "ลองโหลดใหม่",
        onRetry: () => void handleBulkZIP(),
        actionLabel: result.reportableToAdmin ? "แจ้งแอดมินทันที" : undefined,
        onAction:
          result.reportableToAdmin && result.code
            ? () => {
                void reportDownloadErrorToAdmin({
                  error_code: result.code!,
                  http_status: result.httpStatus,
                  download_kind: "zip",
                  detail: result.technicalDetail,
                }).then((ok) => {
                  pushToast({
                    title: ok
                      ? "ส่งรายงานปัญหาการโหลด ZIP ให้แอดมินแล้ว"
                      : "ไม่สามารถส่งรายงานได้ในขณะนี้",
                    tone: ok ? "success" : "error",
                  });
                });
              }
            : undefined,
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="multi-select-dock"
          initial={{ opacity: 0, y: 28, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.94 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-3 pb-[env(safe-area-inset-bottom)] md:bottom-6 md:pb-0"
        >
          <div className="liquid-glass-strong pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-full px-4 py-2 md:w-auto md:min-w-[380px]">
            <div className="tabular-nums text-xs font-medium text-[var(--text-primary)] md:text-sm">
              เลือกแล้ว{" "}
              <motion.span
                key={selectedIds.length}
                initial={{ scale: 1.28 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 24 }}
                className="inline-block font-semibold text-[var(--accent-purple)]"
              >
                {selectedIds.length}
              </motion.span>
              {" / "}
              {maxPhotos} รูป
            </div>

            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={selectedIds.length === 0 || downloading}
                onClick={() => void handleBulkZIP()}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-purple-hover)] disabled:opacity-45"
              >
                {downloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>{downloading ? "กำลังเตรียม .ZIP..." : "ดาวน์โหลด .ZIP"}</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={onClear}
                aria-label="ยกเลิกโหมดเลือกรูป"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
