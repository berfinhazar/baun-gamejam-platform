"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

export function ProjectRail({ children }: { children: ReactNode }) {
  const rail = useRef<HTMLUListElement>(null);
  const frame = useRef(0);
  const velocity = useRef(0);

  function stop() {
    velocity.current = 0;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }

  function tick() {
    const track = rail.current;
    if (!track || !velocity.current) return stop();
    const edge = track.scrollWidth - track.clientWidth;
    if ((velocity.current < 0 && track.scrollLeft <= 0) || (velocity.current > 0 && track.scrollLeft >= edge - 1)) return stop();
    track.scrollLeft += velocity.current;
    frame.current = requestAnimationFrame(tick);
  }

  function pointerMove(event: PointerEvent<HTMLUListElement>) {
    if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - bounds.left) / bounds.width;
    velocity.current = ratio < .2 ? -18 * (.2 - ratio) / .2 : ratio > .8 ? 18 * (ratio - .8) / .2 : 0;
    if (!velocity.current) stop();
    else if (!frame.current) frame.current = requestAnimationFrame(tick);
  }

  function move(direction: number) {
    stop();
    const track = rail.current;
    if (!track) return;
    track.scrollBy({ left: direction * track.clientWidth * .65,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return <div className="world-rail">
    <div className="world-rail-controls" aria-label="Oyun vitrini kaydırma">
      <button type="button" onClick={() => move(-1)} aria-label="Sola kaydır">←</button>
      <button type="button" onClick={() => move(1)} aria-label="Sağa kaydır">→</button>
    </div>
    <ul ref={rail} className="world-projects" aria-label="Yayımlanan oyunlar" onPointerMove={pointerMove} onPointerLeave={stop}
      onBlur={stop} onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}>{children}</ul>
  </div>;
}
