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

import { useEffect, useState } from "react";
import { Megaphone, Pin, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { useToast } from "@/components/ui/toast-provider";
import type { Announcement, AnnouncementLevel } from "@/types/api";

export default function AdminAnnouncementsPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [level, setLevel] = useState<AnnouncementLevel>("info");
  const [isPinned, setIsPinned] = useState(true);
  const [expiresAt, setExpiresAt] = useState("");

  const load = () => {
    apiFetch<Announcement[]>("/api/v1/admin/announcements")
      .then((res) => setItems(res.data ?? []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch("/api/v1/admin/announcements", {
      method: "POST",
      body: JSON.stringify({
        title: title.trim(),
        content: content.trim(),
        level,
        is_pinned: isPinned,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    });
    setTitle("");
    setContent("");
    setExpiresAt("");
    pushToast({ title: "เผยแพร่ประกาศเรียบร้อยแล้ว", tone: "success" });
    load();
  };

  const dotColor =
    level === "urgent" ? "#e11d74" : level === "warning" ? "#f59e0b" : "#38bdf8";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[var(--text-primary)]">จัดการประกาศข่าวสาร</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          สร้างแถบประกาศปักหมุดด้านบน ตั้งเวลาหมดอายุอัตโนมัติ และดูตัวอย่างทั้งโหมดมืดและโหมดสว่าง
        </p>
      </div>

      <form
        onSubmit={create}
        className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="หัวข้อประกาศ เช่น กำลังทยอยอัปโหลดรูปช่วงบ่าย"
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)] md:col-span-2"
          />
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as AnnouncementLevel)}
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          >
            <option value="info">ทั่วไป (Info)</option>
            <option value="warning">แจ้งเตือน (Warning)</option>
            <option value="urgent">ด่วน (Urgent)</option>
          </select>
        </div>

        <textarea
          required
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="รายละเอียดประกาศ..."
          className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-primary)]"
        />

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="accent-[var(--accent-purple)]"
            />
            <span>ปักหมุดเป็น Top Banner</span>
          </label>
          <label className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
            <span>หมดอายุอัตโนมัติ:</span>
            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="tabular-nums h-9 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
            />
          </label>
        </div>

        {/* Live Dark & Light Preview */}
        <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-2">
          <div className="rounded-2xl bg-[#0a0a0c] p-3">
            <p className="mb-1.5 text-[10px] text-[#a1a1aa]">ตัวอย่างโหมดมืด (Dark Mode)</p>
            <div className="flex items-center gap-2 rounded-full border border-white/12 bg-[#141418]/80 px-3.5 py-2 text-xs text-[#f5f5f7]">
              <span style={{ backgroundColor: dotColor }} className="h-2 w-2 rounded-full" />
              <Megaphone className="h-3.5 w-3.5 text-[#a1a1aa]" />
              <span className="truncate font-medium">{title || "หัวข้อประกาศตัวอย่าง"}</span>
            </div>
          </div>
          <div className="rounded-2xl bg-[#f5f5f7] p-3">
            <p className="mb-1.5 text-[10px] text-[#515154]">ตัวอย่างโหมดสว่าง (Light Mode)</p>
            <div className="flex items-center gap-2 rounded-full border border-black/10 bg-white/85 px-3.5 py-2 text-xs text-[#1d1d1f]">
              <span style={{ backgroundColor: dotColor }} className="h-2 w-2 rounded-full" />
              <Megaphone className="h-3.5 w-3.5 text-[#515154]" />
              <span className="truncate font-medium">{title || "หัวข้อประกาศตัวอย่าง"}</span>
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white"
        >
          เผยแพร่ประกาศ
        </button>
      </form>

      <div className="space-y-2">
        {items.map((a) => (
          <div
            key={a.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                {a.is_pinned && <Pin className="h-3.5 w-3.5 text-[var(--accent-purple)]" />}
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">{a.title}</h3>
                <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                  {a.level}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{a.content}</p>
              <p className="tabular-nums mt-1.5 text-[11px] text-[var(--text-muted)]">
                เริ่ม {formatThaiDateTime(a.starts_at)}
                {a.expires_at ? ` • หมดอายุ ${formatThaiDateTime(a.expires_at)}` : " • ไม่มีวันหมดอายุ"}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiFetch(`/api/v1/admin/announcements/${a.id}`, { method: "DELETE" });
                load();
              }}
              aria-label="ลบประกาศ"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
