/**
 * Ortam sesi. Bütün sesler Web Audio ile tarayıcıda üretilir, dosya indirilmez.
 * Ses kapalı başlar ve yalnızca navbardaki düğmeyle açılır. Sayfalar arası
 * geçişte sürmesi için durum modül düzeyinde tutulur.
 */
export type Region = "portal" | "camp" | "crystal" | "ruins";

type Layer = { gain: GainNode; stop: () => void };

const FADE = 1.4;
const VOLUME = 1;

let context: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let layer: Layer | null = null;
let region: Region | null = null;
let enabled = false;
const listeners = new Set<() => void>();

function noiseBuffer(ctx: AudioContext) {
  if (noise) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

function buildLayer(ctx: AudioContext, output: AudioNode, kind: Region): Layer {
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(output);
  const sources: AudioScheduledSourceNode[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const wind = (type: BiquadFilterType, frequency: number, level: number, sway: number) => {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const volume = ctx.createGain();
    volume.gain.value = level;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const depth = ctx.createGain();
    depth.gain.value = sway;
    lfo.connect(depth).connect(filter.frequency);
    source.connect(filter).connect(volume).connect(gain);
    source.start();
    lfo.start();
    sources.push(source, lfo);
  };
  const drone = (frequency: number, level: number) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    const volume = ctx.createGain();
    volume.gain.value = level;
    oscillator.connect(volume).connect(gain);
    oscillator.start();
    sources.push(oscillator);
  };
  const ping = (frequency: number, level: number, length: number, target: AudioNode = gain) => {
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = frequency;
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(level, now + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + length);
    oscillator.connect(volume).connect(target);
    oscillator.start(now);
    oscillator.stop(now + length);
  };
  const crackle = () => {
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400 + Math.random() * 3200;
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(0.1 + Math.random() * 0.3, now);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    source.connect(filter).connect(volume).connect(gain);
    source.start(now, Math.random() * 3, 0.06);
  };
  const repeat = (play: () => void, min: number, max: number) => {
    const next = () => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (ctx.state === "running") play();
        next();
      }, min + Math.random() * (max - min));
      timers.add(timer);
    };
    next();
  };

  if (kind === "portal") {
    drone(55, 0.16);
    drone(55.6, 0.16);
    drone(82.4, 0.07);
    wind("bandpass", 420, 0.12, 220);
  } else if (kind === "camp") {
    wind("lowpass", 170, 0.34, 60);
    drone(73.4, 0.05);
    repeat(crackle, 40, 420);
  } else if (kind === "crystal") {
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.38;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.45;
    echo.connect(feedback).connect(echo);
    echo.connect(gain);
    drone(110, 0.06);
    drone(164.8, 0.035);
    wind("lowpass", 260, 0.1, 90);
    const notes = [659.3, 784, 987.8, 1174.7, 1318.5];
    repeat(() => {
      const note = notes[Math.floor(Math.random() * notes.length)];
      ping(note, 0.09, 1.6);
      ping(note, 0.05, 1.2, echo);
    }, 900, 2600);
  } else {
    wind("bandpass", 260, 0.3, 140);
    drone(49, 0.12);
    repeat(() => {
      ping(146.8, 0.16, 5);
      ping(349.2, 0.05, 3.4);
    }, 5000, 9000);
  }

  return {
    gain,
    stop: () => {
      timers.forEach(clearTimeout);
      timers.clear();
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, FADE / 4);
      sources.forEach((source) => source.stop(now + FADE));
      setTimeout(() => gain.disconnect(), FADE * 1000 + 200);
    },
  };
}

function play() {
  layer?.stop();
  layer = null;
  if (!enabled || !region || !context || !master) return;
  layer = buildLayer(context, master, region);
  layer.gain.gain.setTargetAtTime(1, context.currentTime, FADE / 3);
}

function syncVisibility() {
  if (!context) return;
  if (enabled && !document.hidden) void context.resume();
  else if (document.hidden) void context.suspend();
}

export function setRegion(next: Region | null) {
  if (next === region) return;
  region = next;
  if (enabled) play();
}

export function toggleAmbience() {
  if (!context) {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = VOLUME;
    master.connect(context.destination);
    document.addEventListener("visibilitychange", syncVisibility);
  }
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
