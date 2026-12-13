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
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, readCSRFCookie } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import type { PhotoCard } from "@/types/api";

export interface FaceServiceStatus {
  available: boolean;
  provider: string;
  model: string;
  indexed_photos: number;
  total_photos: number;
  total_faces: number;
  policy_version: string;
  has_consent: boolean;
  consent_accepted_at?: string;
  has_saved_profile: boolean;
  profile_updated_at?: string;
}

export interface FaceSearchMatch {
  photo: PhotoCard;
  similarity: number;
  bbox_x: number;
  bbox_y: number;
  bbox_w: number;
  bbox_h: number;
}

export interface FaceSearchResponse {
  matches: FaceSearchMatch[];
  total_matches: number;
  indexed_photos: number;
  total_photos: number;
  profile_saved: boolean;
  search_ms: number;
}

interface FaceSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function FaceSearchModal({ open, onClose }: FaceSearchModalProps) {
  const { user, loading: authLoading } = useAuth();
  const { pushToast } = useToast();

  const [status, setStatus] = useState<FaceServiceStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Consent checkboxes
  const [age13Checked, setAge13Checked] = useState(false);
  const [biometricChecked, setBiometricChecked] = useState(false);
  const [submittingConsent, setSubmittingConsent] = useState(false);

  // Search state
  const [saveProfile, setSaveProfile] = useState(false);
  const [searching, setSearching] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [result, setResult] = useState<FaceSearchResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await apiFetch<FaceServiceStatus>("/api/v1/face/status");
      if (res.data) setStatus(res.data);
    } catch {
      // ignore
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void fetchStatus();
  }, [open, fetchStatus]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleAcceptConsent = async () => {
    if (!age13Checked || !biometricChecked) return;
    setSubmittingConsent(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/v1/face/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          age_confirmed_13plus: true,
          guardian_acknowledged: true,
          biometric_consented: true,
        }),
      });
      pushToast({
        title: "บันทึกความยินยอมเรียบร้อยแล้ว",
        description: "คุณสามารถใช้งานระบบค้นหารูปตัวเองด้วย AI ได้ทันที",
        tone: "success",
      });
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ไม่สามารถบันทึกความยินยอมได้");
    } finally {
      setSubmittingConsent(false);
    }
  };

  const handleSelfieSelected = async (file: File) => {
    setErrorMsg(null);
    setSearching(true);
    setResult(null);

    const objectUrl = URL.createObjectURL(file);
    setPreviewSrc(objectUrl);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("save_profile", saveProfile ? "true" : "false");

      const csrf = readCSRFCookie();
      const resp = await fetch("/api/v1/face/search", {
        method: "POST",
        credentials: "include",
        headers: csrf ? { "X-CSRF-Token": csrf } : undefined,
        body: form,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const msg = json?.error?.message || "ไม่สามารถค้นหาด้วยใบหน้าได้ กรุณาลองใหม่อีกครั้ง";
        throw new Error(msg);
      }
      const data = json.data as FaceSearchResponse;
      setResult(data);
      if (data.profile_saved) {
        void fetchStatus();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการค้นหา");
    } finally {
      setSearching(false);
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleSearchSavedProfile = async () => {
    setErrorMsg(null);
    setSearching(true);
    setResult(null);
    setPreviewSrc(null);
    try {
      const res = await apiFetch<FaceSearchResponse>("/api/v1/face/my-photos");
      if (res.data) setResult(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ไม่สามารถค้นหาจากโปรไฟล์ใบหน้าได้");
    } finally {
      setSearching(false);
    }
  };

  const handleDeleteProfile = async () => {
    setDeletingProfile(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/v1/face/profile", { method: "DELETE" });
      setResult(null);
      setPreviewSrc(null);
      setAge13Checked(false);
      setBiometricChecked(false);
      pushToast({
        title: "ลบข้อมูลใบหน้าและถอนความยินยอมแล้ว",
        description: "ระบบได้ลบค่าเวกเตอร์ใบหน้าออกจากฐานข้อมูลเรียบร้อยแล้ว",
        tone: "success",
      });
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ไม่สามารถลบข้อมูลใบหน้าได้");
    } finally {
      setDeletingProfile(false);
    }
  };

  if (!open) return null;

  const indexPct =
    status && status.total_photos > 0
      ? Math.min(100, Math.round((status.indexed_photos / status.total_photos) * 100))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[var(--hairline)] bg-[var(--surface)] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
              <ScanFace className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                  ค้นหารูปตัวเองด้วย AI
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)]">
                  <Sparkles className="h-2.5 w-2.5" />
                  BETA
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                ประมวลผลภายในโรงเรียนเท่านั้น ไม่เก็บรูปเซลฟี่ต้นฉบับ ปลอดภัยตาม PDPA
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Indexing Status Bar */}
          {status && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    status.available ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                <span className="font-medium text-[var(--text-primary)]">
                  {status.available
                    ? "ระบบ AI พร้อมค้นหา"
                    : "ระบบ AI กำลังเตรียมความพร้อม..."}
                </span>
              </div>
              <div className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                สแกนแล้ว {status.indexed_photos.toLocaleString("th-TH")} /{" "}
                {status.total_photos.toLocaleString("th-TH")} รูป ({indexPct}%)
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
              {errorMsg}
            </div>
          )}

          {/* Gate 1: Must login with @school.example.edu */}
          {authLoading || loadingStatus ? (
            <div className="flex flex-col items-center justify-center py-12 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-purple)]" />
              <p className="mt-2">กำลังตรวจสอบสิทธิ์และความพร้อมของระบบ...</p>
            </div>
          ) : !user ? (
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                <Lock className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.example.edu) เพื่อใช้งาน
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                เพื่อคุ้มครองความเป็นส่วนตัวของนักเรียนตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)
                ระบบค้นหาด้วยใบหน้าจำกัดการใช้งานเฉพาะนักเรียนและบุคลากรของโรงเรียนเท่านั้น
              </p>
              <a
                href="/api/v1/auth/google/login?return_to=/"
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <span>เข้าสู่ระบบด้วยบัญชี @school.example.edu</span>
              </a>
            </div>
          ) : !status?.has_consent ? (
            /* Gate 2: Strict PDPA + Age >= 13 Consent */
            <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-5">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    การยืนยันอายุและความยินยอมด้านข้อมูลชีวภาพ (PDPA)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    ก่อนใช้งานระบบค้นหารูปตัวเองด้วย AI กรุณาอ่านและยืนยันเงื่อนไขด้านล่างให้ครบถ้วน
                    (ท่านสามารถอ่านฉบับเต็มได้ที่{" "}
                    <Link
                      href="/privacy"
                      onClick={onClose}
                      className="font-medium text-[var(--accent-purple)] underline"
                    >
                      นโยบายความเป็นส่วนตัว
                    </Link>
                    )
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={age13Checked}
                    onChange={(e) => setAge13Checked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-purple)]"
                  />
                  <span>
                    <strong className="text-[var(--text-primary)]">
                      1. ยืนยันอายุตั้งแต่ 13 ปีบริบูรณ์ขึ้นไปและการรับรู้ของผู้ปกครอง:
                    </strong>{" "}
                    ข้าพเจ้ายืนยันว่ามีอายุตั้งแต่ 13 ปีบริบูรณ์ขึ้นไป เป็นนักเรียนหรือบุคลากรของโรงเรียนของคุณ (Your School)
                    และในกรณีที่อายุต่ำกว่า 20 ปีบริบูรณ์ ได้แจ้งและได้รับอนุญาตจากผู้ปกครองในการใช้งานฟีเจอร์นี้แล้ว
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={biometricChecked}
                    onChange={(e) => setBiometricChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-purple)]"
                  />
                  <span>
                    <strong className="text-[var(--text-primary)]">
                      2. ความยินยอมในการประมวลผลข้อมูลใบหน้า (มาตรา 26 PDPA):
                    </strong>{" "}
                    ข้าพเจ้ายินยอมให้ระบบแปลงภาพใบหน้าของข้าพเจ้าเป็นค่าเวกเตอร์ทางคณิตศาสตร์เพื่อค้นหารูปภาพของตนเองภายในคลังภาพโรงเรียนเท่านั้น
                    โดยระบบไม่เก็บรูปเซลฟี่ต้นฉบับ ไม่ส่งข้อมูลออกนอกเซิร์ฟเวอร์โรงเรียน และข้าพเจ้าสามารถกดลบข้อมูลและถอนความยินยอมได้ทันทีทุกเมื่อ
                  </span>
                </label>
              </div>

              <button
                type="button"
                disabled={!age13Checked || !biometricChecked || submittingConsent}
                onClick={() => void handleAcceptConsent()}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45 hover:bg-[var(--accent-purple-hover)]"
              >
                {submittingConsent ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>ยืนยันและเริ่มใช้งานค้นหารูปด้วย AI</span>
              </button>
            </div>
          ) : (
            /* Main AI Face Search Workspace */
            <div className="space-y-4">
              {/* Saved Profile Quick Action */}
              {status.has_saved_profile && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-purple)]/30 bg-[var(--accent-purple-soft)] p-4">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        บันทึกโปรไฟล์ใบหน้ากับบัญชีแล้ว
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        กดค้นหารูปของคุณทั้งหมดได้ทันทีโดยไม่ต้องส่งรูปซ้ำ
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={searching}
                      onClick={() => void handleSearchSavedProfile()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
                    >
                      {searching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ScanFace className="h-3.5 w-3.5" />
                      )}
                      <span>ค้นหารูปของฉันทันที</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Selfie Upload / Camera Box */}
              <div className="rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)] p-5 text-center">
                <input
                  id="scphoto-face-selfie-input"
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void handleSelfieSelected(f);
                  }}
                  className="sr-only"
                />

                {previewSrc && searching ? (
                  <div className="flex flex-col items-center py-4">
                    <div className="relative h-20 w-20 overflow-hidden rounded-2xl border-2 border-[var(--accent-purple)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={previewSrc} alt="กำลังวิเคราะห์" className="h-full w-full object-cover" />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-purple)]" />
                      <span>AI กำลังสแกนและค้นหารูปของคุณในคลังภาพ...</span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                      <Camera className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                      อัปโหลดรูปหน้าตรง หรือถ่ายเซลฟี่เพื่อค้นหา
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      แนะนำให้ใช้รูปที่เห็นใบหน้าชัดเจน แสงเพียงพอ ไม่ใส่หน้ากากอนามัย •
                      รูปที่อัปโหลดจะถูกประมวลผลในหน่วยความจำและลบทิ้งทันที
                    </p>

                    <div className="mt-3 flex justify-center">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-3.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={saveProfile}
                          onChange={(e) => setSaveProfile(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[var(--accent-purple)]"
                        />
                        <span>บันทึกเวกเตอร์ใบหน้าไว้กับบัญชี (ครั้งหน้าไม่ต้องอัปโหลดใหม่)</span>
                      </label>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <label
                        htmlFor="scphoto-face-selfie-input"
                        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white shadow-sm hover:bg-[var(--accent-purple-hover)]"
                      >
                        <Upload className="h-4 w-4" />
                        <span>เลือกรูปใบหน้า / ถ่ายเซลฟี่</span>
                      </label>
                    </div>
                  </>
                )}
              </div>

              {/* Search Results */}
              {result && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                      พบรูปที่มีใบหน้าของคุณทั้งหมด {result.total_matches.toLocaleString("th-TH")} รูป
                    </h4>
                    <span className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      ใช้เวลา {result.search_ms} ms
                    </span>
                  </div>

                  {result.matches.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
                      ยังไม่พบรูปที่ตรงกับใบหน้าในชุดที่สแกนแล้ว ลองใช้รูปหน้าตรงที่มีแสงชัดขึ้น หรือรอระบบสแกนภาพใหม่เพิ่มอีกสักครู่ครับ
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {result.matches.map((m) => (
                        <div
                          key={m.photo.id}
                          className="group relative overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]"
                        >
                          <Link
                            href={`/p/${m.photo.short_code}`}
                            target="_blank"
                            className="block aspect-[4/3] overflow-hidden"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={m.photo.thumb_url || m.photo.preview_url}
                              alt={m.photo.event.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          </Link>
                          <span className="tabular-nums absolute top-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 backdrop-blur-sm">
                            {Math.round(m.similarity * 100)}% ตรงกัน
                          </span>
                          <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                                {m.photo.event.title}
                              </p>
                              <p className="truncate text-[10px] text-[var(--text-muted)]">
                                #{m.photo.short_code}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <Link
                                href={`/p/${m.photo.short_code}`}
                                target="_blank"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                title="เปิดดูรูป"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                              <a
                                href={m.photo.download_url}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                                title="ดาวน์โหลดต้นฉบับ"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Footer PDPA Revoke & Delete */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3 text-[11px] text-[var(--text-secondary)]">
                <Link
                  href="/privacy"
                  onClick={onClose}
                  className="underline hover:text-[var(--text-primary)]"
                >
                  อ่านนโยบายความเป็นส่วนตัว (PDPA)
                </Link>
                <button
                  type="button"
                  disabled={deletingProfile}
                  onClick={() => void handleDeleteProfile()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-rose-soft)] px-3 py-1.5 font-medium text-[var(--accent-rose)] hover:opacity-90 disabled:opacity-50"
                >
                  {deletingProfile ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  <span>ลบข้อมูลใบหน้าและถอนความยินยอมทันที</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
