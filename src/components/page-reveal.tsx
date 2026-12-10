"use client";

/**
 * Sayfa geçiş animasyonu.
 *
 * Her sayfanın ana bölümü yumuşak bir "portaldan çıkış" hissiyle açılır:
 * içerik hafif bulanık + ölçekli başlar, amber yansıma söner.
 * prefers-reduced-motion'da hiç animasyon yok.
 */

import { useEffect, useRef, type ReactNode } from "react";

export function PageReveal({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    (async () => {
      const { gsap } = await import("gsap");
      if (cancelled) return;
      const ctx = gsap.context(() => {
        gsap.fromTo(
          node,
          { opacity: 0, scale: 0.985, filter: "blur(10px)" },
          {
            opacity: 1,
            scale: 1,
            filter: "blur(0px)",
            duration: 0.62,
            ease: "power2.out",
            clearProps: "opacity,transform,filter",
          },
        );
        const sections = node.querySelectorAll<HTMLElement>("[data-reveal]");
        if (sections.length) {
          gsap.fromTo(
            sections,
            { opacity: 0, y: 26 },
            {
              opacity: 1,
              y: 0,
              duration: 0.7,
              stagger: 0.07,
              ease: "power3.out",
              clearProps: "opacity,transform",
            },
          );
        }
      }, node);
      return () => ctx.revert();
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return <div ref={host} className="world-page-inner">{children}</div>;
}
