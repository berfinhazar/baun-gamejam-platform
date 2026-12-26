"use client";

/**
 * "Oyun vitrini" · pin'li bölümde dikey scroll → yatay kart hareketi.
 *
 * - ScrollTrigger scrub: kartlar sağa/sola kayar, aktif kart vurgulanır.
 * - Scroll hızına bağlı hafif skew; kart içinde katmanlı parallax.
 * - İlerleme çubuğu, ok butonları ve klavye erişimi çalışır.
 * - Mobil / reduced-motion: yerel yatay scroll-snap (mevcut davranış korunur).
 */

import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from "react";

type RailEnv = {
  desktop: boolean;
  travel: number;
  cardStep: number;
  trigger?: { start: number; end: number; progress: number };
  setProgress: (p: number) => void;
};

export function ProjectRail({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const frame = useRef(0);
  const velocity = useRef(0);
  const env = useRef<RailEnv>({ desktop: false, travel: 0, cardStep: 0, setProgress: () => {} });

  // --- Mobil / fallback: yerel yatay kaydırma -----------------------------
  function stop() {
    velocity.current = 0;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  }

  function tick() {
    const track = rail.current;
    if (!track || !velocity.current) return stop();
    const edge = track.scrollWidth - track.clientWidth;
    if (
      (velocity.current < 0 && track.scrollLeft <= 0) ||
      (velocity.current > 0 && track.scrollLeft >= edge - 1)
    ) {
      return stop();
    }
    track.scrollLeft += velocity.current;
    frame.current = requestAnimationFrame(tick);
  }

  function pointerMove(event: PointerEvent<HTMLUListElement>) {
    if (env.current.desktop) return;
    if (event.pointerType !== "mouse") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - bounds.left) / bounds.width;
    velocity.current =
      ratio < 0.2 ? (-18 * (0.2 - ratio)) / 0.2 : ratio > 0.8 ? (18 * (ratio - 0.8)) / 0.2 : 0;
    if (!velocity.current) stop();
    else if (!frame.current) frame.current = requestAnimationFrame(tick);
  }

  const move = useCallback((direction: number) => {
    const track = rail.current;
    const section = stage.current;
    if (!track) return;

    if (env.current.desktop && section && env.current.trigger) {
      // Pin'li modda ok/klavye bir kartlık scroll ilerlemesi yapar
      const { start, end, progress } = env.current.trigger;
      const ratio = Math.min(1, Math.max(0, progress + (direction * env.current.cardStep) / env.current.travel));
      const targetY = start + ratio * (end - start);
      window.scrollTo({ top: targetY, behavior: "smooth" });
      return;
    }

    stop();
    track.scrollBy({
      left: direction * track.clientWidth * 0.65,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, []);

  // --- Masaüstü: pin + yatay scrub --------------------------------------
  useEffect(() => {
    const track = rail.current;
    const section = stage.current;
    if (!track || !section) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (matchMedia("(max-width: 900px)").matches) return;

    let cleanup = () => {};
    let cancelled = false;

    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      gsap.registerPlugin(ScrollTrigger);
      if (cancelled) return;

      const ctx = gsap.context(() => {
        const list = track;
        const items = [...list.children] as HTMLElement[];
        if (items.length < 2 || list.scrollWidth <= list.clientWidth) return;

        const fill = section.querySelector<HTMLElement>(".world-rail-progress-fill");
        const firstCard = items[0];
        list.dataset.desktopRail = "true";

        // Kart genişliği + boşluk: bir kartlık adım
        const measure = () => {
          const cardWidth = firstCard?.offsetWidth ?? 1;
          const gap = parseFloat(getComputedStyle(list).columnGap || "16") || 16;
          const step = cardWidth + gap;
          const travel = Math.max(0, list.scrollWidth - list.clientWidth);
          env.current = {
            ...env.current,
            desktop: travel > 0,
            travel,
            cardStep: step,
          };
          return travel;
        };

        measure();

        const tween = gsap.to(list, {
          scrollLeft: () => measure(),
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: () => `+=${measure() + window.innerHeight * 0.5}`,
            scrub: 0.55,
            pin: true,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onRefresh: (self) => {
              env.current.trigger = {
                start: self.start,
                end: self.end,
                progress: self.progress,
              };
            },
            onUpdate: (self) => {
              env.current.trigger = {
                start: self.start,
                end: self.end,
                progress: self.progress,
              };
              if (fill) fill.style.transform = `scaleX(${self.progress.toFixed(4)})`;
              const active = Math.round(self.progress * (items.length - 1));
              items.forEach((item, index) => {
                item.dataset.active = index === active ? "true" : "false";
              });
            },
          },
        });

        // Kart içi parallax: aktif karttaki görsel katman ters yönde akar
        items.forEach((item) => {
          const art = item.querySelector<HTMLElement>(".world-project-art");
          if (!art) return;
          gsap.fromTo(
            art,
            { xPercent: -8 },
            {
              xPercent: 8,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top top",
                end: () => `+=${measure() + window.innerHeight * 0.5}`,
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        });

        // Scroll hızına bağlı hafif skew
        let skew = 0;
        let lastY = window.scrollY;
        const applySkew = () => {
          const y = window.scrollY;
          const diff = y - lastY;
          lastY = y;
          const wanted = Math.max(-5, Math.min(5, diff * 0.32));
          skew += (wanted - skew) * 0.14;
          list.style.setProperty("--rail-skew", `${skew.toFixed(2)}deg`);
        };
        gsap.ticker.add(applySkew);

        // ScrollTrigger.refresh sonrası temizlikte kullanılacak
        (section as unknown as { __railCleanup?: () => void }).__railCleanup = () => {
          gsap.ticker.remove(applySkew);
        };

        void tween;
      }, section);

      cleanup = () => {
        (section as unknown as { __railCleanup?: () => void }).__railCleanup?.();
        ctx.revert();
        delete track.dataset.desktopRail;
        track.style.removeProperty("--rail-skew");
        env.current = { ...env.current, desktop: false, travel: 0, cardStep: 0 };
      };

      ScrollTrigger.refresh();
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return (
    <div ref={stage} className="world-rail-stage">
      <div className="world-rail">
        <div className="world-rail-progress" aria-hidden="true">
          <span className="world-rail-progress-fill" />
        </div>
        <div className="world-rail-controls" aria-label="Oyun vitrini kaydırma">
          <button type="button" onClick={() => move(-1)} aria-label="Sola kaydır">
            ←
          </button>
          <button type="button" onClick={() => move(1)} aria-label="Sağa kaydır">
            →
          </button>
        </div>
        <ul
          ref={rail}
          className="world-projects"
          aria-label="Yayımlanan oyunlar"
          onPointerMove={pointerMove}
          onPointerLeave={stop}
          onBlur={stop}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              move(event.key === "ArrowRight" ? 1 : -1);
            }
          }}
        >
          {children}
        </ul>
      </div>
    </div>
  );
}
