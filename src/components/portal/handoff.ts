/**
 * Girdabın içinden "Oyuna giden yol"a geçiş.
 *
 * Girdabın ortasındaki yuvarlak açılır ve kaydırdıkça ekranı aşana kadar büyür;
 * ziyaretçi içinden geçip öbür taraftaki bölüme çıkar. Başlık yuvarlağın
 * ortasında, uzakta belirir, onunla aynı hızda yaklaşır ve sola, yerine kayar.
 *
 * Yaklaşan başlık sahnenin içindeki bir kopyadır ve asıl başlığın sahne sonundaki
 * yerine göre ölçülür. Kaydırma sahne sonuna gelince kopya gizlenir, aynı yerde
 * duran asıl başlık görünür.
 */

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, at: number) => from + (to - from) * at;
export function ease(value: number, start: number, end: number) {
  const at = clamp((value - start) / (end - start));
  return at * at * (3 - 2 * at);
}

/** Girdap bu ilerlemede tamamlanır; yuvarlak ondan önce açılmaya başlar. */
const VORTEX_END = 0.82;
const OPEN_START = 0.46;
const OPEN_END = 0.86;
/** Yuvarlağın ilk göründüğü andaki boyu, son boyuna oranla */
const FAR = 0.03;

/** Sahne ilerlemesinden girdabın kendi ilerlemesi (0–1) */
export const vortexProgress = (progress: number) => clamp(progress / VORTEX_END);

export type Handoff = {
  /** Yuvarlağın boyu: 0 kapalı, 1 ekranın dışına taşmış */
  hole: number;
  /** Yuvarlağın ve başlığın belirmesi, başlığın yerine kayması (0–1) */
  rim: number; title: number; settle: number;
};

export function handoffAt(progress: number): Handoff {
  const at = clamp((progress - OPEN_START) / (OPEN_END - OPEN_START));
  return {
    // Sabit hızla yaklaşan bir açıklık ekranda üstel büyür
    hole: at === 0 ? 0 : FAR ** (1 - at),
    rim: ease(at, 0, 0.16),
    title: ease(at, 0.22, 0.5),
    settle: ease(progress, 0.82, 0.985),
  };
}

export function createHandoff(section: HTMLElement) {
  const stage = section.querySelector<HTMLElement>(".world-scene");
  const copy = section.querySelector<HTMLElement>("[data-title-flight]");
  const path = document.querySelector<HTMLElement>(".world-path");
  const title = path?.querySelector<HTMLElement>(".world-path-title");
  const page = section.parentElement;
  if (!stage || !copy || !path || !title || !page) return null;
  const words = [...copy.querySelectorAll<HTMLElement>(".world-path-word")];
  /** Yazının sahne sonundaki kutusu */
  let rest = { left: 0, top: 0, width: 1, height: 1 };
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
    // offset* değerleri transform'dan etkilenmez
    rest = {
      left, top, height: copy.offsetHeight,
      width: Math.max(1, ...words.map((word) => word.offsetLeft + word.offsetWidth)),
    };
    if (last >= 0) paint(last);
  };

  const paint = (progress: number) => {
    last = progress;
    const landed = progress >= 1;
    const { hole, rim, title: shown, settle } = handoffAt(progress);
    path.style.setProperty("--path-title", landed ? "1" : "0");
    page.style.setProperty("--path-rest", String(ease(progress, 0.9, 1)));

    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const reach = Math.hypot(width, height) * 0.56;
    stage.style.setProperty("--hole", `${hole * reach}px`);
    stage.style.setProperty("--hole-on", String(rim));
    stage.style.setProperty("--hole-turn", `${progress * 540}deg`);

    // Başlık yuvarlakla aynı oranda büyür, bu yüzden hep onun içinde kalır
    const near = Math.min(1.3, (width * 0.82) / rest.width);
    const scale = mix(near * hole, 1, settle);
    const x = mix(width / 2 - (rest.width * scale) / 2, rest.left, settle);
    const y = mix(height / 2 - (rest.height * scale) / 2, rest.top, settle);
    copy.style.visibility = landed || shown === 0 ? "hidden" : "visible";
    copy.style.opacity = String(shown);
    copy.style.transform = `translate(${x - rest.left}px, ${y - rest.top}px) scale(${scale})`;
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
      for (const name of ["--hole", "--hole-on", "--hole-turn"]) stage.style.removeProperty(name);
    },
  };
}
