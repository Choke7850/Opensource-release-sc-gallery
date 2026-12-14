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

import { useEffect, useMemo, useState } from "react";
import { UserPlus, Search, Camera, Check, ExternalLink, Lock } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { ROLE_LABELS_TH, type User, type UserRole } from "@/types/api";

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { pushToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | UserRole>("");

  // Add/Invite form
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [department, setDepartment] = useState("");
  const [instagram, setInstagram] = useState("");
  const [role, setRole] = useState<UserRole>("photographer");
  const [allowExt, setAllowExt] = useState(false);
  const [isPhotographer, setIsPhotographer] = useState(true);

  // Inline Instagram editing map
  const [igDrafts, setIgDrafts] = useState<Record<string, string>>({});

  const isSuperAdmin = currentUser?.role === "super_admin";

  const load = () => {
    apiFetch<User[]>("/api/v1/admin/users")
      .then((res) => {
        const list = res.data ?? [];
        setUsers(list);
        const drafts: Record<string, string> = {};
        for (const u of list) drafts[u.id] = u.instagram_handle ?? "";
        setIgDrafts(drafts);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.display_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.student_id ?? "").toLowerCase().includes(q) ||
        (u.department ?? "").toLowerCase().includes(q) ||
        (u.position ?? "").toLowerCase().includes(q) ||
        (u.instagram_handle ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/users", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          display_name: displayName.trim(),
          student_id: studentId.trim(),
          department: department.trim(),
          instagram_handle: instagram.trim(),
          role,
          allow_external_domain: allowExt,
          is_photographer: isPhotographer,
        }),
      });
      setEmail("");
      setDisplayName("");
      setStudentId("");
      setDepartment("");
      setInstagram("");
      pushToast({ title: "เพิ่ม/อัปเดตสิทธิ์และข้อมูลช่างภาพเรียบร้อย", tone: "success" });
      load();
    } catch (err) {
      pushToast({
        title: "บันทึกไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : "กรุณาตรวจสอบสิทธิ์และลองใหม่",
        tone: "error",
      });
    }
  };

  const patchUser = async (u: User, payload: Record<string, unknown>, toastTitle: string) => {
    try {
      await apiFetch(`/api/v1/admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      pushToast({ title: toastTitle, tone: "success" });
      load();
    } catch (err) {
      pushToast({
        title: "แก้ไขไม่สำเร็จ",
        description: err instanceof ApiError ? err.message : "ไม่มีสิทธิ์แก้ไขบัญชีระดับนี้",
        tone: "error",
      });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">
            จัดการสิทธิ์สมาชิกสภาและช่างภาพ
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            กำหนดสิทธิ์แอดมินระดับสูง/แอดมินสภา/ช่างภาพ ผูก IG ช่างภาพ และเปิด/ปิดรายชื่อที่เลือกได้ตอนอัปโหลด
          </p>
        </div>
        <span className="tabular-nums rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] ring-1 ring-[var(--hairline)]">
          ทั้งหมด {users.length} บัญชี
        </span>
      </div>

      {/* Add / Invite Photographer or Staff — strictly Super Admin only */}
      {isSuperAdmin ? (
        <form
          onSubmit={invite}
          className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] p-5"
        >
        <p className="text-xs font-semibold text-[var(--text-primary)]">
          เพิ่มช่างภาพหรือกำหนดสิทธิ์ผู้ใช้ใหม่
        </p>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="อีเมล เช่น 10001@school.example.edu หรือ gmail"
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          />
          <input
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="ชื่อแสดงเครดิตช่างภาพ"
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          />
          <input
            value={instagram}
            onChange={(e) => setInstagram(e.target.value)}
            placeholder="IG ช่างภาพ เช่น @school.photo"
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          />
          <input
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            placeholder="เลขประจำตัวนักเรียน (ถ้ามี)"
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          />
          <input
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="ฝ่าย / สังกัด เช่น ฝ่ายเทคโนโลยีและนวัตกรรม"
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="h-10 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--text-primary)]"
          >
            <option value="photographer">ช่างภาพ (photographer)</option>
            <option value="admin">แอดมินสภา (admin)</option>
            {isSuperAdmin && <option value="super_admin">แอดมินระดับสูง (super_admin)</option>}
            <option value="student">นักเรียน (student)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={isPhotographer}
                onChange={(e) => setIsPhotographer(e.target.checked)}
                className="accent-[var(--accent-purple)]"
              />
              <span>แสดงในรายชื่อช่างภาพตอนอัปโหลด</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={allowExt}
                onChange={(e) => setAllowExt(e.target.checked)}
                className="accent-[var(--accent-purple)]"
              />
              <span>อนุญาตเมลส่วนตัวเข้าหลังบ้าน (เช่น @gmail.com)</span>
            </label>
          </div>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent-purple)] px-4 text-xs font-semibold text-white transition-transform active:scale-95"
          >
            <UserPlus className="h-4 w-4" />
            เพิ่มหรืออัปเดตสิทธิ์
          </button>
        </div>
      </form>
      ) : (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--hairline)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <Lock className="h-4 w-4 shrink-0 text-[var(--accent-purple)]" />
          <span>
            เฉพาะผู้ดูแลระบบระดับสูง (Super Admin) เท่านั้นที่มีสิทธิ์เพิ่มบัญชี เปลี่ยนระดับสิทธิ์ หรือระงับสิทธิ์ผู้ใช้ (แอดมินทั่วไปสามารถอัปเดต IG และสถานะช่างภาพได้)
          </span>
        </div>
      )}

      {/* Search & Role Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ, เลขประจำตัว, ฝ่าย, อีเมล, IG..."
            className="h-10 w-full rounded-full border border-[var(--hairline)] bg-[var(--surface)] pr-3 pl-9 text-xs text-[var(--text-primary)] focus:border-[var(--accent-purple)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["", "super_admin", "admin", "photographer", "student"] as const).map((r) => (
            <button
              key={r || "all"}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                roleFilter === r
                  ? "bg-[var(--accent-purple)] text-white"
                  : "bg-[var(--surface)] text-[var(--text-secondary)] ring-1 ring-[var(--hairline)] hover:text-[var(--text-primary)]"
              }`}
            >
              {r === "" ? "ทั้งหมด" : ROLE_LABELS_TH[r]}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--hairline)] bg-[var(--surface)]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--hairline)] text-[11px] text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">ชื่อ / อีเมล / สังกัด</th>
              <th className="px-4 py-3">IG ช่างภาพ</th>
              <th className="px-4 py-3">สิทธิ์</th>
              <th className="px-4 py-3">ช่างภาพ</th>
              <th className="px-4 py-3">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {filtered.map((u) => {
              const isLockedRoot = Boolean(u.is_locked_root_admin);
              const roleLocked = !isSuperAdmin || isLockedRoot;
              const profileLocked = u.role === "super_admin" && !isSuperAdmin;
              const draftIG = igDrafts[u.id] ?? "";
              const igDirty = draftIG.trim() !== (u.instagram_handle ?? "").trim();
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-medium text-[var(--text-primary)]">{u.display_name}</p>
                      {isLockedRoot && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-purple-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-purple)]">
                          <Lock className="h-2.5 w-2.5" />
                          <span>ล็อกระดับสูงสุดถาวร</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {u.email}
                      {u.student_id ? ` • รหัส ${u.student_id}` : ""}
                      {u.class_room ? ` • ${u.class_room}` : ""}
                    </p>
                    {(u.department || u.position) && (
                      <p className="mt-0.5 text-[11px] text-[var(--accent-purple)]">
                        {[u.department, u.position].filter(Boolean).join(" • ")}
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={profileLocked}
                        value={draftIG}
                        onChange={(e) =>
                          setIgDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                        }
                        placeholder="@ig_handle"
                        className="h-8 w-36 rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-xs text-[var(--text-primary)] disabled:opacity-50"
                      />
                      {igDirty && !profileLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            void patchUser(
                              u,
                              { instagram_handle: draftIG },
                              `บันทึก IG ของ ${u.display_name} แล้ว`
                            )
                          }
                          aria-label="บันทึก IG"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-purple)] text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {u.instagram_handle && !igDirty && (
                        <a
                          href={`https://www.instagram.com/${encodeURIComponent(u.instagram_handle.replace(/^@/, ""))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="เปิด IG"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-subtle)] text-[var(--accent-rose)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3">
                    <select
                      disabled={roleLocked}
                      value={u.role}
                      title={
                        isLockedRoot
                          ? "บัญชีหลักถูกล็อกสิทธิ์ระดับสูงสุดถาวร"
                          : !isSuperAdmin
                            ? "เฉพาะแอดมินระดับสูงเท่านั้นที่เปลี่ยนสิทธิ์ได้"
                            : undefined
                      }
                      onChange={(e) =>
                        void patchUser(
                          u,
                          { role: e.target.value as UserRole },
                          `อัปเดตสิทธิ์ของ ${u.display_name} แล้ว`
                        )
                      }
                      className="h-8 rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)] px-2 text-xs text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <option value="student">นักเรียน</option>
                      <option value="photographer">ช่างภาพ</option>
                      <option value="admin">แอดมินสภา</option>
                      {(isSuperAdmin || u.role === "super_admin") && (
                        <option value="super_admin">แอดมินระดับสูง</option>
                      )}
                    </select>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={profileLocked}
                      onClick={() =>
                        void patchUser(
                          u,
                          { is_photographer: !u.is_photographer },
                          u.is_photographer ? "นำออกจากรายชื่อช่างภาพแล้ว" : "เพิ่มเข้าเป็นช่างภาพแล้ว"
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium disabled:opacity-50 ${
                        u.is_photographer
                          ? "bg-[var(--accent-purple-soft)] text-[var(--accent-purple)]"
                          : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                      }`}
                    >
                      <Camera className="h-3 w-3" />
                      <span>{u.is_photographer ? "ช่างภาพ" : "ทั่วไป"}</span>
                    </button>
                  </td>

                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={roleLocked}
                      onClick={() =>
                        void patchUser(
                          u,
                          { is_active: !u.is_active },
                          u.is_active ? "ระงับสิทธิ์ผู้ใช้แล้ว" : "เปิดใช้งานบัญชีแล้ว"
                        )
                      }
                      className={`rounded-full px-3 py-1 text-[11px] font-medium disabled:opacity-50 ${
                        u.is_active
                          ? "bg-[var(--surface-subtle)] text-[var(--status-ok)]"
                          : "bg-[var(--accent-rose-soft)] text-[var(--accent-rose)]"
                      }`}
                    >
                      {u.is_active ? "ใช้งานอยู่" : "ระงับสิทธิ์"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
