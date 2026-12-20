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
import { loadUiPreferences } from "@/lib/ui-preferences";

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AC();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function getEffectiveGain(force = false): number {
  const prefs = loadUiPreferences();
  if (!force && !prefs.soundEffects) return 0;
  return Math.max(0, Math.min(1, (prefs.soundVolume ?? 65) / 100));
}

/** Playful bubbly pop-sparkle sound when liking a photo (TikTok-style tactile pop). */
export function playLikeSound(force = false): void {
  const vol = getEffectiveGain(force);
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Pop 1: warm pitch-up bubble
  const osc1 = ctx.createOscillator();
  const g1 = ctx.createGain();
  osc1.type = "sine";
  osc1.frequency.setValueAtTime(340, now);
  osc1.frequency.exponentialRampToValueAtTime(760, now + 0.065);
  g1.gain.setValueAtTime(0.001, now);
  g1.gain.linearRampToValueAtTime(0.24 * vol, now + 0.012);
  g1.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc1.connect(g1).connect(ctx.destination);
  osc1.start(now);
  osc1.stop(now + 0.12);

  // Pop 2: crisp high sparkle overtone
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = "triangle";
  osc2.frequency.setValueAtTime(1046.5, now + 0.038);
  osc2.frequency.exponentialRampToValueAtTime(1396.9, now + 0.11);
  g2.gain.setValueAtTime(0.001, now + 0.038);
  g2.gain.linearRampToValueAtTime(0.14 * vol, now + 0.05);
  g2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  osc2.connect(g2).connect(ctx.destination);
  osc2.start(now + 0.038);
  osc2.stop(now + 0.17);
}

/** Soft subtle downward tick when unliking or unbookmarking. */
export function playUnlikeSound(): void {
  const vol = getEffectiveGain();
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.11 * vol, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

/** Tactile bouncy double-click ("ก๊อกแก๊ก") + golden chime for Bookmark / Save. */
export function playSaveSound(force = false): void {
  const vol = getEffectiveGain(force);
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [
    { f: 523.25, t: 0, dur: 0.07, gain: 0.18 },
    { f: 659.25, t: 0.045, dur: 0.08, gain: 0.16 },
    { f: 1046.5, t: 0.095, dur: 0.16, gain: 0.15 },
  ];
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(n.f, now + n.t);
    g.gain.setValueAtTime(0.001, now + n.t);
    g.gain.linearRampToValueAtTime(n.gain * vol, now + n.t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(now + n.t);
    osc.stop(now + n.t + n.dur + 0.02);
  }
}

/** Crisp, ultra-short tactile UI tap sound ("ป๊อก") for pills, switches, and navigation. */
export function playTapSound(): void {
  const vol = getEffectiveGain();
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(620, now);
  osc.frequency.exponentialRampToValueAtTime(280, now + 0.032);
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.09 * vol, now + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
  osc.connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

/** Pleasant crystal-glass notification chime when a new notification arrives (supports urgent tone). */
export function playNotificationSound(urgent = false, force = false): void {
  const vol = getEffectiveGain(force);
  if (vol <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = urgent
    ? [
        { f: 880.0, t: 0.0, d: 0.16, g: 0.2 },    // A5
        { f: 1174.66, t: 0.11, d: 0.18, g: 0.22 }, // D6
        { f: 1567.98, t: 0.22, d: 0.34, g: 0.2 },  // G6
      ]
    : [
        { f: 783.99, t: 0.0, d: 0.18, g: 0.17 },  // G5
        { f: 1174.66, t: 0.095, d: 0.32, g: 0.19 }, // D6
      ];

  for (const n of notes) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(n.f, now + n.t);
    g.gain.setValueAtTime(0.0008, now + n.t);
    g.gain.linearRampToValueAtTime(n.g * vol, now + n.t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);
    osc.connect(g).connect(ctx.destination);
    osc.start(now + n.t);
    osc.stop(now + n.t + n.d + 0.02);

    // Soft glass harmonic overtone
    const over = ctx.createOscillator();
    const og = ctx.createGain();
    over.type = "triangle";
    over.frequency.setValueAtTime(n.f * 2, now + n.t);
    og.gain.setValueAtTime(0.0005, now + n.t);
    og.gain.linearRampToValueAtTime(n.g * 0.22 * vol, now + n.t + 0.012);
    og.gain.exponentialRampToValueAtTime(0.0005, now + n.t + n.d * 0.7);
    over.connect(og).connect(ctx.destination);
    over.start(now + n.t);
    over.stop(now + n.t + n.d + 0.02);
  }
}

/** Celebratory harmonic fanfare music for unlocking or inspecting a Reward Badge! */
export function playRewardFanfare(force = false): void {
  const prefs = loadUiPreferences();
  if (!force && (!prefs.soundEffects || !prefs.rewardMusic)) return;
  const vol = Math.max(0.15, Math.min(1, (prefs.soundVolume ?? 65) / 100));
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Bright major-9th ascending arpeggio + shimmering chord
  const melody = [
    { f: 523.25, t: 0.0, d: 0.22, type: "triangle" as OscillatorType, g: 0.16 }, // C5
    { f: 659.25, t: 0.09, d: 0.24, type: "triangle" as OscillatorType, g: 0.16 }, // E5
    { f: 783.99, t: 0.18, d: 0.28, type: "triangle" as OscillatorType, g: 0.18 }, // G5
    { f: 1046.5, t: 0.28, d: 0.55, type: "sine" as OscillatorType, g: 0.22 }, // C6
    { f: 1318.5, t: 0.34, d: 0.55, type: "sine" as OscillatorType, g: 0.14 }, // E6
    { f: 1567.98, t: 0.40, d: 0.60, type: "sine" as OscillatorType, g: 0.11 }, // G6
  ];
  for (const n of melody) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = n.type;
    osc.frequency.setValueAtTime(n.f, now + n.t);
    g.gain.setValueAtTime(0.001, now + n.t);
    g.gain.linearRampToValueAtTime(n.g * vol, now + n.t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, now + n.t + n.d);
    osc.connect(g).connect(ctx.destination);
    osc.start(now + n.t);
    osc.stop(now + n.t + n.d + 0.03);
  }
}
