"use client";

/**
 * Hero portal · WebGL2 tam ekran quad + fragment shader.
 *
 * DPR ≤ 2, mipmap + anizotropi, görünmezken render durur.
 * GSAP ScrollTrigger scrub ilerlemesi `progressRef` üzerinden gelir.
 */

import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Vortex } from "./handoff";
import { PORTAL_FRAGMENT, PORTAL_VERTEX } from "./portal-shader";

type Props = {
  progressRef: { current: Vortex };
  pointerRef: { current: { x: number; y: number } };
};

const MAX_DPR = 2;

export default function PortalScene({ progressRef, pointerRef }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let raf = 0;
    let visible = true;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x0c1116, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
    renderer.domElement.className = "world-portal-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // near=-1: quad z=0'da tam near düzleminde kalıp kırpılmasın (yatay dikiş)
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

    const uniforms = {
      uTex: { value: null as THREE.Texture | null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uProgress: { value: 0 },
      uBack: { value: 0 },
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      // Kapının merkezini dokuda ve ekranda aynı noktaya hizala.
      uAnchorScr: { value: new THREE.Vector2(0.815, 0.65) },
      uAnchorTex: { value: new THREE.Vector2(0.815, 0.65) },
      uTexAspect: { value: 1.778 },
      uHasTex: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: PORTAL_VERTEX,
      fragmentShader: PORTAL_FRAGMENT,
      uniforms,
      depthTest: false,
      depthWrite: false,
      glslVersion: THREE.GLSL3,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    scene.add(quad);

    const loader = new THREE.TextureLoader();
    const applyTexture = (tex: THREE.Texture) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate = true;
      const img = tex.image as HTMLImageElement;
      if (img?.naturalWidth) {
        uniforms.uTexAspect.value = img.naturalWidth / img.naturalHeight;
      }
      uniforms.uTex.value = tex;
      uniforms.uHasTex.value = 1;
    };
    loader.load("/world/portal-3840.webp", applyTexture, undefined, () => {
      if (!disposed) loader.load("/world/game-jam.webp", applyTexture);
    });

    const resize = () => {
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
      renderer.setSize(w, h, false);
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      uniforms.uRes.value.set(size.x, size.y);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    window.addEventListener("resize", resize);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
      },
      { rootMargin: "80px" },
    );
    io.observe(host);

    const onVisibility = () => {
      visible = !document.hidden && host.getBoundingClientRect().bottom > 0;
      if (visible) start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const clock = new THREE.Clock();
    const draw = () => {
      raf = 0;
      if (disposed || !visible || document.hidden) return;
      // Geri çıkarken girdap en derin hâlinde kalır, halkaları merkeze uzaklaşır
      const { deepest: progress, back } = progressRef.current;
      const approach = THREE.MathUtils.smoothstep(progress, 0.08, 0.78);
      uniforms.uAnchorScr.value.set(0.815 - 0.315 * approach, 0.65 - 0.15 * approach);
      uniforms.uProgress.value = progress;
      uniforms.uBack.value = back;
      uniforms.uTime.value = clock.getElapsedTime();
      uniforms.uPointer.value.set(pointerRef.current.x, pointerRef.current.y);
      renderer.render(scene, camera);
      if (visible) raf = requestAnimationFrame(draw);
    };
    const start = () => {
      if (!raf && !disposed && visible && !document.hidden) {
        raf = requestAnimationFrame(draw);
      }
    };
    start();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", resize);
      uniforms.uTex.value?.dispose();
      quad.geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [progressRef, pointerRef]);

  return <div ref={hostRef} className="world-portal-canvas-holder" aria-hidden="true" />;
}
