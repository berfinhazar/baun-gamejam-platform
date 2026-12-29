/**
 * Girdaptan "Oyuna giden yol"a geçiş.
 *
 * Kaydırdıkça girdabın içine girilir. En derine varınca hareket tersine döner:
 * girdap geri açılır ve başlıktaki "O" harfinin boş içinden çıkılır. Harf önce
 * ekrandan büyüktür, uzaklaştıkça ortada bütünüyle görünür, girdap içinde kalır.
 * Sola, başlıktaki yerine kayarken yazının kalanı da harfin içinden çıkar.
 *
 * Hareket eden başlık sahnenin içindeki bir kopyadır ve asıl başlığın sahne
 * sonundaki yerine göre ölçülür. Kaydırma sahne sonuna gelince kopya gizlenir,
 * aynı yerde duran asıl başlık görünür.
 */

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, at: number) => from + (to - from) * at;
export function ease(value: number, start: number, end: number) {
  const at = clamp((value - start) / (end - start));
  return at * at * (3 - 2 * at);
}

/** Girdabın en derin noktası, harfin ortada bütünüyle göründüğü ve yerine oturduğu an */
const TURN = 0.58;
const WHOLE = 0.79;
const SETTLED = 0.89;
/** Harf küçülmesini bitirmeden kaymaya başlar, ortada beklemez. */
const SLIDE = 0.75;
/** Geri çıkarken hafif sahne bu ilerlemeye kadar açılır; açılış ekranına dönmez. */
const BACK = 0.35;

export type Vortex = {
  /** Girdabın ilerlemesi: 0 açılış ekranı, 1 en derin nokta */
  at: number;
  /** O ana kadar varılan en derin nokta; merkezi ekranın ortasında tutar */
  deepest: number;
  /** Girdaptan geri çıkış (0–1); halkalar bununla merkeze doğru uzaklaşır */
  back: number;
};

export function vortexAt(progress: number): Vortex {
  const deepest = clamp(progress / TURN);
  return { at: progress <= TURN ? deepest : mix(1, BACK, ease(progress, TURN, SETTLED)), deepest, back: clamp((progress - TURN) / (SETTLED - TURN)) };
}

export type Handoff = {
  /** Harfin içinden çıkış ve başlıktaki yerine kayış (0–1) */
  out: number; settle: number;
};

export function handoffAt(progress: number): Handoff {
  const at = clamp((progress - TURN) / (WHOLE - TURN));
  return { out: 1 - (1 - at) ** 1.6, settle: ease(progress, SLIDE, SETTLED) };
}

/** Kalın "O"nun iç boşluğu ve çizgisinin ortası, harfin dış ölçüsüne oranla */
const INSIDE = { x: 0.38, y: 0.5 };
const STROKE = { x: 0.68, y: 0.76 };

export function createHandoff(section: HTMLElement) {
  const stage = section.querySelector<HTMLElement>(".world-scene");
  const copy = section.querySelector<HTMLElement>("[data-title-flight]");
  const others = copy ? [...copy.querySelectorAll<HTMLElement>("[data-from-letter]")] : [];
  const letter = copy?.querySelector<HTMLElement>(".world-path-o");
  const path = document.querySelector<HTMLElement>(".world-path");
  const title = path?.querySelector<HTMLElement>(".world-path-title");
  const page = section.parentElement;
  const pen = document.createElement("canvas").getContext("2d");
  if (!stage || !copy || !letter || !path || !title || !page || !pen) return null;
  /** Harfin sahne sonundaki merkezi ve dış yarıçapları */
  let rest = { x: 0, y: 0, rx: 1, ry: 1 };
  let last = -1;

  const measure = () => {
    const range = section.offsetHeight - stage.offsetHeight;
    const from = title.getBoundingClientRect();
    const scene = section.getBoundingClientRect();
    const left = from.left - scene.left;
    const top = from.top - scene.top - range;
    copy.style.left = `${left}px`;
    copy.style.top = `${top}px`;
    copy.style.width = `${from.width}px`;
    // Yazı tipi cihaza göre değişir; harfin gerçek sınırları tuvalde ölçülür
    const font = getComputedStyle(letter);
    pen.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    const ink = pen.measureText("O");
    const above = ink.actualBoundingBoxAscent;
    const below = ink.actualBoundingBoxDescent;
    const baseline = letter.offsetTop + (letter.offsetHeight + ink.fontBoundingBoxAscent - ink.fontBoundingBoxDescent) / 2;
    const x = letter.offsetLeft + parseFloat(font.paddingLeft) + (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2;
    const y = baseline + (below - above) / 2;
    copy.style.transformOrigin = `${x}px ${y}px`;
    // Öteki harfler "O"nun merkezinden büyüyerek çıkar
    for (const part of others) part.style.transformOrigin = `${x - part.offsetLeft}px ${y - part.offsetTop}px`;
    rest = {
      x: left + x, y: top + y,
      rx: Math.max(1, (ink.actualBoundingBoxRight + ink.actualBoundingBoxLeft) / 2),
      ry: Math.max(1, (above + below) / 2),
    };
    if (last >= 0) paint(last);
  };

  const paint = (progress: number) => {
    last = progress;
    const landed = progress >= 1;
    const started = progress > TURN;
    const { out, settle } = handoffAt(progress);
    path.style.setProperty("--path-title", landed ? "1" : "0");
    page.style.setProperty("--path-rest", String(ease(progress, 0.86, 0.98)));
    copy.style.visibility = started && !landed ? "visible" : "hidden";

    const width = stage.clientWidth;
    const height = stage.clientHeight;
    // İlk boyda ekranın köşeleri bile harfin iç boşluğunda kalır
    const first = Math.hypot(width / 2 / (rest.rx * INSIDE.x), height / 2 / (rest.ry * INSIDE.y));
    const whole = Math.min((height * 0.27) / rest.ry, (width * 0.34) / rest.rx);
    // Sabit hızla uzaklaşan bir harf ekranda üstel küçülür
    const scale = first ** (1 - out) * whole ** (out * (1 - settle));
    const x = mix(width / 2, rest.x, settle);
    const y = mix(height / 2, rest.y, settle);
    copy.style.transform = `translate(${x - rest.x}px, ${y - rest.y}px) scale(${scale})`;
    copy.style.setProperty("--tint", String(1 - ease(settle, 0.3, 1)));
    copy.style.setProperty("--with-letter", String(ease(settle, 0, 0.6)));

    // Zemin harfin çizgisinin altından başlar, içinde girdap görünür
    const rx = rest.rx * STROKE.x * scale;
    const ry = rest.ry * STROKE.y * scale;
    const view = started ? Math.min(1, 1.1 * Math.max((2 * rx) / width, (2 * ry) / height)) : 1;
    const set = (name: string, value: string) => stage.style.setProperty(name, value);
    set("--ground", String(ease(progress, TURN, TURN + 0.03)));
    set("--hole-x", `${x}px`);
    set("--hole-y", `${y}px`);
    set("--hole-rx", `${rx}px`);
    set("--hole-ry", `${ry}px`);
    set("--hole-fill", String(ease(settle, 0.45, 1)));
    // Girdap harfin içinde kalacak kadar küçülür ve onunla birlikte kayar
    set("--view", String(view));
    set("--view-x", `${x - width / 2}px`);
    set("--view-y", `${y - height / 2}px`);
  };

  const size = new ResizeObserver(measure);
  size.observe(title);
  size.observe(stage);
  measure();

  return {
    paint(progress: number) { if (progress !== last) paint(progress); },
    destroy() {
      size.disconnect();
      copy.style.visibility = "hidden";
      path.style.removeProperty("--path-title");
      page.style.removeProperty("--path-rest");
      for (const name of [...stage.style]) if (/^--(ground|hole|view)/.test(name)) stage.style.removeProperty(name);
    },
  };
}
