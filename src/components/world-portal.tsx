"use client";

/**
 * Hero portal denetleyicisi.
 *
 * - SSR kapalı dinamik import; WebGL yok / reduced-motion / küçük ekranda
 *   ağır sahne hiç yüklenmez, CSS fallback devreye girer.
 * - GSAP ScrollTrigger + Lenis: pin'li hero'da scrub ilerlemesi (0–1) shader
 *   uniform'una aktarılır.
 * - Canvas görünmezken (IntersectionObserver + document.hidden) render durur.
 */

import { createHandoff, vortexAt } from "./portal/handoff";
import { WorldMotion } from "./world-motion";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const PortalScene = dynamic(() => import("./portal/portal-scene"), {
  ssr: false,
  loading: () => null,
});

function supportsWebgl2() {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function WorldPortal() {
  const progressRef = useRef(vortexAt(0));
  const pointerRef = useRef({ x: 0, y: 0 });
  const [mode, setMode] = useState<"css" | "webgl">("css");

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 720px), (pointer: coarse)");

    const decide = () => {
      setMode(reduce.matches || small.matches || !supportsWebgl2() ? "css" : "webgl");
    };
    decide();

    reduce.addEventListener("change", decide);
    small.addEventListener("change", decide);
    return () => {
      reduce.removeEventListener("change", decide);
      small.removeEventListener("change", decide);
    };
  }, []);

  useEffect(() => {
    if (mode !== "webgl") return;
    const section = document.querySelector<HTMLElement>("[data-portal-scene]");
    const stage = section?.querySelector<HTMLElement>(".world-scene");
    if (!section || !stage) return;

    let cleanup = () => {};
    let cancelled = false;

    (async () => {
      const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("lenis"),
      ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);

      const lenis = new Lenis({
        duration: 1.05,
        smoothWheel: true,
        wheelMultiplier: 1,
        touchMultiplier: 1.4,
        // Bölüm arama listesi ve metin kutuları kendi içinde kayabilsin
        allowNestedScroll: true,
      });
      lenis.on("scroll", ScrollTrigger.update);

      const raf = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);

      const state = { p: 0 };
      const handoff = createHandoff(section);

      const trigger = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: () => `+=${section.offsetHeight - stage.offsetHeight}`,
        invalidateOnRefresh: true,
        scrub: true,
        pin: stage,
        pinSpacing: false,
        anticipatePin: 1,
        onUpdate: (self) => {
          state.p = self.progress;
        },
      });

      state.p = trigger.progress;
      // Shader uniform'unu GSAP ticker'dan besle: Lenis ile senkron kalır
      const tick = () => {
        const vortex = vortexAt(state.p);
        progressRef.current = vortex;
        section.style.setProperty("--travel", String(state.p));
        section.style.setProperty(
          "--portal-copy",
          String(Math.max(0, 1 - Math.min(1, vortex.deepest / 0.32))),
        );
        handoff?.paint(state.p);
      };
      gsap.ticker.add(tick);

      const onPointer = (event: PointerEvent) => {
        if (event.pointerType !== "mouse") return;
        pointerRef.current.x = (event.clientX / window.innerWidth) * 2 - 1;
        pointerRef.current.y = (event.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      ScrollTrigger.refresh();

      cleanup = () => {
        window.removeEventListener("pointermove", onPointer);
        gsap.ticker.remove(tick);
        gsap.ticker.remove(raf);
        trigger.kill();
        handoff?.destroy();
        lenis.destroy();
      };
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [mode]);

  return (
    <>
      {mode === "css" && <WorldMotion />}
      {mode === "webgl" && (
        <PortalScene progressRef={progressRef} pointerRef={pointerRef} />
      )}
      <span className="world-portal-mode" data-portal-mode={mode} aria-hidden="true" />
    </>
  );
}
