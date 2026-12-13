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

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  FileArchive,
  Play,
  Pause,
  RotateCw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  Loader2,
  Layers,
  ExternalLink,
} from "lucide-react";
import { apiFetch, readCSRFCookie } from "@/lib/api-client";
import { formatBytes, cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast-provider";
import type { ZIPUploadSession } from "@/types/api";

const CHUNK_SIZE_BYTES = 32 * 1024 * 1024; // 32 MiB per chunk (under Cloudflare 100 MB cap)

interface ZipResumableUploaderProps {
  eventId: string;
  albumId: string;
  photographerId: string;
}

type RunnerPhase =
  | "idle"
  | "initializing"
  | "uploading"
  | "paused"
  | "reconnecting"
  | "processing"
  | "completed"
  | "error";

async function computeFileFingerprint(
  file: File,
  eventId: string,
  albumId: string
): Promise<string> {
  const raw = `${file.name}|${file.size}|${file.lastModified}|${eventId}|${albumId}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const enc = new TextEncoder().encode(raw);
    const digest = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic hex fingerprint
  let h1 = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h1 ^= raw.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `fp_${(h1 >>> 0).toString(16)}_${file.size}_${file.lastModified}`;
}

function formatETA(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return `เหลือประมาณ ${Math.ceil(seconds)} วินาที`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.ceil(seconds % 60);
  if (mins < 60) return `เหลือประมาณ ${mins} นาที ${secs} วิ`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `เหลือประมาณ ${hrs} ชม. ${remMins} นาที`;
}

export function ZipResumableUploader({
  eventId,
  albumId,
  photographerId,
}: ZipResumableUploaderProps) {
  const { pushToast } = useToast();

  const [sessions, setSessions] = useState<ZIPUploadSession[]>([]);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<RunnerPhase>("idle");
  const [activeSession, setActiveSession] = useState<ZIPUploadSession | null>(null);
  const [activeFile, setActiveFile] = useState<File | null>(null);
  const [resumedNotice, setResumedNotice] = useState(false);

  // Smooth byte-level progress state
  const [currentChunkIdx, setCurrentChunkIdx] = useState<number>(0);
  const [currentChunkLoaded, setCurrentChunkLoaded] = useState<number>(0);
  const [speedBps, setSpeedBps] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resumeTargetRef = useRef<ZIPUploadSession | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);
  const retryTimerRef = useRef<number | null>(null);
  const runLoopRef = useRef<((file: File, sess: ZIPUploadSession) => Promise<void>) | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await apiFetch<ZIPUploadSession[]>("/api/v1/uploads/zip/sessions");
      const list = Array.isArray(res.data) ? res.data : [];
      setSessions(list);
      // If any session is currently assembling/extracting on the server and no local upload is active, track it automatically
      const busy = list.find(
        (s) => s.status === "assembling" || s.status === "extracting"
      );
      if (busy && !activeFile) {
        setActiveSession(busy);
        setPhase("processing");
      }
    } catch {
      // ignore
    }
  }, [activeFile]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  // Cleanup active XHR / retry timers on unmount
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      xhrRef.current?.abort();
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  // Poll server extraction progress when phase === "processing"
  useEffect(() => {
    if (phase !== "processing" || !activeSession?.id) return;
    const id = activeSession.id;
    const poll = async () => {
      try {
        const res = await apiFetch<ZIPUploadSession>(`/api/v1/uploads/zip/${id}`);
        if (!res.data) return;
        setActiveSession(res.data);
        if (res.data.status === "completed") {
          setPhase("completed");
          setStatusMessage(
            res.data.error_message ||
              `แตกไฟล์และส่ง ${res.data.enqueued_count.toLocaleString("th-TH")} รูปเข้าคิว Worker เรียบร้อยแล้ว`
          );
          pushToast({
            title: "นำเข้าไฟล์ .ZIP สำเร็จแล้ว",
            description: `ส่ง ${res.data.enqueued_count.toLocaleString("th-TH")} รูปเข้าคิวแปลง WebP (ข้าม ${res.data.skipped_count} ไฟล์)`,
            tone: "success",
          });
          void loadSessions();
        } else if (res.data.status === "failed") {
          setPhase("error");
          setStatusMessage(res.data.error_message || "แตกไฟล์ .ZIP ไม่สำเร็จ");
          void loadSessions();
        }
      } catch {
        // transient poll error — keep polling
      }
    };
    const timer = window.setInterval(poll, 2000);
    return () => window.clearInterval(timer);
  }, [phase, activeSession?.id, loadSessions, pushToast]);

  const uploadChunkXHR = useCallback(
    (
      sessionId: string,
      chunkIndex: number,
      blob: Blob,
      onProgress: (loaded: number, instSpeed: number) => void
    ): Promise<ZIPUploadSession> => {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        let lastTime = performance.now();
        let lastLoaded = 0;

        xhr.open("PUT", `/api/v1/uploads/zip/${sessionId}/chunks/${chunkIndex}`);
        xhr.withCredentials = true;
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        const csrf = readCSRFCookie();
        if (csrf) xhr.setRequestHeader("X-CSRF-Token", csrf);

        xhr.upload.onprogress = (ev) => {
          if (!ev.lengthComputable) return;
          const now = performance.now();
          const dt = (now - lastTime) / 1000;
          let instSpeed = 0;
          if (dt >= 0.25) {
            instSpeed = Math.max(0, (ev.loaded - lastLoaded) / dt);
            lastTime = now;
            lastLoaded = ev.loaded;
          }
          onProgress(ev.loaded, instSpeed);
        };

        xhr.onload = () => {
          xhrRef.current = null;
          let parsed: { data?: ZIPUploadSession; error?: { message?: string; code?: string } } | null = null;
          try {
            parsed = JSON.parse(xhr.responseText);
          } catch {
            parsed = null;
          }
          if (xhr.status >= 200 && xhr.status < 300 && parsed?.data) {
            resolve(parsed.data);
          } else {
            const err = new Error(
              parsed?.error?.message || `อัปโหลดชิ้นส่วนที่ ${chunkIndex + 1} ล้มเหลว (${xhr.status})`
            ) as Error & { status?: number; retriable?: boolean };
            err.status = xhr.status;
            err.retriable = xhr.status === 0 || xhr.status === 408 || xhr.status === 429 || xhr.status >= 500;
            reject(err);
          }
        };

        xhr.onerror = () => {
          xhrRef.current = null;
          const err = new Error("การเชื่อมต่อเครือข่ายขาดหาย") as Error & { retriable?: boolean };
          err.retriable = true;
          reject(err);
        };

        xhr.ontimeout = () => {
          xhrRef.current = null;
          const err = new Error("หมดเวลาส่งชิ้นส่วนไฟล์") as Error & { retriable?: boolean };
          err.retriable = true;
          reject(err);
        };

        xhr.onabort = () => {
          xhrRef.current = null;
          const err = new Error("ABORTED") as Error & { aborted?: boolean };
          err.aborted = true;
          reject(err);
        };

        xhr.timeout = 180000; // 3 minutes per 32 MB chunk
        xhr.send(blob);
      });
    },
    []
  );

  const runChunkUploadLoop = useCallback(
    async (file: File, initialSession: ZIPUploadSession) => {
      pausedRef.current = false;
      cancelledRef.current = false;
      setPhase("uploading");
      setStatusMessage("");

      let sess = initialSession;
      const uploadedSet = new Set<number>(sess.uploaded_chunks ?? []);

      for (let idx = 0; idx < sess.total_chunks; idx++) {
        if (cancelledRef.current) return;
        if (pausedRef.current) {
          setPhase("paused");
          setSpeedBps(0);
          return;
        }
        if (uploadedSet.has(idx)) continue;

        const start = idx * sess.chunk_size;
        const end = Math.min(file.size, start + sess.chunk_size);
        const blob = file.slice(start, end);
        setCurrentChunkIdx(idx);
        setCurrentChunkLoaded(0);

        let chunkDone = false;
        let retryAttempt = 0;

        while (!chunkDone) {
          if (cancelledRef.current) return;
          if (pausedRef.current) {
            setPhase("paused");
            setSpeedBps(0);
            return;
          }

          try {
            setPhase("uploading");
            setStatusMessage("");
            const updated = await uploadChunkXHR(sess.id, idx, blob, (loaded, instSpeed) => {
              setCurrentChunkLoaded(loaded);
              if (instSpeed > 0) setSpeedBps(instSpeed);
            });
            sess = updated;
            uploadedSet.add(idx);
            setActiveSession(updated);
            setCurrentChunkLoaded(0);
            chunkDone = true;
          } catch (rawErr) {
            const err = rawErr as Error & { aborted?: boolean; retriable?: boolean };
            if (err.aborted || pausedRef.current || cancelledRef.current) {
              if (!cancelledRef.current) {
                setPhase("paused");
                setSpeedBps(0);
                setStatusMessage("หยุดอัปโหลดชั่วคราว — กดอัปโหลดต่อเพื่อส่งต่อจากชิ้นเดิมได้ทันที");
              }
              return;
            }

            if (err.retriable) {
              retryAttempt += 1;
              const waitSec = Math.min(20, 3 * retryAttempt);
              setPhase("reconnecting");
              setSpeedBps(0);
              setCurrentChunkLoaded(0);
              setStatusMessage(
                `เน็ตหลุดหรือการเชื่อมต่อสะดุดที่ชิ้นส่วน #${idx + 1}/${sess.total_chunks} — กำลังรอเชื่อมต่อและอัปโหลดต่ออัตโนมัติใน ${waitSec} วินาที...`
              );

              // Wait until either browser fires "online" or backoff timeout expires
              await new Promise<void>((resolve) => {
                let resolved = false;
                const finish = () => {
                  if (resolved) return;
                  resolved = true;
                  window.removeEventListener("online", onOnline);
                  if (retryTimerRef.current !== null) {
                    window.clearTimeout(retryTimerRef.current);
                    retryTimerRef.current = null;
                  }
                  resolve();
                };
                const onOnline = () => finish();
                window.addEventListener("online", onOnline, { once: true });
                retryTimerRef.current = window.setTimeout(finish, waitSec * 1000);
              });
              continue;
            }

            setPhase("error");
            setSpeedBps(0);
            setStatusMessage(err.message || "เกิดข้อผิดพลาดระหว่างอัปโหลดชิ้นส่วน .ZIP");
            return;
          }
        }
      }

      if (cancelledRef.current || pausedRef.current) return;

      // All chunks uploaded! Trigger server-side assembly & extraction
      setSpeedBps(0);
      setCurrentChunkLoaded(0);
      setPhase("processing");
      setStatusMessage("อัปโหลดครบ 100% แล้ว กำลังรวมไฟล์และแตกภาพบนเซิร์ฟเวอร์...");

      try {
        const res = await apiFetch<ZIPUploadSession>(`/api/v1/uploads/zip/${sess.id}/complete`, {
          method: "POST",
        });
        if (res.data) {
          setActiveSession(res.data);
        }
        void loadSessions();
      } catch (err) {
        setPhase("error");
        setStatusMessage(
          err instanceof Error ? err.message : "ไม่สามารถเริ่มขั้นตอนรวมและแตกไฟล์ .ZIP ได้"
        );
      }
    },
    [uploadChunkXHR, loadSessions]
  );

  runLoopRef.current = runChunkUploadLoop;

  const startOrResumeFile = async (file: File, targetSession?: ZIPUploadSession | null) => {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      pushToast({
        title: "กรุณาเลือกไฟล์นามสกุล .zip เท่านั้น",
        tone: "error",
      });
      return;
    }

    const useEventId = targetSession?.event_id || eventId;
    const useAlbumId = targetSession?.album_id || albumId;
    const usePhotogId = targetSession?.photographer_id || photographerId;

    if (!useEventId || !useAlbumId) {
      pushToast({
        title: "กรุณาเลือกอีเวนต์และอัลบั้มก่อนอัปโหลดไฟล์ .ZIP",
        tone: "error",
      });
      return;
    }

    if (targetSession && file.size !== targetSession.total_size) {
      pushToast({
        title: "ขนาดไฟล์ไม่ตรงกับเซสชันที่ค้างไว้",
        description: `ไฟล์เดิมขนาด ${formatBytes(targetSession.total_size)} แต่ไฟล์ที่เลือกขนาด ${formatBytes(file.size)}`,
        tone: "error",
      });
      return;
    }

    setPhase("initializing");
    setActiveFile(file);
    setResumedNotice(false);
    setStatusMessage("กำลังตรวจสอบจุดเชื่อมต่อเดิมและเตรียมพื้นที่...");

    try {
      const fingerprint =
        targetSession?.file_fingerprint ||
        (await computeFileFingerprint(file, useEventId, useAlbumId));

      const res = await apiFetch<{ session: ZIPUploadSession; resumed: boolean }>(
        "/api/v1/uploads/zip/init",
        {
          method: "POST",
          body: JSON.stringify({
            event_id: useEventId,
            album_id: useAlbumId,
            photographer_id: usePhotogId,
            filename: file.name,
            file_fingerprint: fingerprint,
            total_size: file.size,
            chunk_size: targetSession?.chunk_size || CHUNK_SIZE_BYTES,
          }),
        }
      );

      const sess = res.data.session;
      setActiveSession(sess);
      setResumedNotice(res.data.resumed);
      if (res.data.resumed && sess.uploaded_chunks.length > 0) {
        const resumePct = Math.round((sess.uploaded_bytes / Math.max(1, sess.total_size)) * 100);
        pushToast({
          title: `พบไฟล์ค้างอัปโหลด — ส่งต่อจาก ${resumePct}% ทันที`,
          description: `ข้าม ${sess.uploaded_chunks.length}/${sess.total_chunks} ชิ้นที่ส่งครบแล้ว ไม่ต้องเริ่มใหม่จาก 0%`,
          tone: "info",
        });
      }
      void loadSessions();
      void runLoopRef.current?.(file, sess);
    } catch (err) {
      setPhase("error");
      setStatusMessage(
        err instanceof Error ? err.message : "ไม่สามารถเริ่มเซสชันอัปโหลดไฟล์ .ZIP ได้"
      );
    }
  };

  const handlePause = () => {
    pausedRef.current = true;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    xhrRef.current?.abort();
    setPhase("paused");
    setSpeedBps(0);
    setStatusMessage("หยุดชั่วคราว — กดอัปโหลดต่อได้ทันทีโดยไม่เสียข้อมูลที่ส่งไปแล้ว");
  };

  const handleResumeLocal = async () => {
    if (!activeFile || !activeSession) return;
    // Fetch fresh session state from server so uploaded_chunks is 100% synced
    try {
      const fresh = await apiFetch<ZIPUploadSession>(`/api/v1/uploads/zip/${activeSession.id}`);
      const sess = fresh.data ?? activeSession;
      setActiveSession(sess);
      void runChunkUploadLoop(activeFile, sess);
    } catch {
      void runChunkUploadLoop(activeFile, activeSession);
    }
  };

  const handleCancelSession = async (sessionId: string) => {
    if (activeSession?.id === sessionId) {
      cancelledRef.current = true;
      pausedRef.current = true;
      xhrRef.current?.abort();
      setActiveSession(null);
      setActiveFile(null);
      setPhase("idle");
      setSpeedBps(0);
      setCurrentChunkLoaded(0);
      setStatusMessage("");
    }
    try {
      await apiFetch(`/api/v1/uploads/zip/${sessionId}`, { method: "DELETE" });
      pushToast({ title: "ยกเลิกและล้างชิ้นส่วนไฟล์ชั่วคราวแล้ว", tone: "info" });
      void loadSessions();
    } catch {
      // ignore
    }
  };

  // Compute live smooth upload percentage
  const totalBytes = activeSession?.total_size ?? activeFile?.size ?? 0;
  const effectiveUploadedBytes = Math.min(
    totalBytes,
    (activeSession?.uploaded_bytes ?? 0) + (phase === "uploading" ? currentChunkLoaded : 0)
  );
  const uploadPct = totalBytes > 0 ? Math.min(100, (effectiveUploadedBytes / totalBytes) * 100) : 0;
  const remainingBytes = Math.max(0, totalBytes - effectiveUploadedBytes);
  const etaSec = speedBps > 0 ? remainingBytes / speedBps : 0;

  const extractPct =
    activeSession && activeSession.extracted_total > 0
      ? Math.min(
          100,
          Math.round(
            ((activeSession.enqueued_count + activeSession.failed_count) /
              activeSession.extracted_total) *
              100
          )
        )
      : 0;

  const pendingSessions = sessions.filter(
    (s) => s.status === "uploading" && s.id !== activeSession?.id
  );
  const recentFinished = sessions
    .filter((s) => s.status !== "uploading" && s.id !== activeSession?.id)
    .slice(0, 5);

  return (
    <div className="space-y-4">
      {/* Mobile-friendly & Desktop ZIP file picker (sr-only + label htmlFor guarantees iOS/Android native picker) */}
      <input
        id="scphoto-zip-file-input"
        ref={fileInputRef}
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed,multipart/x-zip,application/octet-stream"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          const target = resumeTargetRef.current;
          resumeTargetRef.current = null;
          e.target.value = "";
          if (picked) {
            void startOrResumeFile(picked, target);
          }
        }}
        className="sr-only"
      />

      {/* Dropzone (shown when idle, completed, or error without active session) */}
      {(phase === "idle" || phase === "completed" || (phase === "error" && !activeSession)) && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void startOrResumeFile(dropped, null);
          }}
          onClick={() => {
            resumeTargetRef.current = null;
            fileInputRef.current?.click();
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-6 text-center transition-colors sm:p-10",
            dragging
              ? "border-[var(--accent-purple)] bg-[var(--accent-purple-soft)]"
              : "border-[var(--hairline)] bg-[var(--surface)] hover:border-[var(--accent-purple)]/60"
          )}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]">
            <FileArchive className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
            เลือกไฟล์ .ZIP จากมือถือ หรือลากไฟล์มาวางที่นี่ (ไม่จำกัดขนาด)
          </h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
            รองรับทั้งมือถือ (iOS / Android) และคอมพิวเตอร์ • ระบบจะแบ่งส่งอัตโนมัติชิ้นละ 32 MB หากเน็ตหลุดหรือปิดหน้าต่างสามารถกลับมาอัปโหลดต่อจากจุดเดิมได้ทันที และแตกไฟล์ส่งเข้าคิวแปลง WebP ให้อัตโนมัติ
          </p>
          <label
            htmlFor="scphoto-zip-file-input"
            onClick={(e) => {
              e.stopPropagation();
              resumeTargetRef.current = null;
            }}
            className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white shadow-sm transition-transform active:scale-[0.98] hover:bg-[var(--accent-purple-hover)]"
          >
            <FileArchive className="h-4 w-4" />
            <span>เลือกไฟล์ .ZIP จากเครื่อง / มือถือ</span>
          </label>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <span className="rounded-full bg-[var(--accent-purple-soft)] px-3 py-1 font-semibold text-[var(--accent-purple-text)]">
              แบ่งชิ้นละ 32 MB อัตโนมัติ
            </span>
            <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 font-medium text-[var(--text-secondary)]">
              รองรับ Resumable ต่อจากจุดเดิม
            </span>
            <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 font-medium text-[var(--text-secondary)]">
              แตกไฟล์ JPEG / PNG / HEIC อัตโนมัติ
            </span>
          </div>
        </div>
      )}

      {/* Active Upload / Extraction Card */}
      {activeSession && phase !== "idle" && (
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                  phase === "completed"
                    ? "bg-emerald-500/15 text-emerald-500"
                    : phase === "error"
                      ? "bg-red-500/15 text-red-500"
                      : phase === "reconnecting"
                        ? "bg-amber-500/15 text-amber-500"
                        : "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                )}
              >
                {phase === "completed" ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : phase === "error" ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : phase === "reconnecting" ? (
                  <WifiOff className="h-5 w-5" />
                ) : phase === "processing" || phase === "initializing" ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <FileArchive className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {activeSession.filename}
                  </p>
                  {resumedNotice && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                      อัปโหลดต่อจากจุดเดิม
                    </span>
                  )}
                </div>
                <p className="tabular-nums mt-0.5 text-xs text-[var(--text-secondary)]">
                  ขนาดรวม {formatBytes(activeSession.total_size)} • แบ่ง{" "}
                  {activeSession.total_chunks} ชิ้น (ชิ้นละ {formatBytes(activeSession.chunk_size)})
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {phase === "uploading" && (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  <Pause className="h-3.5 w-3.5" />
                  หยุดชั่วคราว
                </button>
              )}
              {(phase === "paused" || phase === "reconnecting" || phase === "error") &&
                activeFile &&
                activeSession.status === "uploading" && (
                  <button
                    type="button"
                    onClick={() => void handleResumeLocal()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    อัปโหลดต่อทันที
                  </button>
                )}
              {activeSession.status === "uploading" && (
                <button
                  type="button"
                  onClick={() => void handleCancelSession(activeSession.id)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3 text-xs font-medium text-[var(--accent-rose)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  ยกเลิก
                </button>
              )}
              {phase === "completed" && (
                <>
                  <Link
                    href="/admin/jobs"
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--surface-subtle)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <span>ดูคิว Worker</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSession(null);
                      setActiveFile(null);
                      setPhase("idle");
                      setStatusMessage("");
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white"
                  >
                    อัปโหลดไฟล์ .ZIP ใหม่
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Progress Bar: Upload Phase */}
          {(phase === "uploading" ||
            phase === "paused" ||
            phase === "reconnecting" ||
            phase === "initializing" ||
            (phase === "error" && activeSession.status === "uploading")) && (
            <div className="mt-4 space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="tabular-nums text-2xl font-semibold text-[var(--text-primary)]">
                    {uploadPct.toFixed(1)}%
                  </span>
                  <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                    {formatBytes(effectiveUploadedBytes)} / {formatBytes(totalBytes)}
                  </span>
                </div>
                <div className="tabular-nums text-xs text-[var(--text-secondary)]">
                  ชิ้นที่เสร็จแล้ว {activeSession.uploaded_chunks.length}/{activeSession.total_chunks}
                  {phase === "uploading" && speedBps > 0
                    ? ` • ${formatBytes(speedBps)}/s${etaSec > 0 ? ` • ${formatETA(etaSec)}` : ""}`
                    : ""}
                </div>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  style={{ width: `${uploadPct}%` }}
                  className={cn(
                    "h-full rounded-full transition-all duration-150",
                    phase === "reconnecting"
                      ? "bg-amber-500"
                      : phase === "error"
                        ? "bg-red-500"
                        : "bg-[var(--accent-purple)]"
                  )}
                />
              </div>

              {phase === "uploading" && (
                <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  กำลังส่งชิ้นส่วนที่ {currentChunkIdx + 1} จาก {activeSession.total_chunks} ชิ้น
                </p>
              )}
            </div>
          )}

          {/* Progress Bar: Server Assembly & Extraction Phase */}
          {(phase === "processing" || phase === "completed") && (
            <div className="mt-4 space-y-2 rounded-xl bg-[var(--surface-subtle)]/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--accent-purple-text)]" />
                  {activeSession.status === "assembling"
                    ? "กำลังรวมชิ้นส่วนไฟล์ .ZIP บน SSD..."
                    : activeSession.status === "extracting"
                      ? `กำลังแตกไฟล์และส่งเข้าคิว Worker (${activeSession.enqueued_count}/${activeSession.extracted_total} รูป)`
                      : "แตกไฟล์และส่งเข้าคิวประมวลผลครบถ้วนแล้ว"}
                </span>
                <span className="tabular-nums font-semibold text-[var(--accent-purple-text)]">
                  {activeSession.status === "completed"
                    ? "100%"
                    : activeSession.status === "extracting"
                      ? `${extractPct}%`
                      : "..."}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                <div
                  style={{
                    width:
                      activeSession.status === "completed"
                        ? "100%"
                        : activeSession.status === "extracting"
                          ? `${Math.max(6, extractPct)}%`
                          : "15%",
                  }}
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    activeSession.status === "completed"
                      ? "bg-emerald-500"
                      : "bg-[var(--accent-purple)]"
                  )}
                />
              </div>

              <div className="tabular-nums flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
                <span>พบภาพทั้งหมด: {activeSession.extracted_total.toLocaleString("th-TH")}</span>
                <span className="text-emerald-500">
                  นำเข้าคิวแล้ว: {activeSession.enqueued_count.toLocaleString("th-TH")}
                </span>
                <span>ข้ามไฟล์ไม่ใช่รูป/ซ้ำ: {activeSession.skipped_count}</span>
                {activeSession.failed_count > 0 && (
                  <span className="text-red-500">ล้มเหลว: {activeSession.failed_count}</span>
                )}
              </div>
            </div>
          )}

          {statusMessage && (
            <p
              className={cn(
                "mt-3 text-xs",
                phase === "error"
                  ? "font-medium text-red-500"
                  : phase === "reconnecting"
                    ? "font-medium text-amber-500"
                    : "text-[var(--text-secondary)]"
              )}
            >
              {statusMessage}
            </p>
          )}
        </div>
      )}

      {/* Unfinished Resumable Sessions (Survive Browser Reload / Internet Drop!) */}
      {pendingSessions.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              ไฟล์ .ZIP ที่ค้างอัปโหลด (เลือกไฟล์เดิมเพื่อส่งต่อจากจุดเดิมได้ทันที)
            </h3>
            <span className="tabular-nums text-[11px] text-amber-500">
              {pendingSessions.length} รายการ
            </span>
          </div>
          <div className="mt-3 space-y-2.5">
            {pendingSessions.map((s) => {
              const pct =
                s.total_size > 0
                  ? Math.min(100, Math.round((s.uploaded_bytes / s.total_size) * 100))
                  : 0;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-subtle)]/75 p-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[var(--text-primary)]">
                      {s.filename}
                    </p>
                    <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      ค้างอยู่ที่ {pct}% ({s.uploaded_chunks.length}/{s.total_chunks} ชิ้น •{" "}
                      {formatBytes(s.uploaded_bytes)} / {formatBytes(s.total_size)})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resumeTargetRef.current = s;
                        fileInputRef.current?.click();
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-3 text-[11px] font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                    >
                      <RotateCw className="h-3 w-3" />
                      เลือกไฟล์เดิมเพื่ออัปต่อ ({pct}%)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCancelSession(s.id)}
                      aria-label="ยกเลิกและลบชิ้นส่วนค้าง"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Completed / Failed ZIP Imports */}
      {recentFinished.length > 0 && (
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-4">
          <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
            ประวัตินำเข้าไฟล์ .ZIP ล่าสุด
          </h3>
          <div className="mt-2.5 divide-y divide-[var(--hairline)] text-xs">
            {recentFinished.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text-primary)]">{s.filename}</p>
                  <p className="tabular-nums text-[11px] text-[var(--text-muted)]">
                    {formatBytes(s.total_size)} • นำเข้า {s.enqueued_count.toLocaleString("th-TH")}{" "}
                    รูป (ข้าม {s.skipped_count})
                    {s.error_message ? ` • ${s.error_message}` : ""}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                    s.status === "completed"
                      ? "bg-emerald-500/15 text-emerald-500"
                      : s.status === "failed"
                        ? "bg-red-500/15 text-red-500"
                        : "bg-[var(--accent-purple-soft)] text-[var(--accent-purple-text)]"
                  )}
                >
                  {s.status === "completed"
                    ? "เสร็จสิ้น"
                    : s.status === "failed"
                      ? "ล้มเหลว"
                      : "กำลังประมวลผล"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
