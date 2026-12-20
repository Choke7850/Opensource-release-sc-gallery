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
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  Code2,
  Download,
  Edit3,
  ExternalLink,
  Filter,
  Loader2,
  Lock,
  Plus,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { apiFetch, readCSRFCookie } from "@/lib/api-client";
import { formatThaiDateTime } from "@/lib/date-bkk";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import {
  applyFaceFilterToGallery,
  clearFaceFilterInGallery,
  computeConfidencePct,
  type FaceSearchResponse,
  type FaceServiceStatus,
  type NamedFaceProfile,
} from "@/lib/face-filter-bus";
import { FaceCircleOverlay } from "@/components/face/face-circle-overlay";
import { cn } from "@/lib/utils";

export type { FaceServiceStatus, FaceSearchResponse };

interface AngleSlot {
  key: "front" | "left" | "right";
  label: string;
  hint: string;
  required?: boolean;
}

const ANGLE_SLOTS: AngleSlot[] = [
  { key: "front", label: "หน้าตรง", hint: "จำเป็น • แสงชัด", required: true },
  { key: "left", label: "หันข้างซ้าย", hint: "แนะนำ • แม่นยำขึ้น" },
  { key: "right", label: "หันข้างขวา", hint: "แนะนำ • แม่นยำขึ้น" },
];

interface FaceSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function FaceSearchModal({ open, onClose }: FaceSearchModalProps) {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { pushToast } = useToast();

  const [status, setStatus] = useState<FaceServiceStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // 3 explicit PDPA + Anti-Stalking Face-Lock consent checkboxes
  const [age13Checked, setAge13Checked] = useState(false);
  const [biometricChecked, setBiometricChecked] = useState(false);
  const [antiAbuseChecked, setAntiAbuseChecked] = useState(false);
  const [submittingConsent, setSubmittingConsent] = useState(false);

  // 3-angle file slots (front, left, right)
  const [angleFiles, setAngleFiles] = useState<Record<"front" | "left" | "right", File | null>>({
    front: null,
    left: null,
    right: null,
  });
  const [anglePreviews, setAnglePreviews] = useState<Record<"front" | "left" | "right", string | null>>({
    front: null,
    left: null,
    right: null,
  });

  // Dev Mode named profile inputs & rename state
  const [profileName, setProfileName] = useState("");
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);

  // Search state
  const [searching, setSearching] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState(false);
  const [result, setResult] = useState<FaceSearchResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const setSlotFile = (slot: "front" | "left" | "right", file: File | null) => {
    setAnglePreviews((prev) => {
      if (prev[slot]) URL.revokeObjectURL(prev[slot]!);
      return {
        ...prev,
        [slot]: file ? URL.createObjectURL(file) : null,
      };
    });
    setAngleFiles((prev) => ({ ...prev, [slot]: file }));
  };

  const clearAllSlots = () => {
    setAnglePreviews((prev) => {
      (["front", "left", "right"] as const).forEach((k) => {
        if (prev[k]) URL.revokeObjectURL(prev[k]!);
      });
      return { front: null, left: null, right: null };
    });
    setAngleFiles({ front: null, left: null, right: null });
  };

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
        description: "คุณสามารถใช้งานระบบค้นหารูปตัวเองด้วย AI 3 มุมได้ทันที",
        tone: "success",
      });
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ไม่สามารถบันทึกความยินยอมได้");
    } finally {
      setSubmittingConsent(false);
    }
  };

  const handleSubmitMultiAngle = async () => {
    const orderedFiles: File[] = [];
    if (angleFiles.front) orderedFiles.push(angleFiles.front);
    if (angleFiles.left) orderedFiles.push(angleFiles.left);
    if (angleFiles.right) orderedFiles.push(angleFiles.right);

    if (orderedFiles.length === 0) {
      setErrorMsg("กรุณาเลือกภาพใบหน้าอย่างน้อย 1 รูป (แนะนำใส่ครบ 3 มุมเพื่อความแม่นยำสูงสุด)");
      return;
    }

    setErrorMsg(null);
    setSearching(true);
    setResult(null);

    try {
      const form = new FormData();
      orderedFiles.forEach((f) => form.append("files", f));
      form.append("save_profile", "true");
      if (status?.dev_mode_active && profileName.trim()) {
        form.append("profile_name", profileName.trim());
      }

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
      if (data.profile_id) setActiveProfileId(data.profile_id);
      clearAllSlots();
      setProfileName("");
      pushToast({
        title: `พบ ${data.total_matches.toLocaleString("th-TH")} รูปที่ตรงกับใบหน้า`,
        description: `วิเคราะห์จาก ${data.angles_used || orderedFiles.length} มุม • ใช้เวลา ${data.search_ms} ms`,
        tone: "success",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการค้นหา");
    } finally {
      setSearching(false);
      void fetchStatus();
    }
  };

  const handleSearchSavedProfile = async (profileId?: string, label?: string) => {
    setErrorMsg(null);
    setSearching(true);
    setResult(null);
    setActiveProfileId(profileId ?? null);
    try {
      const qs = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : "";
      const res = await apiFetch<FaceSearchResponse>(`/api/v1/face/my-photos${qs}`);
      if (res.data) {
        setResult({
          ...res.data,
          profile_label: res.data.profile_label || label || "ใบหน้าของฉัน",
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ไม่สามารถค้นหาจากโปรไฟล์ใบหน้าได้");
    } finally {
      setSearching(false);
    }
  };

  const handleApplyToMainGallery = (resData: FaceSearchResponse) => {
    applyFaceFilterToGallery({
      profileId: resData.profile_id || activeProfileId || undefined,
      profileLabel: resData.profile_label || "ใบหน้าของฉัน",
      anglesUsed: resData.angles_used || status?.saved_angles_count || 1,
      searchMs: resData.search_ms,
      matches: resData.matches,
      namedProfiles: status?.named_profiles,
    });
    onClose();
    if (typeof window !== "undefined" && window.location.pathname !== "/") {
      router.push("/");
    }
  };

  const handleRenameNamedProfile = async (profile: NamedFaceProfile) => {
    const clean = editingLabel.trim();
    if (!clean) return;
    try {
      await apiFetch(`/api/v1/face/profiles/${profile.id}`, {
        method: "PATCH",
        body: JSON.stringify({ label: clean }),
      });
      setEditingProfileId(null);
      setEditingLabel("");
      pushToast({ title: `เปลี่ยนชื่อโปรไฟล์เป็น "${clean}" แล้ว`, tone: "success" });
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "เปลี่ยนชื่อโปรไฟล์ไม่สำเร็จ");
    }
  };

  const handleDeleteNamedProfile = async (profile: NamedFaceProfile) => {
    if (!window.confirm(`ต้องการลบโปรไฟล์ใบหน้า "${profile.label}" ใช่หรือไม่?`)) return;
    try {
      await apiFetch(`/api/v1/face/profiles/${profile.id}`, { method: "DELETE" });
      pushToast({ title: `ลบโปรไฟล์ "${profile.label}" แล้ว`, tone: "success" });
      await fetchStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ลบโปรไฟล์ไม่สำเร็จ");
    }
  };

  const handleDeleteProfile = async () => {
    setDeletingProfile(true);
    setErrorMsg(null);
    try {
      await apiFetch("/api/v1/face/profile", { method: "DELETE" });
      clearFaceFilterInGallery();
      setResult(null);
      clearAllSlots();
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

  const isDevMode = Boolean(status?.dev_mode_active);
  const isFaceLockBypassed = Boolean(status?.face_lock_bypassed);
  const max7d = status?.max_changes_7d ?? (isDevMode ? 10 : 1);
  const max30d = status?.max_changes_30d ?? (isDevMode ? 30 : 2);
  const maxStrikes = status?.max_strikes ?? 4;
  const c7 = status?.changes_last_7d ?? 0;
  const c30 = status?.changes_last_30d ?? 0;
  const strikes = status?.mismatch_strikes ?? 0;
  const quotaBlocked = Boolean((status?.has_saved_profile || isDevMode) && (c7 >= max7d || c30 >= max30d));
  const selectedAngleCount =
    (angleFiles.front ? 1 : 0) + (angleFiles.left ? 1 : 0) + (angleFiles.right ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[93dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-[var(--hairline)] bg-[var(--surface)] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
              <ScanFace className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                  ค้นหาใบหน้าด้วย AI (รองรับ 3 มุม)
                </h2>
                {isDevMode ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                    <Code2 className="h-2.5 w-2.5" />
                    โหมดผู้พัฒนา • 30 หน้า/เดือน
                  </span>
                ) : isFaceLockBypassed ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-400">
                    บัญชีสภา (โหมดปกติ • ไม่ล็อกหน้า)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)]">
                    <Sparkles className="h-2.5 w-2.5" />
                    Face-Lock • 1 บัญชี = 1 ใบหน้า
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                ใส่รูปได้สูงสุด 3 มุม (หน้าตรง + หันซ้าย + หันขวา) เพื่อให้ AI จำใบหน้าได้แม่นยำที่สุด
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
                  {status.available ? "ระบบ AI พร้อมค้นหา" : "ระบบ AI กำลังเตรียมความพร้อม..."}
                </span>
              </div>
              {status.total_photos > 0 && (
                <div className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                  สแกนแล้ว {status.indexed_photos.toLocaleString("th-TH")} /{" "}
                  {status.total_photos.toLocaleString("th-TH")} รูป ({indexPct}%)
                </div>
              )}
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
                เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.edu) เพื่อใช้งาน
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                เพื่อคุ้มครองความเป็นส่วนตัวของนักเรียนตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)
                และป้องกันการนำภาพบุคคลอื่นมาค้นหา ระบบจำกัดสิทธิ์เฉพาะบัญชีโรงเรียนแบบ 1 บัญชีต่อ 1 ใบหน้าเท่านั้น
              </p>
              <a
                href="/api/v1/auth/google/login?return_to=/"
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
              >
                <span>เข้าสู่ระบบด้วยบัญชี @school.edu</span>
              </a>
            </div>
          ) : status?.is_banned ? (
            <div className="rounded-2xl border border-red-500/35 bg-red-500/10 p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
                <Ban className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-red-400">
                บัญชีนี้ถูกระงับสิทธิ์ระบบ AI ค้นหาใบหน้าถาวร
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                ระบบตรวจพบการนำภาพใบหน้าที่ไม่ตรงกับเจ้าของบัญชีมาใช้งานเกินกำหนด ({strikes}/{maxStrikes} ครั้ง)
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
                      กรุณาอ่านและกดยอมรับเงื่อนไขความปลอดภัยก่อนใช้งานต่อ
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
                    ข้าพเจ้ายินยอมให้ระบบแปลงภาพใบหน้า (1–3 มุม) เป็นเวกเตอร์ทางคณิตศาสตร์เพื่อค้นหารูปภายในคลังภาพโรงเรียนเท่านั้น
                    โดยระบบไม่เก็บรูปเซลฟี่ต้นฉบับและสามารถกดลบได้ทุกเมื่อ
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
                    ระบบจะจดจำใบหน้าแรกเป็นใบหน้าหลักของบัญชี เปลี่ยนรูปใบหน้าได้ไม่เกิน{" "}
                    <strong className="text-[var(--text-primary)]">1 ครั้ง/สัปดาห์ และ 2 ครั้ง/30 วัน</strong>{" "}
                    หากนำภาพบุคคลอื่นมาใช้งานเกิน{" "}
                    <strong className="text-red-400">4 ครั้ง บัญชีจะถูกแบนจากระบบ AI ถาวร</strong>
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
                <span>ยอมรับเงื่อนไขและเริ่มใช้งาน AI</span>
              </button>
            </div>
          ) : (
            /* Main AI Face Workspace */
            <div className="space-y-4">
              {/* Quota & Security Status Strip */}
              <div className="tabular-nums grid grid-cols-3 gap-2 rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3 text-center text-[11px]">
                <div>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {isDevMode ? "เพิ่ม/เปลี่ยนหน้า (7 วัน)" : "เปลี่ยนรูปสัปดาห์นี้"}
                  </p>
                  <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {c7} / {max7d} ครั้ง
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {isDevMode ? "เพิ่ม/เปลี่ยนหน้า (30 วัน)" : "เปลี่ยนรูป 30 วันล่าสุด"}
                  </p>
                  <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                    {c30} / {max30d} ครั้ง
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[var(--text-muted)]">โหมดการล็อกใบหน้า</p>
                  <p
                    className={cn(
                      "mt-0.5 font-semibold",
                      isDevMode
                        ? "text-emerald-400"
                        : isFaceLockBypassed
                          ? "text-sky-400"
                          : strikes > 0
                            ? "text-amber-400"
                            : "text-emerald-400"
                    )}
                  >
                    {isDevMode
                      ? "ปลดล็อก (ผู้พัฒนา)"
                      : isFaceLockBypassed
                        ? "ไม่ล็อกหน้า"
                        : `เตือน ${strikes}/${maxStrikes}`}
                  </p>
                </div>
              </div>

              {/* Developer Mode: Saved Named Multi-Face Profiles */}
              {status.is_council_account && status.named_profiles && status.named_profiles.length > 0 && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                      <UserCheck className="h-4 w-4" />
                      <span>โปรไฟล์ใบหน้าที่บันทึกไว้ ({status.named_profiles.length} คน)</span>
                    </p>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      คลิกเพื่อค้นหาหรือสลับหน้าทันที
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {status.named_profiles.map((p) => (
                      <div
                        key={p.id}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl border bg-[var(--surface)] px-3 py-2",
                          activeProfileId === p.id
                            ? "border-emerald-500"
                            : "border-[var(--hairline)]"
                        )}
                      >
                        {editingProfileId === p.id ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              type="text"
                              value={editingLabel}
                              onChange={(e) => setEditingLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") void handleRenameNamedProfile(p);
                                if (e.key === "Escape") setEditingProfileId(null);
                              }}
                              className="h-7 flex-1 rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-xs text-[var(--text-primary)]"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => void handleRenameNamedProfile(p)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={searching}
                              onClick={() => void handleSearchSavedProfile(p.id, p.label)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {p.label}
                              </p>
                              <p className="tabular-nums text-[10px] text-[var(--text-muted)]">
                                บันทึกไว้ {p.angles_count} มุม
                              </p>
                            </button>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProfileId(p.id);
                                  setEditingLabel(p.label);
                                }}
                                title="เปลี่ยนชื่อ"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteNamedProfile(p)}
                                title="ลบโปรไฟล์นี้"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/12 text-rose-400 hover:bg-rose-500/20"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Saved Owner Face Primary Search */}
              {status.has_saved_profile && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--accent-purple-soft)] p-4">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent-purple)]" />
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {isDevMode
                          ? "พร้อมค้นหาจากใบหน้าล่าสุดที่บันทึกไว้"
                          : `ผูกใบหน้าเจ้าของบัญชีแล้ว (${status.saved_angles_count || 1} มุม)`}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        กดค้นหารูปทั้งหมดในคลังได้ทันที ไม่จำกัดจำนวนครั้งในการค้นหา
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

              {/* 3-Angle Uploader (Front, Left Side, Right Side) */}
              <div className="rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)] p-4 sm:p-5">
                {quotaBlocked ? (
                  <div className="py-3 text-center text-xs text-[var(--text-secondary)]">
                    <p className="font-semibold text-[var(--text-primary)]">
                      ครบโควตาการเพิ่ม/เปลี่ยนรูปใบหน้าชั่วคราวแล้ว
                    </p>
                    <p className="mt-1 text-[11px]">
                      จำกัดไม่เกิน {max7d} ครั้ง/สัปดาห์ และ {max30d} ครั้ง/30 วัน
                      {status.next_change_at
                        ? ` • ทำรายการได้อีกครั้งหลัง ${formatThaiDateTime(status.next_change_at)}`
                        : ""}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--accent-purple-text)]">
                      คุณยังสามารถกดค้นหาจากโปรไฟล์ใบหน้าที่บันทึกไว้ด้านบนได้ไม่จำกัดครับ
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div className="text-center">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {isDevMode
                          ? "เพิ่มโปรไฟล์ใบหน้าใหม่ / ทดสอบค้นหาบุคคล (ใส่ได้ 1–3 มุม)"
                          : status.has_saved_profile
                            ? "อัปเดตใบหน้า 3 มุมเพื่อความแม่นยำสูงสุด (หน้าตรง + ซ้าย + ขวา)"
                            : "ลงทะเบียนใบหน้า 3 มุม (หน้าตรง + หันซ้าย + หันขวา)"}
                      </h3>
                      <p className="mx-auto mt-1 max-w-lg text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        ใส่ภาพหน้าตรงอย่างน้อย 1 รูป และแนะนำเพิ่มมุมหันข้างซ้าย-ขวา เพื่อให้ AI หารูปตอนหันข้างหรือรูปทีเผลอได้ครบถ้วนขึ้น
                      </p>
                    </div>

                    {/* Custom Profile Name input when Dev Mode is ON */}
                    {isDevMode && (
                      <div className="mx-auto max-w-md">
                        <input
                          type="text"
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          placeholder="ตั้งชื่อโปรไฟล์ใบหน้านี้ (เช่น พี่โชค, ประธานสภา, ใบหน้าที่ 2)..."
                          className="h-10 w-full rounded-xl border border-emerald-500/40 bg-[var(--surface)] px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-400 focus:outline-none"
                        />
                      </div>
                    )}

                    {/* 3 Visual Angle Upload Slots */}
                    <div className="grid grid-cols-3 gap-2.5">
                      {ANGLE_SLOTS.map((slot) => {
                        const preview = anglePreviews[slot.key];
                        const inputId = `scphoto-face-angle-${slot.key}`;
                        return (
                          <div
                            key={slot.key}
                            className="relative flex flex-col items-center overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-2 text-center"
                          >
                            <input
                              id={inputId}
                              type="file"
                              accept="image/*"
                              disabled={searching}
                              onChange={(e) => {
                                const f = e.target.files?.[0] ?? null;
                                e.target.value = "";
                                if (f) setSlotFile(slot.key, f);
                              }}
                              className="sr-only"
                            />
                            {preview ? (
                              <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-black/20">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={preview}
                                  alt={slot.label}
                                  className="h-full w-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => setSlotFile(slot.key, null)}
                                  className="absolute top-1 right-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white hover:bg-rose-600"
                                  aria-label={`ลบรูป${slot.label}`}
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <label
                                htmlFor={inputId}
                                className="flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--hairline)] bg-[var(--surface-subtle)]/70 p-2 transition-colors hover:border-[var(--accent-purple)] hover:bg-[var(--accent-purple-soft)]/40"
                              >
                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]">
                                  {slot.required ? (
                                    <Camera className="h-4 w-4" />
                                  ) : (
                                    <Plus className="h-4 w-4" />
                                  )}
                                </div>
                                <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                                  {slot.label}
                                </span>
                                <span className="text-[9px] leading-tight text-[var(--text-muted)]">
                                  {slot.hint}
                                </span>
                              </label>
                            )}
                            {preview && (
                              <p className="mt-1.5 text-[10px] font-semibold text-emerald-400">
                                ✓ {slot.label}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={searching || selectedAngleCount === 0}
                        onClick={() => void handleSubmitMultiAngle()}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--accent-purple)] px-6 text-xs font-semibold text-white shadow-sm transition-opacity hover:bg-[var(--accent-purple-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {searching ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        <span>
                          {searching
                            ? "AI กำลังวิเคราะห์ใบหน้า..."
                            : selectedAngleCount > 0
                              ? `เริ่มค้นหาด้วย ${selectedAngleCount} มุมภาพ`
                              : "เลือกรูปใบหน้าด้านบนอย่างน้อย 1 มุม"}
                        </span>
                      </button>
                      {selectedAngleCount > 0 && !searching && (
                        <button
                          type="button"
                          onClick={clearAllSlots}
                          className="h-10 rounded-full border border-[var(--hairline)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          ล้างรูปที่เลือก
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Search Results with Face Circle Overlay + Apply to Main Page */}
              {result && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent-purple)]/35 bg-[var(--accent-purple-soft)]/60 p-3">
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)] sm:text-sm">
                        พบรูปที่ตรงกับ{result.profile_label ? `"${result.profile_label}"` : "ใบหน้านี้"}{" "}
                        {result.total_matches.toLocaleString("th-TH")} รูป
                      </h4>
                      <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                        วิเคราะห์จาก {result.angles_used || 1} มุม • ใช้เวลา {result.search_ms} ms
                      </p>
                    </div>
                    {result.matches.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleApplyToMainGallery(result)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-purple-hover)]"
                      >
                        <Filter className="h-3.5 w-3.5" />
                        <span>แสดงเป็นตัวกรองในหน้าหลัก</span>
                      </button>
                    )}
                  </div>

                  {result.matches.length === 0 ? (
                    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-6 text-center text-xs text-[var(--text-secondary)]">
                      ยังไม่พบรูปที่ตรงกับใบหน้านี้ในคลัง ลองเพิ่มมุมหันข้างซ้าย-ขวาให้ครบ 3 มุมเพื่อเพิ่มความแม่นยำครับ
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {result.matches.map((m) => {
                        const conf = computeConfidencePct(m.similarity, m.confidence_pct);
                        const aspect = m.photo.width && m.photo.height ? m.photo.width / m.photo.height : 1.5;
                        return (
                          <div
                            key={m.photo.id}
                            className="group relative overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--surface-subtle)]"
                          >
                            <Link
                              href={`/p/${m.photo.short_code}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="relative block aspect-[4/3] overflow-hidden"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={m.photo.thumb_url || m.photo.preview_url}
                                alt={m.photo.event.title}
                                loading="lazy"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              <FaceCircleOverlay
                                match={{
                                  bbox_x: m.bbox_x,
                                  bbox_y: m.bbox_y,
                                  bbox_w: m.bbox_w,
                                  bbox_h: m.bbox_h,
                                  similarity: m.similarity,
                                  confidence_pct: conf,
                                }}
                                photoAspect={aspect}
                                size="sm"
                              />
                            </Link>
                            <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
                              <div className="min-w-0">
                                <p className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                                  {m.photo.event.title}
                                </p>
                                <p className="truncate text-[10px] text-[var(--text-muted)]">
                                  #{m.photo.short_code} • โอกาสใช่ {conf}%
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
                        );
                      })}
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
