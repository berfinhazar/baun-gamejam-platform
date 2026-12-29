/**
 * Kaydırma seslerinin durumu. Ses kapalı başlar ve yalnızca navbardaki düğmeyle
 * açılır. Açıkken de sayfa dururken sessizdir. Sayfalar arası geçişte açık
 * kalması için durum modül düzeyinde tutulur.
 */
import { createHall, playNote, type Region } from "./soundscape";

export type { Region };

/** İki nota arasındaki kaydırma mesafesi (px) */
const SPACING = 120;
/** Hızlı kaydırmada notalar üst üste yığılmasın (sn) */
const REST = 0.11;
/** Tek karede bundan uzağa gidilirse kaydırma değil atlamadır, çalmaz */
const JUMP = 10;

let context: AudioContext | null = null;
let output: GainNode | null = null;
let hall: AudioNode | null = null;
let region: Region | null = null;
let place: number | null = null;
let last = 0;
let enabled = false;
const listeners = new Set<() => void>();

function open() {
  const ctx = new AudioContext();
  // Üst üste binen notalar bozulmasın
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 4;
  limiter.connect(ctx.destination);
  output = ctx.createGain();
  output.connect(limiter);
  hall = createHall(ctx);
  hall.connect(output);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void ctx.suspend();
    else if (enabled) void ctx.resume();
  });
  return ctx;
}

/** Sayfanın kaydırma konumu (px). Yeni bir notanın yerine gelindiyse onu çalar. */
export function setScroll(top: number) {
  const next = Math.round(top / SPACING);
  const moved = place === null ? 0 : Math.abs(next - place);
  place = next;
  if (!moved || moved > JUMP || !enabled || !region) return;
  if (!context || !output || !hall || context.state !== "running") return;
  const now = context.currentTime;
  if (now - last < REST) return;
  last = now;
  playNote(context, output, hall, region, next, now);
}

/** Yeni sayfa açılınca konum baştan okunur; açılış ses çıkarmaz. */
export function resetScroll() {
  place = null;
}

export function setRegion(next: Region | null) {
  region = next;
}

export function toggleAmbience() {
  context ??= open();
  enabled = !enabled;
  void context.resume();
  output?.gain.setTargetAtTime(enabled ? 1 : 0, context.currentTime, 0.05);
  listeners.forEach((listener) => listener());
}

export function subscribeAmbience(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const ambienceEnabled = () => enabled;
