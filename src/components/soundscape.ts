/**
 * Ortam müziği. Bütün bölümler aynı akor dizisini ve aynı saati paylaşır;
 * bölüm değişince ezgi kesilmez, yalnızca çalan sazlar değişir.
 * Ses dosyası yoktur, her şey Web Audio ile üretilir.
 */
export type Region = "portal" | "camp" | "crystal" | "ruins";

/** Bir akorun süresi (sn) ve akor içindeki vuruş sayısı */
const BAR = 9.6;
const BEATS = 16;
const BEAT = BAR / BEATS;

// Re minör 9 · Si♭ majör 7 · Fa majör 9 · Do 6/9 (MIDI nota numaraları)
const CHORDS = [
  { bass: 38, pad: [57, 60, 64, 65], tune: [69, 72, 74, 76, 77, 81] },
  { bass: 34, pad: [58, 62, 65, 69], tune: [69, 70, 74, 77, 81, 82] },
  { bass: 41, pad: [57, 60, 64, 67], tune: [69, 72, 76, 77, 79, 84] },
  { bass: 36, pad: [55, 60, 62, 64], tune: [67, 72, 74, 76, 79, 81] },
] as const;

type Voice = "bell" | "kalimba" | "flute";
type Mix = {
  pad: number; cutoff: number; bass: number;
  voice: Voice; level: number; octave: number;
  /** 16 vuruşluk kalıp; sayı `tune` içindeki notayı, null susu gösterir */
  phrases: readonly (readonly (number | null)[])[];
};

const _ = null;
const MIXES: Record<Region, Mix> = {
  portal: {
    pad: 0.034, cutoff: 1100, bass: 0.075, voice: "bell", level: 0.045, octave: 0,
    phrases: [[_, _, _, _, 4, _, _, _, _, _, 2, _, _, _, _, _], [_, _, _, _, _, _, 5, _, _, _, _, _, 3, _, _, _]],
  },
  camp: {
    pad: 0.036, cutoff: 850, bass: 0.1, voice: "kalimba", level: 0.1, octave: -12,
    phrases: [[0, _, 2, _, 4, _, 3, _, 1, _, 2, _, _, _, 3, _], [0, _, 1, _, 3, _, _, 2, 4, _, _, _, 2, _, _, _]],
  },
  crystal: {
    pad: 0.034, cutoff: 1500, bass: 0.07, voice: "bell", level: 0.05, octave: 0,
    phrases: [[0, _, _, 3, _, _, 5, _, _, 4, _, _, 2, _, _, _], [1, _, _, 4, _, _, 3, _, _, _, 5, _, _, 2, _, _]],
  },
  ruins: {
    pad: 0.036, cutoff: 700, bass: 0.085, voice: "flute", level: 0.05, octave: -12,
    phrases: [[_, _, 2, _, _, _, 3, _, 1, _, _, _, _, _, _, _], [_, _, 4, _, _, _, 3, _, 2, _, _, _, 0, _, _, _]],
  },
};

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Aynı vuruş her dinleyişte aynı ince farkla çalınsın diye sabit rastgelelik */
function vary(seed: number) {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

/** Taş bir salonun yankısı: sönümlenen, tizi azaltılmış stereo gürültü */
export function createHall(ctx: BaseAudioContext) {
  const length = Math.round(ctx.sampleRate * 3.6);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const at = i / length;
      smooth += (Math.random() * 2 - 1 - smooth) * (0.5 - at * 0.4);
      data[i] = smooth * (1 - at) ** 3 * Math.min(1, i / (ctx.sampleRate * 0.012));
    }
  }
  const hall = ctx.createConvolver();
  hall.buffer = buffer;
  return hall;
}

export type Layer = {
  gain: GainNode;
  /** [from, to) aralığında başlayan notaları sıraya koyar (bağlam saatiyle) */
  schedule(from: number, to: number): void;
};

export function createLayer(ctx: BaseAudioContext, dry: AudioNode, hall: AudioNode, region: Region): Layer {
  const mix = MIXES[region];
  const gain = ctx.createGain();
  const wet = ctx.createGain();
  gain.gain.value = 0;
  wet.gain.value = region === "camp" ? 0.45 : 0.8;
  gain.connect(dry);
  gain.connect(wet).connect(hall);

  const tone = (type: OscillatorType, frequency: number, start: number, end: number, target: AudioNode, detune = 0) => {
    const oscillator = ctx.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    oscillator.connect(target);
    oscillator.start(start);
    oscillator.stop(end);
    return oscillator;
  };
  const envelope = (start: number, peak: number, attack: number, hold: number, release: number, target: AudioNode) => {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0, start);
    node.gain.linearRampToValueAtTime(peak, start + attack);
    node.gain.setValueAtTime(peak, start + attack + hold);
    node.gain.setTargetAtTime(0, start + attack + hold, release / 4);
    node.connect(target);
    return node;
  };

  const chord = (index: number, start: number, end: number) => {
    const { bass, pad } = CHORDS[index % CHORDS.length];
    const attack = Math.min(2.8, (end - start) / 2);
    const hold = Math.max(0, end - start - attack);
    const stop = end + 4;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 0.3;
    filter.frequency.setValueAtTime(mix.cutoff * 0.7, start);
    filter.frequency.linearRampToValueAtTime(mix.cutoff, start + attack);
    filter.frequency.linearRampToValueAtTime(mix.cutoff * 0.75, stop);
    filter.connect(gain);
    pad.forEach((note, voice) => {
      const side = ctx.createStereoPanner();
      side.pan.value = (voice - 1.5) * 0.4;
      side.connect(filter);
      const body = envelope(start, mix.pad, attack, hold, 4, side);
      tone("triangle", hertz(note), start, stop, body, -5);
      tone("triangle", hertz(note), start, stop, body, 5);
      const air = envelope(start, mix.pad * 0.16, attack, hold, 4, side);
      tone("sawtooth", hertz(note), start, stop, air, voice % 2 ? 3 : -3);
    });
    const low = envelope(start, mix.bass, attack * 0.6, hold, 3, gain);
    tone("sine", hertz(bass), start, stop, low);
    // Küçük hoparlörlerde de duyulsun diye bir oktav üstü
    tone("sine", hertz(bass + 12), start, stop, envelope(start, mix.bass * 0.35, attack, hold, 3, gain));
  };

  const pluck = (note: number, at: number, seed: number) => {
    const frequency = hertz(note + mix.octave);
    const level = mix.level * (0.7 + vary(seed) * 0.3);
    const side = ctx.createStereoPanner();
    side.pan.value = vary(seed + 7) * 0.9 - 0.45;
    side.connect(gain);
    const strike = (ratio: number, amount: number, length: number) => {
      const node = ctx.createGain();
      node.gain.setValueAtTime(0, at);
      node.gain.linearRampToValueAtTime(level * amount, at + 0.008);
      node.gain.exponentialRampToValueAtTime(0.00005, at + length);
      node.connect(side);
      tone("sine", frequency * ratio, at, at + length, node);
    };
    if (mix.voice === "kalimba") {
      strike(1, 1, 1.9);
      strike(2, 0.22, 0.9);
      strike(5.4, 0.05, 0.16);
    } else if (mix.voice === "bell") {
      strike(1, 1, 4.2);
      strike(2, 0.3, 2.6);
      strike(3.01, 0.1, 1.3);
    } else {
      const breath = envelope(at, level, 0.35, 0.9, 1.6, side);
      const vibrato = ctx.createGain();
      vibrato.gain.setValueAtTime(0, at);
      vibrato.gain.linearRampToValueAtTime(7, at + 1.2);
      tone("sine", 4.6, at, at + 3.2, vibrato);
      for (const [ratio, amount] of [[1, 1], [2, 0.12]]) {
        const partial = ctx.createGain();
        partial.gain.value = amount;
        partial.connect(breath);
        vibrato.connect(tone("sine", frequency * ratio, at, at + 3.2, partial).detune);
      }
    }
  };

  let first = true;
  return {
    gain,
    schedule(from, to) {
      // Bölüme akorun ortasında girilirse kalan süre için hemen başlat
      if (first && from % BAR > 0) {
        const index = Math.floor(from / BAR);
        chord(index, from, (index + 1) * BAR);
      }
      first = false;
      for (let index = Math.ceil(from / BAR); index * BAR < to; index++) chord(index, index * BAR, (index + 1) * BAR);
      for (let beat = Math.ceil(from / BEAT); beat * BEAT < to; beat++) {
        const bar = Math.floor(beat / BEATS);
        const step = mix.phrases[bar % mix.phrases.length][beat % BEATS];
        if (step === null) continue;
        pluck(CHORDS[bar % CHORDS.length].tune[step], beat * BEAT + vary(beat) * 0.03, beat);
      }
    },
  };
}
