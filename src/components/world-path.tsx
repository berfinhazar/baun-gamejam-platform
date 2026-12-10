"use client";

/**
 * "Oyuna giden yol" · level haritası.
 *
 * - Başlık kelime kelime reveal; "yol" kelimesi amber→mor gradyanlı.
 * - Kartlar asimetrik/kademeli yerleşimde; aralarındaki SVG yol scroll ile
 *   çizilir (pathLength üzerinden stroke-dashoffset).
 * - Kristal/cam yüzey + grain, hover'da 3D tilt ve katmanlı parallax.
 * - Mobilde dikey akış, tilt ve pin yok. Reduced-motion'da statik.
 *
 * Metinler eskisiyle birebir aynıdır.
 */

import { useEffect, useRef } from "react";
import { IconLearn, IconPublish, IconTeam } from "./path-icons";

const STAGES = [
  {
    level: "01",
    title: "Öğren",
    copy: "Eğitim oturumlarında oyun geliştirme pratiği kazan.",
    Icon: IconLearn,
  },
  {
    level: "02",
    title: "Ekip kur",
    copy: "Takımınla fikrini seç, prototipini geliştir.",
    Icon: IconTeam,
  },
  {
    level: "03",
    title: "Oyunu yayınla",
    copy: "Teslimini tamamla ve oyununu toplulukla paylaş.",
    Icon: IconPublish,
  },
] as const;

export function WorldPath({ children }: { children?: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = root.current;
    if (!node) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarse = window.matchMedia("(max-width: 720px), (pointer: coarse)");

    let cleanup = () => {};

    (async () => {
      const { gsap } = await import("gsap");
      const { ScrollTrigger } = await import("gsap/ScrollTrigger");
      gsap.registerPlugin(ScrollTrigger);

      const ctx = gsap.context(() => {
        const path = node.querySelector<SVGPathElement>(".world-path-line");
        if (path) {
          const length = path.getTotalLength();
          path.style.strokeDasharray = `${length}`;
          path.style.strokeDashoffset = `${length}`;
          if (!reduce.matches) {
            gsap.to(path, {
              strokeDashoffset: 0,
              ease: "none",
              scrollTrigger: {
                trigger: node,
                start: "top 72%",
                end: "bottom 58%",
                scrub: true,
              },
            });
          } else {
            path.style.strokeDashoffset = "0";
          }
        }

        const words = [...node.querySelectorAll<HTMLElement>("[data-word]")];
        const cards = [...node.querySelectorAll<HTMLElement>("[data-level-card]")];

        // Gizli başlangıç CSS ile verilir; GSAP bitirince inline stil temizlenir.
        // Böylece JS/ScrollTrigger aksarsa içerik görünür kalır.
        if (!reduce.matches) {
          gsap.fromTo(
            words,
            { yPercent: 118, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              duration: 0.85,
              stagger: 0.045,
              ease: "power3.out",
              clearProps: "opacity,transform",
              scrollTrigger: { trigger: node, start: "top 84%", once: true },
            },
          );

          cards.forEach((card, index) => {
            gsap.fromTo(
              card,
              { y: 56 + index * 14, opacity: 0, rotate: index === 1 ? 0 : index === 0 ? -1.6 : 1.6 },
              {
                y: 0,
                opacity: 1,
                rotate: 0,
                duration: 0.9,
                ease: "power3.out",
                clearProps: "opacity,transform",
                scrollTrigger: { trigger: card, start: "top 95%", once: true },
              },
            );

            // Katmanlı parallax: kartın iç katmanları farklı hızda akar
            const inner = card.querySelector<HTMLElement>(".level-card-inner");
            if (!inner) return;
            gsap.to(inner, {
              yPercent: -7 - index * 2,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.6,
              },
            });
          });
        }
      }, node);

      cleanup = () => ctx.revert();
    })();

    // 3D tilt — yalnızca fareli, reduced-motion kapalı ve geniş ekranda
    const cards = [...node.querySelectorAll<HTMLElement>("[data-level-card]")];
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || reduce.matches || coarse.matches) return;
      const card = (event.target as Element | null)?.closest<HTMLElement>("[data-level-card]");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.setProperty("--tilt-x", `${(-y * 9).toFixed(2)}deg`);
      card.style.setProperty("--tilt-y", `${(x * 11).toFixed(2)}deg`);
      card.style.setProperty("--glow-x", `${((x + 0.5) * 100).toFixed(1)}%`);
      card.style.setProperty("--glow-y", `${((y + 0.5) * 100).toFixed(1)}%`);
    };
    const onLeave = (event: PointerEvent) => {
      const card = (event.target as Element | null)?.closest<HTMLElement>("[data-level-card]");
      if (!card) return;
      card.style.removeProperty("--tilt-x");
      card.style.removeProperty("--tilt-y");
    };
    node.addEventListener("pointermove", onMove, { passive: true });
    node.addEventListener("pointerout", onLeave, { passive: true });

    return () => {
      cleanup();
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerout", onLeave);
    };
  }, []);

  return (
    <div ref={root} className="world-path">
      <div className="world-path-head">
        <h2 className="world-path-title">
          {"Oyuna giden yol.".split(" ").map((word, index) => (
            <span className="world-path-word" key={`${word}-${index}`}>
              <span
                data-word
                className={word === "yol." ? "world-path-word-glow" : undefined}
              >
                {word}
              </span>
            </span>
          ))}
        </h2>
        {children}
      </div>

      <ol className="world-levels">
        <svg
          className="world-path-svg"
          viewBox="0 0 1200 640"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            className="world-path-line"
            d="M150 138 C 330 138 350 300 560 300 S 860 190 1060 300"
            fill="none"
            stroke="url(#worldPathGradient)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="worldPathGradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffd191" stopOpacity=".25" />
              <stop offset="45%" stopColor="#ffd191" stopOpacity=".9" />
              <stop offset="100%" stopColor="#c9aaff" stopOpacity=".85" />
            </linearGradient>
          </defs>
        </svg>

        {STAGES.map(({ level, title, copy, Icon }) => (
          <li key={level} data-level-card className="world-level" data-level={level}>
            <div className="level-card-inner">
              <span className="level-card-grain" aria-hidden="true" />
              <span className="level-card-sheen" aria-hidden="true" />
              <div className="level-card-top">
                <span className="level-card-index">Level {level}</span>
                <span className="level-card-icon">
                  <Icon />
                </span>
              </div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
