"use client";

import { useEffect } from "react";
import { createHandoff, vortexAt } from "./portal/handoff";

function smoothProgress(progress: number, start: number, end: number) {
  const value = Math.min(1, Math.max(0, (progress - start) / (end - start)));
  return value * value * (3 - 2 * value);
}

export function WorldMotion() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(pointer: fine)");
    const scene = document.querySelector<HTMLElement>("[data-scroll-scene]");
    if (!scene) return;

    const portal = scene.matches("[data-portal-scene]");
    const stage = scene.querySelector<HTMLElement>(".world-scene");
    const handoff = portal ? createHandoff(scene) : null;
    const positionPortal = () => {
      if (!portal || !stage) return;
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const scale = Math.max(width / 1640, height / 923);
      const imageWidth = 1640 * scale;
      const imageHeight = 923 * scale;
      const x = Math.min(0, Math.max(width - imageWidth, width * .76 - imageWidth * .815));
      const portalX = x + imageWidth * .815;
      const portalY = (height - imageHeight) / 2 + imageHeight * .35;
      scene.style.setProperty("--portal-image-x", `${x}px`);
      scene.style.setProperty("--portal-x", `${portalX}px`);
      scene.style.setProperty("--portal-y", `${portalY}px`);
      scene.style.setProperty("--portal-shift-x", `${width / 2 - portalX}px`);
      scene.style.setProperty("--portal-shift-y", `${height / 2 - portalY}px`);
      scene.style.setProperty("--portal-diameter", `${imageWidth * .15}px`);
    };
    let frame = 0;
    const draw = () => {
      frame = 0;
      if (reduce.matches) {
        scene.style.setProperty("--travel", "0");
        return;
      }
      const rect = scene.getBoundingClientRect();
      const range = Math.max(1, scene.offsetHeight - (stage?.offsetHeight || window.innerHeight));
      const progress = Math.min(1, Math.max(0, -rect.top / range));
      scene.style.setProperty("--travel", String(progress));
      if (portal) {
        const { at: vortex, deepest } = vortexAt(progress);
        scene.style.setProperty("--portal-approach", String(smoothProgress(deepest, .05, .64)));
        scene.style.setProperty("--portal-zoom", String(smoothProgress(vortex, .08, .94)));
        scene.style.setProperty("--portal-shadow", String(smoothProgress(vortex, .4, .76)));
        scene.style.setProperty("--portal-rings", String(smoothProgress(deepest, .5, .95)));
        handoff?.paint(progress);
        scene.style.setProperty("--portal-copy", String(1 - smoothProgress(deepest, .1, .43)));
      }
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
    const resize = () => { positionPortal(); schedule(); };
    window.addEventListener("resize", resize);
    document.addEventListener("pointermove", move, { passive: true });
    reduce.addEventListener("change", schedule);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      handoff?.destroy();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      document.removeEventListener("pointermove", move);
      reduce.removeEventListener("change", schedule);
      cards.forEach((card) => card.removeEventListener("pointerleave", reset));
    };
  }, []);
  return null;
}
