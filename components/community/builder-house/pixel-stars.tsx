"use client";

import { useEffect, useRef } from "react";

/**
 * Pixel starfield: a faint Milky Way band, glowing cross-stars that twinkle,
 * and occasional realistic meteors that streak through the visible area.
 */
export default function PixelStars({ className, density = 1 }: { className?: string; density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const PX = 3; // one art pixel = 3 css px
    let cols = 0, rows = 0;
    type Star = { x: number; y: number; c: string; ph: number; sp: number; size: 0 | 1 | 2 };
    let stars: Star[] = [];
    let milky: HTMLCanvasElement | null = null;
    const COLORS = ["#ffffff", "#ffffff", "#ffffff", "#fff4d6", "#ffd21f", "#8fb8ff", "#c7a8ff", "#ffe9b0"];
    const GLOW: Record<string, string> = { "#ffd21f": "#7a5a00", "#8fb8ff": "#24407a", "#c7a8ff": "#4a3478" };

    const build = () => {
      const r = parent.getBoundingClientRect();
      cols = Math.ceil(r.width / PX);
      rows = Math.ceil(r.height / PX);
      if (cols < 1 || rows < 1) { stars = []; milky = null; return; }
      canvas.width = cols;
      canvas.height = rows;
      let s = 1234;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const n = Math.round(((cols * rows) / 900) * density);
      stars = Array.from({ length: n }, () => {
        const big = rnd();
        return {
          x: Math.floor(rnd() * cols), y: Math.floor(rnd() * rows),
          c: COLORS[Math.floor(rnd() * COLORS.length)],
          ph: rnd() * Math.PI * 2, sp: 0.4 + rnd() * 1.6,
          size: (big > 0.97 ? 2 : big > 0.88 ? 1 : 0) as 0 | 1 | 2,
        };
      });

      // Milky Way: a soft diagonal band of dust + tiny stars across the top of the page.
      milky = document.createElement("canvas");
      milky.width = cols; milky.height = rows;
      const m = milky.getContext("2d")!;
      const y0 = Math.min(rows, Math.round((900 / PX))) * 0.12, y1 = Math.min(rows, Math.round(1100 / PX)) * 0.62;
      const sigma = Math.max(10, cols * 0.045);
      const N = Math.round(cols * sigma * 0.55);
      for (let i = 0; i < N; i++) {
        const t = rnd();
        const g = (rnd() + rnd() + rnd() - 1.5) * 1.15; // ~gaussian
        const x = Math.floor(t * cols + g * sigma * 0.35);
        const y = Math.floor(y0 + (y1 - y0) * t + g * sigma);
        // dark rift through the middle of the band
        if (Math.abs(g) < 0.18 && Math.sin(t * 22) > 0.1) continue;
        const a = Math.max(0, 0.2 - Math.abs(g) * 0.08);
        m.globalAlpha = a * (0.4 + rnd() * 0.6);
        m.fillStyle = rnd() > 0.85 ? "#ffe9c4" : "#e9ecf4";
        m.fillRect(x, y, 1, 1);
      }
      m.globalAlpha = 1;
    };

    let meteor: { x: number; y: number; dx: number; dy: number; t: number; len: number; big: boolean } | null = null;
    let nextMeteor = 3;

    const draw = (t: number) => {
      // nothing to draw while the container is hidden / zero-sized (e.g. collapsed on mobile)
      if (cols < 1 || rows < 1) return;
      try { paint(t); } catch { /* never let a canvas glitch take the page down */ }
    };
    const paint = (t: number) => {
      ctx.clearRect(0, 0, cols, rows);
      if (milky && milky.width > 0 && milky.height > 0) ctx.drawImage(milky, 0, 0);

      for (const st of stars) {
        const tw = 0.5 + 0.5 * Math.sin(t * st.sp + st.ph);
        ctx.fillStyle = st.c;
        ctx.globalAlpha = 0.3 + 0.7 * tw;
        ctx.fillRect(st.x, st.y, 1, 1);
        if (st.size > 0) {
          // glow halo
          ctx.globalAlpha = 0.18 + 0.25 * tw;
          ctx.fillStyle = GLOW[st.c] ?? "#5d6680";
          ctx.fillRect(st.x - 1, st.y - 1, 3, 3);
          ctx.fillStyle = st.c;
          ctx.globalAlpha = 0.3 + 0.7 * tw;
          ctx.fillRect(st.x, st.y, 1, 1);
          // cross arms
          const arm = st.size === 2 ? 3 : 2;
          for (let k = 1; k <= arm; k++) {
            ctx.globalAlpha = (0.85 - k * 0.22) * tw;
            ctx.fillRect(st.x - k, st.y, 1, 1);
            ctx.fillRect(st.x + k, st.y, 1, 1);
            ctx.fillRect(st.x, st.y - k, 1, 1);
            ctx.fillRect(st.x, st.y + k, 1, 1);
          }
        }
      }

      // meteors spawn inside the part of the canvas that is on screen
      if (!meteor && t > nextMeteor) {
        const rect = canvas.getBoundingClientRect();
        const top = Math.max(0, -rect.top / PX), bottom = Math.min(rows, (-rect.top + window.innerHeight) / PX);
        if (bottom - top > 40) {
          const ang = (0.35 + Math.random() * 0.45) * (Math.random() > 0.5 ? 1 : -1);
          const sp = 1.6 + Math.random() * 1.2;
          meteor = {
            x: cols * (0.2 + Math.random() * 0.6), y: top + (bottom - top) * (0.05 + Math.random() * 0.3),
            dx: Math.sign(ang) * Math.cos(Math.abs(ang)) * sp, dy: Math.sin(Math.abs(ang)) * sp,
            t, len: 18 + Math.random() * 20, big: Math.random() > 0.7,
          };
        } else nextMeteor = t + 1;
      }
      if (meteor) {
        const age = (t - meteor.t) * 60;
        const life = 46;
        const hx = meteor.x + meteor.dx * age, hy = meteor.y + meteor.dy * age;
        const fade = age < 6 ? age / 6 : Math.max(0, 1 - (age - life * 0.6) / (life * 0.4));
        const n = Math.round(meteor.len);
        for (let i = n; i >= 0; i--) {
          const k = i / n;
          const x = Math.round(hx - meteor.dx * i / 1.4), y = Math.round(hy - meteor.dy * i / 1.4);
          ctx.globalAlpha = (1 - k) ** 1.6 * fade;
          ctx.fillStyle = k < 0.08 ? "#ffffff" : k < 0.25 ? "#fff1c2" : meteor.big && k < 0.55 ? "#ffb057" : "#9fb4d6";
          ctx.fillRect(x, y, 1, 1);
        }
        ctx.globalAlpha = fade;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(hx), Math.round(hy), meteor.big ? 2 : 1, meteor.big ? 2 : 1);
        if (age > life) { meteor = null; nextMeteor = t + 4 + Math.random() * 7; }
      }
      ctx.globalAlpha = 1;
    };

    build();
    draw(0);
    const ro = new ResizeObserver(() => { build(); draw(performance.now() / 1000); });
    ro.observe(parent);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => ro.disconnect();

    let raf = 0, last = 0, visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    const loop = (ms: number) => {
      raf = 0;
      if (!visible) return;
      raf = requestAnimationFrame(loop);
      if (ms - last < 40) return;
      last = ms;
      draw(ms / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [density]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
