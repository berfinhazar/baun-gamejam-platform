/**
 * Ortam müziği. Her bölümün kendi temposu, akorları ve sazları vardır:
 *   portal   derin uğultu, ağır nabız, uzak çanlar; geçide yaklaştıkça yükselir
 *   camp     sıcak, hareketli tel sesleri
 *   crystal  bassız, hızlı ve parlak çan arpejleri
 *   ruins    kalın koro, ağır davul, yalnız flüt
 * Kaydırma iki şekilde duyulur: bölüm içinde ilerledikçe müzik açılır
 * (`intensity`), her bölümün sekiz basamağında bir nota çalar (`step`).
 * Bütün notalar aynı ses ailesindendir, geçişlerde birbirine çarpmaz.
 * Ses dosyası yoktur, her şey Web Audio ile üretilir.
 */
export type Region = "portal" | "camp" | "crystal" | "ruins";

export const STEPS = 8;

type Voice = "bell" | "string" | "celesta" | "flute";
type Chord = { bass: number; pad: readonly number[]; tune: readonly number[] };
type Mix = {
  /** Bir akorun süresi (sn) ve içindeki vuruş sayısı */
  bar: number; beats: number;
  chords: readonly Chord[];
  pad: number; padWave: OscillatorType; attack: number;
  /** Süzgecin bölüm başındaki ve sonundaki açıklığı (Hz) */
  dark: number; bright: number;
  bass: number;
  voice: Voice; level: number;
  /** Vuruş başına `tune` içindeki nota; null sus */
  phrases: readonly (readonly (number | null)[])[];
  /** Davulun çaldığı vuruşlar */
  drum: readonly number[]; drumLevel: number;
  /** Kaydırma notaları, pesten tize */
  steps: readonly number[];
  hall: number;
};

const _ = null;
const MIXES: Record<Region, Mix> = {
  portal: {
    bar: 8, beats: 8,
    chords: [
      { bass: 26, pad: [38, 45, 50, 57], tune: [74, 81, 86] },
      { bass: 26, pad: [38, 46, 50, 58], tune: [77, 82, 86] },
    ],
    pad: 0.06, padWave: "sawtooth", attack: 2.4, dark: 170, bright: 1500, bass: 0.13,
    voice: "bell", level: 0.05, phrases: [[_, _, _, 1, _, _, 0, _], [_, _, 2, _, _, _, _, 1]],
    drum: [0, 1], drumLevel: 0.2,
    steps: [50, 53, 57, 62, 65, 69, 74, 77], hall: 0.9,
  },
  camp: {
    bar: 3.6, beats: 8,
    chords: [
      { bass: 41, pad: [57, 60, 65], tune: [53, 57, 60, 65, 69, 72] },
      { bass: 36, pad: [55, 60, 64], tune: [48, 55, 60, 64, 67, 72] },
      { bass: 38, pad: [57, 62, 65], tune: [50, 57, 62, 65, 69, 74] },
      { bass: 34, pad: [58, 62, 65], tune: [46, 53, 62, 65, 70, 74] },
    ],
    pad: 0.012, padWave: "triangle", attack: 0.9, dark: 700, bright: 1800, bass: 0.07,
    voice: "string", level: 0.17, phrases: [[0, 2, 3, 2, 4, 2, 3, 2], [0, 2, 3, 5, 4, 3, 2, 3]],
    drum: [], drumLevel: 0,
    steps: [65, 67, 69, 72, 74, 77, 79, 81], hall: 0.3,
  },
  crystal: {
    bar: 4.8, beats: 16,
    chords: [
      { bass: 0, pad: [72, 76, 79], tune: [72, 76, 79, 84, 86, 91] },
      { bass: 0, pad: [69, 74, 77], tune: [74, 77, 81, 84, 89, 93] },
    ],
    pad: 0.017, padWave: "sine", attack: 1.6, dark: 2200, bright: 6000, bass: 0,
    voice: "celesta", level: 0.105,
    phrases: [[0, _, 2, 3, _, 5, 4, _, 3, _, 1, 2, _, 4, 3, _], [5, _, 4, 3, _, 2, 3, _, 1, _, 2, 4, _, 3, 0, _]],
    drum: [], drumLevel: 0,
    steps: [79, 81, 84, 86, 88, 91, 93, 96], hall: 1,
  },
  ruins: {
    bar: 7.2, beats: 8,
    chords: [
      { bass: 33, pad: [45, 52, 57, 60], tune: [57, 60, 62, 64, 67] },
      { bass: 29, pad: [41, 48, 57, 60], tune: [57, 60, 64, 65, 69] },
    ],
    pad: 0.042, padWave: "sawtooth", attack: 2, dark: 320, bright: 900, bass: 0.1,
    voice: "flute", level: 0.085, phrases: [[_, 3, _, 2, _, 1, 0, _], [_, 4, _, 2, _, 1, _, 0]],
    drum: [0, 5], drumLevel: 0.34,
    steps: [57, 60, 62, 64, 67, 69, 72, 76], hall: 0.8,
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
  /** Bölüm içindeki ilerleme (0–1) */
  intensity(value: number, at: number): void;
  /** Kaydırmayla geçilen basamağın notası (0–7) */
  step(index: number, at: number): void;
};

export function createLayer(ctx: BaseAudioContext, dry: AudioNode, hall: AudioNode, region: Region): Layer {
  const mix = MIXES[region];
  const beat = mix.bar / mix.beats;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const wet = ctx.createGain();
  wet.gain.value = mix.hall;
  gain.connect(dry);
  gain.connect(wet).connect(hall);

  // Akorlar bu süzgeçten geçer; bölümde ilerledikçe açılır
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.8;
  filter.frequency.value = mix.dark;
  filter.connect(gain);
  const lead = ctx.createGain();
  lead.gain.value = 0.6;
  lead.connect(gain);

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
  const swell = (start: number, peak: number, attack: number, hold: number, release: number, target: AudioNode) => {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0, start);
    node.gain.linearRampToValueAtTime(peak, start + attack);
    node.gain.setValueAtTime(peak, start + attack + hold);
    node.gain.setTargetAtTime(0, start + attack + hold, release / 4);
    node.connect(target);
    return node;
  };

  const chord = (index: number, start: number, end: number) => {
    const { bass, pad } = mix.chords[index % mix.chords.length];
    const attack = Math.min(mix.attack, (end - start) / 2);
    const hold = Math.max(0, end - start - attack);
    const release = mix.attack * 1.3;
    const stop = end + release * 1.5;
    pad.forEach((note, voice) => {
      const side = ctx.createStereoPanner();
      side.pan.value = pad.length > 1 ? (voice / (pad.length - 1) - 0.5) * 1.2 : 0;
      side.connect(filter);
      const body = swell(start, mix.pad, attack, hold, release, side);
      tone(mix.padWave, hertz(note), start, stop, body, -6);
      tone(mix.padWave, hertz(note), start, stop, body, 6);
    });
    if (mix.bass) {
      const low = swell(start, mix.bass, attack * 0.5, hold, release, gain);
      tone("sine", hertz(bass), start, stop, low);
      // Küçük hoparlörlerde de duyulsun diye bir oktav üstü
      tone("sine", hertz(bass + 12), start, stop, swell(start, mix.bass * 0.5, attack * 0.5, hold, release, gain));
    }
  };

  const play = (note: number, at: number, level: number, pan: number, target: AudioNode) => {
    const frequency = hertz(note);
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    side.connect(target);
    const strike = (ratio: number, amount: number, length: number, type: OscillatorType = "sine") => {
      const node = ctx.createGain();
      node.gain.setValueAtTime(0, at);
      node.gain.linearRampToValueAtTime(level * amount, at + 0.006);
      node.gain.exponentialRampToValueAtTime(0.00005, at + length);
      node.connect(side);
      tone(type, frequency * ratio, at, at + length, node);
    };
    if (mix.voice === "string") {
      strike(1, 0.75, 1.6, "triangle");
      strike(2, 0.3, 0.9);
      strike(3, 0.16, 0.5);
      strike(4, 0.08, 0.25);
    } else if (mix.voice === "bell") {
      strike(1, 1, 5);
      strike(2, 0.35, 3);
      strike(2.76, 0.14, 1.6);
    } else if (mix.voice === "celesta") {
      strike(1, 1, 1.5);
      strike(2, 0.28, 0.8);
      strike(4, 0.12, 0.35);
    } else {
      const breath = swell(at, level, 0.22, 0.7, 1.3, side);
      const vibrato = ctx.createGain();
      vibrato.gain.setValueAtTime(0, at);
      vibrato.gain.linearRampToValueAtTime(9, at + 1);
      tone("sine", 4.8, at, at + 2.6, vibrato);
      for (const [ratio, amount] of [[1, 1], [2, 0.25], [3, 0.08]]) {
        const partial = ctx.createGain();
        partial.gain.value = amount;
        partial.connect(breath);
        vibrato.connect(tone("sine", frequency * ratio, at, at + 2.6, partial).detune);
      }
    }
  };

  const drum = (at: number, soft: boolean) => {
    const level = mix.drumLevel * (soft ? 0.55 : 1);
    const node = ctx.createGain();
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(level, at + 0.012);
    node.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
    node.connect(gain);
    const skin = tone("sine", 95, at, at + 0.9, node);
    skin.frequency.setValueAtTime(120, at);
    skin.frequency.exponentialRampToValueAtTime(52, at + 0.18);
  };

  let first = true;
  return {
    gain,
    schedule(from, to) {
      // Bölüme akorun ortasında girilirse kalan süre için hemen başlat
      if (first && from % mix.bar > 0) {
        const index = Math.floor(from / mix.bar);
        chord(index, from, (index + 1) * mix.bar);
      }
      first = false;
      for (let index = Math.ceil(from / mix.bar); index * mix.bar < to; index++) chord(index, index * mix.bar, (index + 1) * mix.bar);
      for (let count = Math.ceil(from / beat); count * beat < to; count++) {
        const bar = Math.floor(count / mix.beats);
        const place = count % mix.beats;
        const at = count * beat;
        if (mix.drum.includes(place)) drum(at, place !== mix.drum[0]);
        const note = mix.phrases[bar % mix.phrases.length][place];
        if (note === null) continue;
        play(mix.chords[bar % mix.chords.length].tune[note], at + vary(count) * 0.02,
          mix.level * (0.7 + vary(count + 3) * 0.3), vary(count + 7) - 0.5, lead);
      }
    },
    intensity(value, at) {
      filter.frequency.setTargetAtTime(mix.dark * (mix.bright / mix.dark) ** value, at, 0.25);
      lead.gain.setTargetAtTime(0.6 + value * 0.5, at, 0.25);
    },
    step(index, at) {
      play(mix.steps[index], at, mix.level * 1.15, index / (STEPS - 1) - 0.5, gain);
    },
  };
}
