/**
 * Kaydırma sesleri. Sayfa dururken sessizdir; her bölümün kendi sazı ve dizisi vardır:
 *   portal   ağır, uzak çanlar
 *   camp     sıcak tel sesleri
 *   crystal  tiz, parlak çanlar
 *   ruins    yumuşak flüt
 * Notalar sayfa boyunca dizilidir: aşağı indikçe ezgi yükselip alçalır, geri çıkınca tersten çalar.
 * Bütün diziler aynı ses ailesindendir, bölüm geçişinde birbirine çarpmaz.
 * Ses dosyası yoktur, her şey Web Audio ile üretilir.
 */
export type Region = "portal" | "camp" | "crystal" | "ruins";

/** Titreşimler: [frekans katı, şiddet, süre (sn)] */
type Voice = { partials: readonly (readonly [number, number, number])[]; wave: OscillatorType; attack: number };
type Mix = { voice: Voice; level: number; hall: number; scale: readonly number[] };

const MIXES: Record<Region, Mix> = {
  portal: {
    voice: { partials: [[1, 1, 1.8], [2, 0.4, 1.2], [2.76, 0.16, 0.7]], wave: "sine", attack: 0.006 },
    level: 0.16, hall: 0.6, scale: [50, 57, 62, 65, 69, 74, 77, 81],
  },
  camp: {
    voice: { partials: [[1, 0.8, 1.1], [2, 0.3, 0.7], [3, 0.16, 0.4], [4, 0.08, 0.2]], wave: "triangle", attack: 0.004 },
    level: 0.2, hall: 0.25, scale: [53, 57, 60, 62, 65, 67, 69, 72],
  },
  crystal: {
    voice: { partials: [[1, 1, 1], [2, 0.28, 0.6], [4, 0.12, 0.25]], wave: "sine", attack: 0.003 },
    level: 0.11, hall: 0.7, scale: [76, 79, 81, 84, 86, 88, 91, 96],
  },
  ruins: {
    voice: { partials: [[1, 1, 1.3], [2, 0.25, 0.9], [3, 0.08, 0.6]], wave: "sine", attack: 0.07 },
    level: 0.15, hall: 0.6, scale: [57, 60, 62, 64, 67, 69, 72, 76],
  },
};

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Sayfadaki yere göre dizideki sıra: 0…7…0 diye gidip gelir. */
export function scaleIndex(place: number, length: number) {
  const span = 2 * (length - 1);
  const at = ((place % span) + span) % span;
  return at < length ? at : span - at;
}

/** Taş bir salonun kısa yankısı: sönümlenen, tizi azaltılmış stereo gürültü */
export function createHall(ctx: BaseAudioContext) {
  const length = Math.round(ctx.sampleRate * 1.5);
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

/** `place`: notanın sayfadaki sırası */
export function playNote(ctx: BaseAudioContext, dry: AudioNode, hall: AudioNode, region: Region, place: number, at: number) {
  const { voice, level, hall: echo, scale } = MIXES[region];
  const index = scaleIndex(place, scale.length);
  const frequency = hertz(scale[index]);
  const side = ctx.createStereoPanner();
  side.pan.value = index / (scale.length - 1) - 0.5;
  const wet = ctx.createGain();
  wet.gain.value = echo;
  side.connect(dry);
  side.connect(wet).connect(hall);
  for (const [ratio, amount, length] of voice.partials) {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(level * amount, at + voice.attack);
    node.gain.exponentialRampToValueAtTime(0.00005, at + length);
    node.connect(side);
    const oscillator = ctx.createOscillator();
    oscillator.type = voice.wave;
    oscillator.frequency.value = frequency * ratio;
    oscillator.connect(node);
    oscillator.start(at);
    oscillator.stop(at + length);
  }
}
