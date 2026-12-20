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
import type { PhotoCard } from "@/types/api";

export interface NamedFaceProfile {
  id: string;
  label: string;
  angles_count: number;
  det_score: number;
  created_at: string;
  updated_at: string;
}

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
  saved_angles_count?: number;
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
  is_council_account?: boolean;
  dev_mode_enabled?: boolean;
  dev_mode_active?: boolean;
  face_lock_bypassed?: boolean;
  named_profiles?: NamedFaceProfile[];
}

export interface FaceSearchMatch {
  photo: PhotoCard;
  similarity: number;
  confidence_pct?: number;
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
  angles_used?: number;
  profile_id?: string;
  profile_label?: string;
  search_ms: number;
}

export interface FaceMatchBox {
  bbox_x: number;
  bbox_y: number;
  bbox_w: number;
  bbox_h: number;
  similarity: number;
  confidence_pct: number;
}

export interface GalleryFaceFilterState {
  profileId?: string;
  profileLabel: string;
  anglesUsed: number;
  searchMs: number;
  matches: FaceSearchMatch[];
  namedProfiles?: NamedFaceProfile[];
}

export const APPLY_FACE_FILTER_EVENT = "scphoto:apply-face-filter";
export const CLEAR_FACE_FILTER_EVENT = "scphoto:clear-face-filter";

let latestFaceFilterState: GalleryFaceFilterState | null = null;

export function getLatestFaceFilterState(): GalleryFaceFilterState | null {
  return latestFaceFilterState;
}

export function applyFaceFilterToGallery(payload: GalleryFaceFilterState): void {
  latestFaceFilterState = payload;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<GalleryFaceFilterState>(APPLY_FACE_FILTER_EVENT, { detail: payload }));
  }
}

export function clearFaceFilterInGallery(): void {
  latestFaceFilterState = null;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CLEAR_FACE_FILTER_EVENT));
  }
}

export function computeConfidencePct(similarity: number, backendPct?: number): number {
  if (typeof backendPct === "number" && backendPct > 0) {
    return Math.min(99, Math.max(50, Math.round(backendPct)));
  }
  if (similarity <= 0.3) return Math.max(0, Math.round(similarity * 160));
  const x = (similarity - 0.42) * 5.8;
  const prob = similarity < 0.42
    ? 0.55 + ((similarity - 0.3) / 0.12) * 0.18
    : 0.73 + 0.26 * (1 / (1 + Math.exp(-x)) - 0.5) * 2;
  return Math.min(99, Math.max(50, Math.round(prob * 100)));
}
