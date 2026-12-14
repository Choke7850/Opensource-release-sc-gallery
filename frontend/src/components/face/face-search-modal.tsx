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
  AlertTriangle,
  Ban,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiFetch, readCSRFCookie } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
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
  needs_reconsent?: boolean;
  consent_accepted_at?: string;
  has_saved_profile: boolean;
  profile_updated_at?: string;
  is_banned?: boolean;
  ban_reason?: string;
  mismatch_strikes?: number;
  max_strikes?: number;
  changes_last_7d?: number;
  max_changes_7d?: number;
  changes_last_30d?: number;
  max_changes_30d?: number;
  next_change_at?: string;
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

  // 3 explicit PDPA + Anti-Stalking Face-Lock consent checkboxes
  const [age13Checked, setAge13Checked] = useState(false);
  const [biometricChecked, setBiometricChecked] = useState(false);
  const [antiAbuseChecked, setAntiAbuseChecked] = useState(false);
  const [submittingConsent, setSubmittingConsent] = useState(false);

  // Search state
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
    if (!age13Checked || !biometricChecked || !antiAbuseChecked) return;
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
        title: "บันทึกความยินยอมฉบับใหม่แล้ว",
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
      form.append("save_profile", "true");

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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการค้นหา");
    } finally {
      setSearching(false);
      URL.revokeObjectURL(objectUrl);
      void fetchStatus();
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
      setAntiAbuseChecked(false);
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

  const max7d = status?.max_changes_7d ?? 1;
  const max30d = status?.max_changes_30d ?? 2;
  const maxStrikes = status?.max_strikes ?? 4;
  const c7 = status?.changes_last_7d ?? 0;
  const c30 = status?.changes_last_30d ?? 0;
  const strikes = status?.mismatch_strikes ?? 0;
  const quotaBlocked = Boolean(status?.has_saved_profile && (c7 >= max7d || c30 >= max30d));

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
                  ค้นหารูปตัวเองด้วย AI (Face-Lock)
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)]">
                  <Sparkles className="h-2.5 w-2.5" />
                  1 บัญชี = 1 ใบหน้า
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                เฉพาะใบหน้าเจ้าของบัญชีเท่านั้น ไม่เก็บรูปเซลฟี่ต้นฉบับ ปลอดภัยตาม PDPA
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
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs leading-relaxed text-red-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Gate 1: Auth */}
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
                และป้องกันการนำภาพบุคคลอื่นมาค้นหา ระบบจำกัดสิทธิ์เฉพาะบัญชีโรงเรียนแบบ 1 บัญชีต่อ 1 ใบหน้าเท่านั้น
              </p>
              <a
                href="/api/v1/auth/google/login?return_to=/"
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <span>เข้าสู่ระบบด้วยบัญชี @school.example.edu</span>
              </a>
            </div>
          ) : status?.is_banned ? (
            /* Gate 2: Permanently Banned Screen */
            <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
                <Ban className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-red-400">
                บัญชีนี้ถูกระงับสิทธิ์ระบบ AI ค้นหาใบหน้าถาวร
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                ระบบตรวจพบการนำภาพใบหน้าที่ไม่ตรงกับเจ้าของบัญชีมาใช้งานเกินกำหนด ({strikes}/{maxStrikes} ครั้ง)
                เพื่อคุ้มครองความเป็นส่วนตัวของนักเรียนทุกคน บัญชีนี้จึงไม่สามารถใช้งานระบบค้นหาด้วยใบหน้าได้อีก
                หากเชื่อว่าเกิดข้อผิดพลาด กรุณาติดต่อสภาฝ่าย IT พร้อมยืนยันตัวตน
              </p>
            </div>
          ) : !status?.has_consent ? (
            /* Gate 3: Strict PDPA + Anti-Stalking Re-Consent (v2) */
            <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-5">
              {status?.needs_reconsent && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-300">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">มีการอัปเดตนโยบายความปลอดภัยระบบ AI ({status.policy_version})</p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      ระบบได้เพิ่มมาตรการล็อกใบหน้าเจ้าของบัญชี (Face-Lock), จำกัดการเปลี่ยนรูป และแบนถาวรหากใช้รูปผู้อื่น กรุณาอ่านและกดยอมรับฉบับใหม่ก่อนใช้งานต่อ
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    การยืนยันอายุ ความยินยอมข้อมูลชีวภาพ และกฎการใช้งาน (PDPA {status?.policy_version})
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    กรุณาอ่านและยืนยันเงื่อนไขทั้ง 3 ข้อให้ครบถ้วน (อ่านฉบับเต็มได้ที่{" "}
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

              <div className="space-y-2.5">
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
                    และหากอายุต่ำกว่า 20 ปีบริบูรณ์ ได้แจ้งและได้รับอนุญาตจากผู้ปกครองในการใช้งานฟีเจอร์นี้แล้ว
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
                      2. ความยินยอมข้อมูลชีวภาพ (มาตรา 26 PDPA):
                    </strong>{" "}
                    ข้าพเจ้ายินยอมให้ระบบแปลงภาพใบหน้าของข้าพเจ้าเป็นรหัสเวกเตอร์ทางคณิตศาสตร์เพื่อค้นหารูปภาพของตนเองภายในคลังภาพโรงเรียนเท่านั้น
                    โดยระบบไม่เก็บรูปเซลฟี่ต้นฉบับ ไม่ส่งข้อมูลออกนอกโรงเรียน และสามารถกดลบเวกเตอร์ใบหน้าได้ทุกเมื่อ
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-500/30 bg-[var(--surface)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={antiAbuseChecked}
                    onChange={(e) => setAntiAbuseChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-purple)]"
                  />
                  <span>
                    <strong className="text-[var(--text-primary)]">
                      3. กฎ Face-Lock (ต้องใช้ใบหน้าของตนเองเท่านั้น):
                    </strong>{" "}
                    ข้าพเจ้ารับทราบว่าระบบจะจดจำใบหน้าแรกเป็นใบหน้าหลักของบัญชี เปลี่ยนรูปใบหน้าได้ไม่เกิน{" "}
                    <strong className="text-[var(--text-primary)]">1 ครั้งต่อสัปดาห์ และ 2 ครั้งต่อ 30 วัน</strong>{" "}
                    และหากระบบตรวจพบการนำภาพใบหน้าบุคคลอื่นมาใช้งานเกิน{" "}
                    <strong className="text-red-400">4 ครั้ง บัญชีจะถูกแบนจากระบบ AI ถาวรทันที</strong>
                  </span>
                </label>
              </div>

              <button
                type="button"
                disabled={!age13Checked || !biometricChecked || !antiAbuseChecked || submittingConsent}
                onClick={() => void handleAcceptConsent()}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-45 hover:bg-[var(--accent-purple-hover)]"
              >
                {submittingConsent ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>ยอมรับเงื่อนไขฉบับใหม่และเริ่มใช้งาน AI</span>
              </button>
            </div>
          ) : (
            /* Main Face-Locked AI Search Workspace */
            <div className="space-y-4">
              {/* Security & Quota Status Strip */}
              <div className="tabular-nums grid grid-cols-3 gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-center text-[11px]">
                <div>
                  <p className="text-[10px] text-[var(--text-muted)]">เปลี่ยนรูปสัปดาห์นี้</p>
                  <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {c7} / {max7d} ครั้ง
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[var(--text-muted)]">เปลี่ยนรูป 30 วันล่าสุด</p>
                  <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {c30} / {max30d} ครั้ง
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[var(--text-muted)]">เตือนใช้รูปผิดคน</p>
                  <p className={`mt-0.5 font-semibold ${strikes > 0 ? "text-amber-400" : "text-emerald-400"}`}>
                    {strikes} / {maxStrikes} ครั้ง
                  </p>
                </div>
              </div>

              {/* Saved Owner Face Primary Search */}
              {status.has_saved_profile && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--accent-purple-soft)] p-4">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        ผูกใบหน้าเจ้าของบัญชีเรียบร้อยแล้ว (Face-Locked)
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        กดค้นหารูปของคุณทั้งหมดในคลังได้ทันที ไม่จำกัดจำนวนครั้งในการค้นหา
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={searching}
                    onClick={() => void handleSearchSavedProfile()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)] disabled:opacity-50"
                  >
                    {searching ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanFace className="h-4 w-4" />
                    )}
                    <span>ค้นหารูปของฉันทันที</span>
                  </button>
                </div>
              )}

              {/* Initial Enroll OR Quota-Limited Owner Face Update */}
              <div className="rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)] p-5 text-center">
                <input
                  id="scphoto-face-selfie-input"
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  disabled={quotaBlocked || searching}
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
                      <img src={previewSrc} alt="กำลังตรวจสอบใบหน้า" className="h-full w-full object-cover" />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-purple)]" />
                      <span>AI กำลังตรวจสอบอัตลักษณ์และค้นหารูปของคุณ...</span>
                    </div>
                  </div>
                ) : quotaBlocked ? (
                  <div className="py-2 text-xs text-[var(--text-secondary)]">
                    <p className="font-semibold text-[var(--text-primary)]">
                      ครบโควตาการเปลี่ยนรูปใบหน้าชั่วคราวแล้ว
                    </p>
                    <p className="mt-1 text-[11px]">
                      จำกัดการเปลี่ยนรูปสัปดาห์ละ 1 ครั้ง และเดือนละไม่เกิน 2 ครั้ง
                      {status.next_change_at
                        ? ` • เปลี่ยนรูปได้อีกครั้งหลัง ${formatThaiDateTime(status.next_change_at)}`
                        : ""}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--accent-purple-text)]">
                      คุณยังสามารถกดปุ่ม &ldquo;ค้นหารูปของฉันทันที&rdquo; ด้านบนได้ตามปกติครับ
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                      <Camera className="h-5 w-5" />
                    </div>
                    <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">
                      {status.has_saved_profile
                        ? "อัปเดตรูปใบหน้าตัวเองใหม่ (ต้องเป็นใบหน้าเจ้าของบัญชีเดิม)"
                        : "ลงทะเบียนใบหน้าเจ้าของบัญชีครั้งแรกเพื่อเริ่มค้นหา"}
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      ใช้รูปหน้าตรงของตนเองที่แสงชัด ไม่ใส่หน้ากาก • รูปเซลฟี่จะถูกลบทิ้งทันทีหลังประมวลผล
                      และห้ามใช้รูปบุคคลอื่น (ฝ่าฝืนครบ 4 ครั้งแบนสิทธิ์ AI ถาวร)
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <label
                        htmlFor="scphoto-face-selfie-input"
                        className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-[var(--accent-purple)] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[var(--accent-purple-hover)]"
                      >
                        <Upload className="h-4 w-4" />
                        <span>
                          {status.has_saved_profile ? "อัปเดตรูปใบหน้าของฉัน" : "อัปโหลดใบหน้าของฉัน / ถ่ายเซลฟี่"}
                        </span>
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
                      ยังไม่พบรูปที่ตรงกับใบหน้าในชุดที่สแกนแล้ว ลองรอระบบสแกนภาพใหม่เพิ่มเติมครับ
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
                            rel="noopener noreferrer"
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
                                rel="noopener noreferrer"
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
