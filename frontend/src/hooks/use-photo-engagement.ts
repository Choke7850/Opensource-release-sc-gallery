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
import { apiFetch, ApiError } from "@/lib/api-client";
import { AUTO_LIKE_EVENT } from "@/lib/smart-download";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/components/ui/toast-provider";
import { isMonitorAccount, type PhotoCard } from "@/types/api";

interface EngagementMineResponse {
    liked_ids: string[];
    favorited_ids: string[];
}

interface EngagementCountsResponse {
    counts: Record<string, { like_count: number; favorite_count: number }>;
}

const POLL_INTERVAL_MS = 15_000;
const COUNT_BATCH_SIZE = 250;

export function usePhotoEngagement(photoIds?: string[]) {
    const { user, loginWithGoogle } = useAuth();
    const { pushToast } = useToast();
    const monitorOnly = isMonitorAccount(user);

    const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
    const [favoritedIds, setFavoritedIds] = useState<Set<string>>(new Set());
    const [likeCounts, setLikeCounts] = useState<Map<string, number>>(new Map());
    const [favoriteCounts, setFavoriteCounts] = useState<Map<string, number>>(new Map());
    const inFlightLikesRef = useRef<Set<string>>(new Set());
    const inFlightFavsRef = useRef<Set<string>>(new Set());
    const photoIdsRef = useRef<string[]>([]);
    photoIdsRef.current = photoIds ?? [];

    const refreshMine = useCallback(() => {
        if (monitorOnly) return;
        apiFetch<EngagementMineResponse>("/api/v1/engagement/mine")
            .then((res) => {
                setLikedIds(new Set(res.data?.liked_ids ?? []));
                setFavoritedIds(new Set(res.data?.favorited_ids ?? []));
            })
            .catch(() => { });
    }, [monitorOnly]);

    const refreshCounts = useCallback(async () => {
        if (monitorOnly) return;
        if (typeof document !== "undefined" && document.visibilityState !== "visible") {
            return;
        }
        const ids = photoIdsRef.current;
        if (ids.length === 0) return;

        const merged: Record<string, { like_count: number; favorite_count: number }> = {};
        for (let i = 0; i < ids.length; i += COUNT_BATCH_SIZE) {
            const batch = ids.slice(i, i + COUNT_BATCH_SIZE);
            try {
                const res = await apiFetch<EngagementCountsResponse>("/api/v1/engagement/counts", {
                    method: "POST",
                    body: JSON.stringify({ photo_ids: batch }),
                });
                if (res.data?.counts) {
                    Object.assign(merged, res.data.counts);
                }
            } catch {
                // Silent retry on next 15s tick
            }
        }

        const entries = Object.entries(merged);
        if (entries.length === 0) return;

        setLikeCounts((prev) => {
            let changed = false;
            const next = new Map(prev);
            for (const [id, c] of entries) {
                if (inFlightLikesRef.current.has(id)) continue;
                if (next.get(id) !== c.like_count) {
                    next.set(id, c.like_count);
                    changed = true;
                }
            }
            return changed ? next : prev;
        });

        setFavoriteCounts((prev) => {
            let changed = false;
            const next = new Map(prev);
            for (const [id, c] of entries) {
                if (inFlightFavsRef.current.has(id)) continue;
                if (next.get(id) !== c.favorite_count) {
                    next.set(id, c.favorite_count);
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [monitorOnly]);

    useEffect(() => {
        if (monitorOnly) return;
        refreshMine();
    }, [monitorOnly, refreshMine, user?.id]);

    // Immediately reflect backend auto-likes triggered by single or ZIP downloads
    useEffect(() => {
        if (typeof window === "undefined" || monitorOnly) return;
        let syncTimer: number | null = null;

        const onAutoLiked = (ev: Event) => {
            const ids = (ev as CustomEvent<{ photoIds?: string[] }>).detail?.photoIds ?? [];
            if (ids.length === 0) return;

            setLikedIds((prev) => {
                const newlyAdded: string[] = [];
                const next = new Set(prev);
                for (const id of ids) {
                    if (!next.has(id)) {
                        next.add(id);
                        newlyAdded.push(id);
                    }
                }
                if (newlyAdded.length === 0) return prev;

                setLikeCounts((prevCounts) => {
                    const nextCounts = new Map(prevCounts);
                    for (const id of newlyAdded) {
                        const base = nextCounts.get(id);
                        if (typeof base === "number") {
                            nextCounts.set(id, base + 1);
                        }
                    }
                    return nextCounts;
                });
                return next;
            });

            if (syncTimer !== null) window.clearTimeout(syncTimer);
            syncTimer = window.setTimeout(() => {
                refreshMine();
                void refreshCounts();
                syncTimer = window.setTimeout(() => {
                    void refreshCounts();
                }, 1400);
            }, 350);
        };

        window.addEventListener(AUTO_LIKE_EVENT, onAutoLiked);
        return () => {
            if (syncTimer !== null) window.clearTimeout(syncTimer);
            window.removeEventListener(AUTO_LIKE_EVENT, onAutoLiked);
        };
    }, [monitorOnly, refreshCounts, refreshMine]);

    // Live auto-refresh of like/favorite counts every 15 seconds (pauses when tab is hidden)
    useEffect(() => {
        if (monitorOnly) return;
        const timer = window.setInterval(() => {
            void refreshCounts();
        }, POLL_INTERVAL_MS);

        const onVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                void refreshCounts();
            }
        };
        document.addEventListener("visibilitychange", onVisibilityChange);

        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisibilityChange);
        };
    }, [monitorOnly, refreshCounts]);

    const isLiked = useCallback((id: string) => likedIds.has(id), [likedIds]);
    const isFavorited = useCallback((id: string) => favoritedIds.has(id), [favoritedIds]);

    const getLikeCount = useCallback(
        (photo: PhotoCard) => likeCounts.get(photo.id) ?? photo.like_count ?? 0,
        [likeCounts]
    );

    const getFavoriteCount = useCallback(
        (photo: PhotoCard) => favoriteCounts.get(photo.id) ?? photo.favorite_count ?? 0,
        [favoriteCounts]
    );

    const toggleLike = useCallback(
        async (photo: PhotoCard): Promise<boolean | null> => {
            if (inFlightLikesRef.current.has(photo.id)) return null;
            inFlightLikesRef.current.add(photo.id);

            const wasLiked = likedIds.has(photo.id);
            const prevCount = likeCounts.get(photo.id) ?? photo.like_count ?? 0;

            // Optimistic update
            setLikedIds((prev) => {
                const next = new Set(prev);
                if (wasLiked) next.delete(photo.id);
                else next.add(photo.id);
                return next;
            });
            setLikeCounts((prev) => {
                const next = new Map(prev);
                next.set(photo.id, Math.max(0, prevCount + (wasLiked ? -1 : 1)));
                return next;
            });

            try {
                const res = await apiFetch<{ liked: boolean; like_count: number }>(
                    `/api/v1/photos/${photo.id}/like`,
                    { method: "POST" }
                );
                setLikedIds((prev) => {
                    const next = new Set(prev);
                    if (res.data.liked) next.add(photo.id);
                    else next.delete(photo.id);
                    return next;
                });
                setLikeCounts((prev) => {
                    const next = new Map(prev);
                    next.set(photo.id, res.data.like_count);
                    return next;
                });
                return res.data.liked;
            } catch (err) {
                // Revert on error
                setLikedIds((prev) => {
                    const next = new Set(prev);
                    if (wasLiked) next.add(photo.id);
                    else next.delete(photo.id);
                    return next;
                });
                setLikeCounts((prev) => {
                    const next = new Map(prev);
                    next.set(photo.id, prevCount);
                    return next;
                });
                pushToast({
                    title: "ไม่สามารถกดถูกใจได้ในขณะนี้",
                    description: err instanceof ApiError ? err.message : undefined,
                    tone: "error",
                });
                return null;
            } finally {
                inFlightLikesRef.current.delete(photo.id);
            }
        },
        [likedIds, likeCounts, pushToast]
    );

    const toggleFavorite = useCallback(
        async (photo: PhotoCard): Promise<boolean | null> => {
            if (!user) {
                pushToast({
                    title: "กรุณาเข้าสู่ระบบเพื่อบันทึกรายการโปรด",
                    description: "เข้าสู่ระบบด้วยอีเมลโรงเรียน (@school.edu) เพื่อเก็บภาพไว้ดูหรือดาวน์โหลดภายหลัง",
                    tone: "info",
                    actionLabel: "เข้าสู่ระบบ",
                    onAction: () => loginWithGoogle(),
                });
                return null;
            }

            if (inFlightFavsRef.current.has(photo.id)) return null;
            inFlightFavsRef.current.add(photo.id);

            const wasFav = favoritedIds.has(photo.id);
            const prevCount = favoriteCounts.get(photo.id) ?? photo.favorite_count ?? 0;

            // Optimistic update
            setFavoritedIds((prev) => {
                const next = new Set(prev);
                if (wasFav) next.delete(photo.id);
                else next.add(photo.id);
                return next;
            });
            setFavoriteCounts((prev) => {
                const next = new Map(prev);
                next.set(photo.id, Math.max(0, prevCount + (wasFav ? -1 : 1)));
                return next;
            });

            try {
                const res = await apiFetch<{ favorited: boolean; favorite_count: number }>(
                    `/api/v1/photos/${photo.id}/favorite`,
                    { method: "POST" }
                );
                setFavoritedIds((prev) => {
                    const next = new Set(prev);
                    if (res.data.favorited) next.add(photo.id);
                    else next.delete(photo.id);
                    return next;
                });
                setFavoriteCounts((prev) => {
                    const next = new Map(prev);
                    next.set(photo.id, res.data.favorite_count);
                    return next;
                });
                pushToast({
                    title: res.data.favorited
                        ? `บันทึก #${photo.short_code} ลงรายการโปรดแล้ว`
                        : `นำ #${photo.short_code} ออกจากรายการโปรดแล้ว`,
                    tone: "success",
                    href: res.data.favorited ? "/favorites" : undefined,
                    actionLabel: res.data.favorited ? "ดูคลังรายการโปรด" : undefined,
                    durationMs: 3200,
                });
                return res.data.favorited;
            } catch (err) {
                setFavoritedIds((prev) => {
                    const next = new Set(prev);
                    if (wasFav) next.add(photo.id);
                    else next.delete(photo.id);
                    return next;
                });
                setFavoriteCounts((prev) => {
                    const next = new Map(prev);
                    next.set(photo.id, prevCount);
                    return next;
                });
                pushToast({
                    title: "ไม่สามารถบันทึกรายการโปรดได้",
                    description: err instanceof ApiError ? err.message : undefined,
                    tone: "error",
                });
                return null;
            } finally {
                inFlightFavsRef.current.delete(photo.id);
            }
        },
        [user, favoritedIds, favoriteCounts, loginWithGoogle, pushToast]
    );

    return {
        likedIds,
        favoritedIds,
        isLiked,
        isFavorited,
        getLikeCount,
        getFavoriteCount,
        toggleLike,
        toggleFavorite,
        refreshMine,
    };
}

