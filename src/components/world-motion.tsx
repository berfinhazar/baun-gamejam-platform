"use client";

import { useEffect } from "react";

export function WorldMotion() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    const scene = document.querySelector<HTMLElement>("[data-scroll-scene]");
    if (!scene) return;

    let frame = 0;
    const draw = () => {
      frame = 0;
      if (reduce.matches) return;
      const rect = scene.getBoundingClientRect();
      const range = Math.max(1, scene.offsetHeight - window.innerHeight);
      scene.style.setProperty("--travel", String(Math.min(1, Math.max(0, -rect.top / range))));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
    const move = (event: PointerEvent) => {
      if (reduce.matches || !fine.matches || event.pointerType !== "mouse") return;
      const card = (event.target as Element).closest<HTMLElement>("[data-project-card]");
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--x", String((event.clientX - rect.left) / rect.width - 0.5));
      card.style.setProperty("--y", String((event.clientY - rect.top) / rect.height - 0.5));
    };
    const cards = [...document.querySelectorAll<HTMLElement>("[data-project-card]")];
    const reset = (event: Event) => {
      const card = event.currentTarget as HTMLElement;
      card.style.removeProperty("--x");
      card.style.removeProperty("--y");
    };
    cards.forEach((card) => card.addEventListener("pointerleave", reset));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("pointermove", move, { passive: true });
    reduce.addEventListener("change", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("pointermove", move);
      reduce.removeEventListener("change", schedule);
      cards.forEach((card) => card.removeEventListener("pointerleave", reset));
    };
  }, []);
  return null;
}
