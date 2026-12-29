/**
 * Girdaptan "Oyuna giden yol"a geçiş.
 *
 * Sabitlenen sahnenin son bölümünde girdabın merkezinden altın bir halka çıkar,
 * içinden sonraki bölümün zemini açılır. Halka küçülüp başlığın "O" harfi olur,
 * kalan harfler halkanın içinden çıkıp yerine oturur.
 *
 * Uçan başlık sahnenin içindeki bir kopyadır ve asıl başlığın sahne sonundaki
 * yerine göre ölçülür. Kaydırma sahne sonuna gelince kopya gizlenir, aynı yerde
 * duran asıl başlık görünür.
 */

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, at: number) => from + (to - from) * at;
export function ease(value: number, start: number, end: number) {
  const at = clamp((value - start) / (end - start));
  return at * at * (3 - 2 * at);
}

/**
 * Harfler halkadan bir şerit gibi, aralıkları bozulmadan çıkar. `offset` harfin
 * halkaya uzaklığı, `width` satırın son harfinin uzaklığı, `out` şeridin çıkan kısmı.
 */
export function ribbon(offset: number, width: number, out: number, fade: number) {
  return {
    offset: Math.max(0, offset - (1 - out) * width),
    shown: ease(out * (width + fade) - (width - offset), 0, fade),
  };
}

/** Girdap bu ilerlemede tamamlanır; geçiş ondan biraz önce başlar. */
const VORTEX_END = 0.7;
const START = 0.58;

/** Sahne ilerlemesinden girdabın kendi ilerlemesi (0–1) */
export const vortexProgress = (progress: number) => clamp(progress / VORTEX_END);

export type Handoff = {
  /** Halkanın büyümesi, başlıktaki yerine gidişi ve zeminin açılması (0–1) */
  grow: number; fly: number; open: number;
  /** Başlığın ilk ve (dar ekranda) sonraki satırlarının halkadan çıkışı (0–1) */
  lines: readonly [number, number];
};

export function handoffAt(progress: number): Handoff {
  const at = clamp((progress - START) / (1 - START));
  return {
    grow: ease(at, 0, 0.44),
    fly: ease(at, 0.48, 0.94),
    open: ease(at, 0.4, 0.76),
    lines: [ease(at, 0.54, 0.97), ease(at, 0.68, 1)],
  };
}

export function createHandoff(section: HTMLElement) {
  const stage = section.querySelector<HTMLElement>(".world-scene");
  const copy = section.querySelector<HTMLElement>("[data-title-flight]");
  const path = document.querySelector<HTMLElement>(".world-path");
  const title = path?.querySelector<HTMLElement>(".world-path-title");
  const page = section.parentElement;
  if (!stage || !copy || !path || !title || !page) return null;
  const glyphs = [...copy.querySelectorAll<HTMLElement>("[data-glyph]")];
  let rest: { x: number; y: number; width: number; height: number }[] = [];
  let last = -1;

  const measure = () => {
    const range = section.offsetHeight - stage.offsetHeight;
    const from = title.getBoundingClientRect();
    const scene = section.getBoundingClientRect();
    copy.style.left = `${from.left - scene.left}px`;
    copy.style.top = `${from.top - scene.top - range}px`;
    copy.style.width = `${from.width}px`;
    // offset* değerleri uçuş sırasındaki transform'dan etkilenmez
    rest = glyphs.map((glyph) => ({
      x: copy.offsetLeft + glyph.offsetLeft + glyph.offsetWidth / 2,
      y: copy.offsetTop + glyph.offsetTop + glyph.offsetHeight / 2,
      width: glyph.offsetWidth, height: glyph.offsetHeight,
    }));
    if (last >= 0) paint(last);
  };

  const paint = (progress: number) => {
    last = progress;
    const landed = progress >= 1;
    const { grow, fly, open, lines } = handoffAt(progress);
    path.style.setProperty("--path-title", landed ? "1" : "0");
    page.style.setProperty("--path-rest", String(ease(progress, 0.92, 1)));
    copy.style.visibility = landed || grow === 0 ? "hidden" : "visible";

    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const ring = rest[0];
    if (!ring) return;
    // Harfin büyük hâli yaklaşık 0,73 em boyundadır, kutusu 0,96 em
    const cap = ring.height * 0.76;
    const full = Math.min(height * 0.56, width * 0.7) / cap;
    const scale = mix(full * mix(0.03, 1, grow), 1, fly);
    const x = mix(width / 2, ring.x, fly);
    const y = mix(height / 2, ring.y, fly);
    // Halka daire olarak doğar, yerine otururken harfin kendi biçimini alır
    const round = mix(1.1, 1, fly);
    const radius = (cap * full * mix(0.03, 1, grow)) / 2;
    const reach = Math.hypot(width, height) * 0.62;
    stage.style.setProperty("--hole", `${grow === 0 ? 0 : mix(radius * 0.86, reach, open)}px`);
    stage.style.setProperty("--hole-edge", `${mix(radius * 0.12, reach * 0.18, open)}px`);
    stage.style.setProperty("--hole-on", grow === 0 ? "0" : "1");
    copy.style.setProperty("--glow", String(1 - ease(fly, 0.5, 1)));

    glyphs.forEach((glyph, index) => {
      const own = rest[index];
      if (index === 0) {
        glyph.style.opacity = String(ease(grow, 0, 0.12));
        glyph.style.transform = `translate(${x - own.x}px, ${y - own.y}px) scale(${scale * round}, ${scale})`;
        return;
      }
      const below = own.y - ring.y > ring.height / 2;
      const width = Math.max(...rest.filter(({ y: line }) => Math.abs(line - own.y) < 1).map(({ x: end }) => end - ring.x));
      const { offset, shown } = ribbon(own.x - ring.x, width, lines[below ? 1 : 0], ring.width * 0.55);
      const toX = x + offset * scale;
      const toY = y + (own.y - ring.y) * scale * shown;
      glyph.style.opacity = String(shown);
      glyph.style.transform = `translate(${toX - own.x}px, ${toY - own.y}px) scale(${scale * mix(0.35, 1, shown)})`;
    });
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
      for (const name of ["--hole", "--hole-edge", "--hole-on"]) stage.style.removeProperty(name);
    },
  };
}
