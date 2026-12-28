/** Navbarın alt kenarındaki basamaklı yol: [başlangıç (0–1), derinlik (px)]. */
export const trailHeight = 14;
export const trailSteps: readonly (readonly [number, number])[] = [
  [0, 2], [0.05, 7], [0.09, 4], [0.16, 10], [0.2, 6], [0.27, 2], [0.33, 5], [0.38, 11],
  [0.42, 7], [0.49, 3], [0.55, 8], [0.6, 5], [0.66, 12], [0.7, 8], [0.76, 3], [0.82, 6],
  [0.87, 11], [0.91, 7], [0.96, 3],
];

export type TrailStop = { scroll: number; x: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function trailDepth(x: number) {
  let depth = trailSteps[0][1];
  for (const [start, value] of trailSteps) if (x >= start) depth = value;
  return depth;
}

/** 1000 birim genişliğindeki viewBox için kenar çizgisi. */
export function trailLine() {
  return trailSteps.map(([start, depth], index) => {
    const end = trailSteps[index + 1]?.[0] ?? 1;
    return `${index ? "V" : "M0 "}${depth}H${Math.round(end * 1000)}`;
  }).join("");
}

/**
 * Işığın yatay konumu (0–1). Duraklar bölümlerin kaydırma konumunu menüdeki
 * bağlantının konumuyla eşler; ışık bölüme gelindiğinde bağlantısının altındadır.
 */
export function trailPosition(scroll: number, max: number, stops: readonly TrailStop[] = []) {
  if (max <= 0) return 0;
  const points: TrailStop[] = [{ scroll: 0, x: 0 }];
  for (const stop of stops) {
    const last = points[points.length - 1];
    if (stop.scroll > last.scroll && stop.scroll < max && stop.x > last.x) points.push(stop);
  }
  points.push({ scroll: max, x: 1 });
  const at = clamp(scroll, 0, max);
  const next = Math.max(1, points.findIndex((point) => point.scroll >= at));
  const from = points[next - 1];
  const to = points[next];
  return from.x + (to.x - from.x) * ((at - from.scroll) / (to.scroll - from.scroll));
}
