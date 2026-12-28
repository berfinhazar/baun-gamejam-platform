/**
 * Ortam müziğinin durumu. Ses kapalı başlar ve yalnızca navbardaki düğmeyle
 * açılır. Sayfalar arası geçişte sürmesi için durum modül düzeyinde tutulur.
 */
import { createHall, createLayer, STEPS, type Layer, type Region } from "./soundscape";

export type { Region };

const FADE = 1.6;
const AHEAD = 2;

let context: AudioContext | null = null;
let output: AudioNode | null = null;
let hall: AudioNode | null = null;
let playing: { layer: Layer; timer: ReturnType<typeof setInterval> } | null = null;
let region: Region | null = null;
let progress = 0;
let step = 0;
let lastStep = 0;
let enabled = false;
const listeners = new Set<() => void>();

function open() {
  const ctx = new AudioContext();
  // Üst üste binen notalar bozulmasın
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 4;
  limiter.connect(ctx.destination);
  hall = createHall(ctx);
  hall.connect(limiter);
  output = limiter;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) void ctx.suspend();
    else if (enabled) void ctx.resume();
  });
  return ctx;
}

function play() {
  if (!context || !output || !hall) return;
  const now = context.currentTime;
  if (playing) {
    const { layer, timer } = playing;
    clearInterval(timer);
    layer.gain.gain.cancelScheduledValues(now);
    layer.gain.gain.setTargetAtTime(0, now, FADE / 5);
    setTimeout(() => layer.gain.disconnect(), FADE * 1000);
    playing = null;
  }
  if (!enabled || !region) return;
  const layer = createLayer(context, output, hall, region);
  layer.gain.gain.setTargetAtTime(1, now, FADE / 5);
  layer.intensity(progress, now);
  let until = now + 0.05;
  const fill = () => {
    if (!context) return;
    const to = context.currentTime + AHEAD;
    if (to <= until) return;
    layer.schedule(until, to);
    until = to;
  };
  fill();
  playing = { layer, timer: setInterval(fill, 500) };
}

/** Bölüm içindeki kaydırma ilerlemesi (0–1): müziği açar, basamak geçilince nota çalar. */
export function setScroll(value: number) {
  progress = Math.min(1, Math.max(0, value));
  const next = Math.min(STEPS - 1, Math.floor(progress * STEPS));
  const moved = next !== step;
  step = next;
  if (!playing || !context || context.state !== "running") return;
  const now = context.currentTime;
  playing.layer.intensity(progress, now);
  // Hızlı kaydırmada notalar üst üste yığılmasın
  if (!moved || now - lastStep < 0.09) return;
  lastStep = now;
  playing.layer.step(step, now);
}

export function setRegion(next: Region | null) {
  if (next === region) return;
  region = next;
  if (enabled) play();
}

export function toggleAmbience() {
  context ??= open();
  enabled = !enabled;
  void context.resume();
  play();
  listeners.forEach((listener) => listener());
}

export function subscribeAmbience(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const ambienceEnabled = () => enabled;
