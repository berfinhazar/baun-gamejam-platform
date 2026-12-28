/**
 * Ortam müziğinin durumu. Ses kapalı başlar ve yalnızca navbardaki düğmeyle
 * açılır. Sayfalar arası geçişte sürmesi için durum modül düzeyinde tutulur.
 */
import { createHall, createLayer, type Layer, type Region } from "./soundscape";

export type { Region };

const FADE = 2.4;
const AHEAD = 2;

let context: AudioContext | null = null;
let output: AudioNode | null = null;
let hall: AudioNode | null = null;
let playing: { layer: Layer; timer: ReturnType<typeof setInterval> } | null = null;
let region: Region | null = null;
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
  layer.gain.gain.setTargetAtTime(1, now, FADE / 4);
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
