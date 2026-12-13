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

import { useEffect, useMemo, useRef, useState } from "react";
import { UploadCloud, FolderPlus, Camera, ExternalLink, Search, FileArchive } from "lucide-react";
import Link from "next/link";
import { apiFetch } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useUploadManager } from "@/hooks/use-upload-manager";
import { useToast } from "@/components/ui/toast-provider";
import { ZipResumableUploader } from "@/components/admin/zip-resumable-uploader";
import { isAdminRole, type AlbumSummary, type EventSummary, type PhotographerBrief } from "@/types/api";

const STANDARD_MAX_BATCH = 20;

export default function AdminUploadPage() {
  const { user } = useAuth();
  const { items, enqueueFiles } = useUploadManager();
  const { pushToast } = useToast();

  const isSuperAdmin = user?.role === "super_admin";
  const canManageUsers = isAdminRole(user?.role);
  const activeQueueCount = useMemo(
    () => items.filter((it) => it.status === "queued" || it.status === "uploading").length,
    [items]
  );

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [photographers, setPhotographers] = useState<PhotographerBrief[]>([]);
  const [photogFilter, setPhotogFilter] = useState("");

  const [eventId, setEventId] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [photographerId, setPhotographerId] = useState("");
  const [uploadTab, setUploadTab] = useState<"photos" | "zip">("photos");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) setPhotographerId(user.id);
    apiFetch<EventSummary[]>("/api/v1/admin/events")
      .then((res) => {
        const list = res.data ?? [];
        setEvents(list);
        if (list[0]) setEventId(list[0].id);
      })
      .catch(() => {});

    apiFetch<PhotographerBrief[]>("/api/v1/admin/photographers")
      .then((res) => {
        const list = res.data ?? [];
        setPhotographers(list);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!eventId) {
      setAlbums([]);
      setAlbumId("");
      return;
    }
    apiFetch<AlbumSummary[]>(`/api/v1/admin/events/${eventId}/albums`)
      .then((res) => {
        const list = res.data ?? [];
        setAlbums(list);
        setAlbumId(list[0]?.id ?? "");
      })
      .catch(() => {});
  }, [eventId]);

  const filteredPhotographers = useMemo(() => {
    const q = photogFilter.trim().toLowerCase();
    if (!q) return photographers;
    return photographers.filter(
      (p) =>
        p.display_name.toLowerCase().includes(q) ||
        (p.nickname ?? "").toLowerCase().includes(q) ||
        (p.department ?? "").toLowerCase().includes(q) ||
        (p.instagram_handle ?? "").toLowerCase().includes(q)
    );
  }, [photographers, photogFilter]);

  const selectedPhotographer = photographers.find((p) => p.id === photographerId);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (!eventId || !albumId) {
      pushToast({
        title: "กรุณาเลือกอีเวนต์และอัลบั้มก่อนอัปโหลด",
        tone: "error",
      });
      return;
    }
    const arr = Array.from(fileList);
    if (!isSuperAdmin) {
      if (arr.length > STANDARD_MAX_BATCH) {
        pushToast({
          title: `อัปโหลดได้ไม่เกินครั้งละ ${STANDARD_MAX_BATCH} รูป`,
          description: `คุณเลือกมา ${arr.length} รูป กรุณาเลือกไม่เกิน ${STANDARD_MAX_BATCH} รูปต่อครั้ง`,
          tone: "error",
        });
        return;
      }
      if (activeQueueCount + arr.length > STANDARD_MAX_BATCH) {
        const remaining = Math.max(0, STANDARD_MAX_BATCH - activeQueueCount);
        pushToast({
          title: `เกินเพดานคิวอัปโหลด ${STANDARD_MAX_BATCH} รูปต่อครั้ง`,
          description:
            remaining > 0
              ? `กำลังอัปโหลดค้างอยู่ ${activeQueueCount} รูป เพิ่มได้อีกไม่เกิน ${remaining} รูปในตอนนี้`
              : `กำลังอัปโหลดอยู่ครบ ${STANDARD_MAX_BATCH} รูปแล้ว กรุณารอให้ชุดปัจจุบันอัปโหลดเสร็จก่อน`,
          tone: "error",
        });
        return;
      }
    }
    enqueueFiles(arr, { eventId, albumId, photographerId });
    pushToast({
      title: `เพิ่ม ${arr.length} ไฟล์เข้าคิวอัปโหลดแล้ว`,
      description: selectedPhotographer
        ? `เครดิตช่างภาพ: ${selectedPhotographer.display_name}${selectedPhotographer.instagram_handle ? ` (${selectedPhotographer.instagram_handle})` : ""}`
        : "รองรับการอัปโหลดพร้อมกันหลายคน สามารถสลับไปหน้าอื่นได้",
      tone: "success",
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            อัปโหลดรูปภาพชุดกิจกรรม (Batch Uploader)
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {isSuperAdmin
              ? "รองรับ JPEG, PNG, HEIC ความละเอียดเต็ม • สิทธิ์แอดมินระดับสูงอัปโหลดได้ไม่จำกัดจำนวนต่อครั้ง (ไม่เกิน 95 MB/ไฟล์)"
              : `รองรับ JPEG, PNG, HEIC ความละเอียดเต็ม • จำกัดการอัปโหลดไม่เกินครั้งละ ${STANDARD_MAX_BATCH} รูป (ไม่เกิน 95 MB/ไฟล์)`}
          </p>
        </div>
        <Link
          href="/admin/events"
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-primary)] ring-1 ring-[var(--hairline)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <FolderPlus className="h-4 w-4" />
          สร้างอีเวนต์/อัลบั้มใหม่
        </Link>
      </div>

      <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            1. อีเวนต์หลัก
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              {events.length === 0 && <option value="">ยังไม่มีอีเวนต์</option>}
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-medium text-[var(--text-secondary)]">
            2. อัลบั้ม / หมวดหมู่
            <select
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              {albums.length === 0 && <option value="">ยังไม่มีอัลบั้มในอีเวนต์นี้</option>}
              {albums.map((al) => (
                <option key={al.id} value={al.id}>
                  {al.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 3. Photographer Credit Picker with Search + IG Preview */}
        <div className="space-y-2.5 border-t border-[var(--hairline)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              3. เลือกเจ้าของรูป / เครดิตช่างภาพในระบบ
            </span>
            {canManageUsers && (
              <Link
                href="/admin/users"
                className="text-[11px] font-medium text-[var(--accent-purple-text)] hover:underline"
              >
                เพิ่มช่างภาพหรือแก้ไข IG ในหน้าจัดการสิทธิ์
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={photogFilter}
                onChange={(e) => setPhotogFilter(e.target.value)}
                placeholder="ค้นหาชื่อ, ชื่อเล่น, ฝ่าย หรือ @IG..."
                className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-purple)] focus:outline-none"
              />
            </div>

            <select
              value={photographerId}
              onChange={(e) => setPhotographerId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
            >
              {filteredPhotographers.length === 0 && (
                <option value={user?.id ?? ""}>{user?.display_name ?? "บัญชีของคุณ"}</option>
              )}
              {filteredPhotographers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                  {p.department ? ` • ${p.department}` : ""}
                  {p.instagram_handle ? ` (${p.instagram_handle})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Live Photographer Credit Preview */}
          {selectedPhotographer && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)]/80 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                  <Camera className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    {selectedPhotographer.display_name}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {selectedPhotographer.department || "ทีมช่างภาพสภานักเรียน"}
                  </p>
                </div>
              </div>

              {selectedPhotographer.instagram_handle ? (
                <a
                  href={`https://www.instagram.com/${selectedPhotographer.instagram_handle.replace(/^@/, "")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-rose-soft)] px-3 py-1 text-[11px] font-medium text-[var(--accent-rose)]"
                >
                  <span>IG {selectedPhotographer.instagram_handle}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  ยังไม่ได้ผูก IG ช่างภาพ
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Super Admin Upload Mode Switcher (Photos vs Resumable Chunked ZIP) */}
      {isSuperAdmin && (
        <div className="inline-flex rounded-full border border-[var(--hairline)] bg-[var(--surface)] p-1 text-xs">
          <button
            type="button"
            onClick={() => setUploadTab("photos")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-medium transition-colors ${
              uploadTab === "photos"
                ? "bg-[var(--accent-purple)] text-white"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>อัปโหลดไฟล์ภาพ</span>
          </button>
          <button
            type="button"
            onClick={() => setUploadTab("zip")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-medium transition-colors ${
              uploadTab === "zip"
                ? "bg-[var(--accent-purple)] text-white"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>อัปโหลดไฟล์ .ZIP (ไม่จำกัดขนาด)</span>
          </button>
        </div>
      )}

      {/* Drag & Drop + Mobile Photo Library Zone OR Super Admin Resumable ZIP Uploader */}
      {isSuperAdmin && uploadTab === "zip" ? (
        <ZipResumableUploader
          eventId={eventId}
          albumId={albumId}
          photographerId={photographerId}
        />
      ) : (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-12 text-center transition-colors ${
          dragging
            ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
            : "border-[var(--hairline)] bg-[var(--surface)] hover:border-[var(--accent-purple)]/60"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/heic,image/heif,.jpg,.jpeg,.png,.heic"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
          <UploadCloud className="h-7 w-7" />
        </div>
        <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
          ลากไฟล์รูปมาวางที่นี่ หรือคลิกเพื่อเลือกหลายรูปพร้อมกัน
        </h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          {isSuperAdmin
            ? "สิทธิ์แอดมินระดับสูง: อัปโหลดได้ไม่จำกัดจำนวนต่อครั้ง (ไม่เกิน 95 MB ต่อไฟล์) ระบบจะตรวจสอบ Magic Bytes, ตัดภาพซ้ำ SHA-256 และล้าง GPS อัตโนมัติ"
            : `อัปโหลดได้ไม่เกินครั้งละ ${STANDARD_MAX_BATCH} รูป (ไม่เกิน 95 MB ต่อไฟล์) ระบบจะตรวจสอบ Magic Bytes, ตัดภาพซ้ำ SHA-256 และล้าง GPS อัตโนมัติ`}
        </p>
        {!isSuperAdmin && (
          <span className="tabular-nums mt-3 inline-flex items-center rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-purple-text)]">
            {activeQueueCount > 0
              ? `กำลังส่งในคิว ${activeQueueCount}/${STANDARD_MAX_BATCH} รูป (เพิ่มได้อีก ${Math.max(0, STANDARD_MAX_BATCH - activeQueueCount)} รูป)`
              : `จำกัดสูงสุด ${STANDARD_MAX_BATCH} รูปต่อครั้ง`}
          </span>
        )}
      </div>
      )}
    </div>
  );
}
