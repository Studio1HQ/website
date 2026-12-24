"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/*
 * Pictures printed in dots, like the portraits on /team. Each one is painted
 * small and shaded on a hidden canvas, then read back as a grid of dots:
 * the brighter the spot, the bigger the dot. The dots gather when it first
 * shows, shimmer slowly, and fly apart on `scatter`.
 */

/** The hidden painting's size; pictures are drawn in these units. */
const SIZE = 240;
/** Units between dots. */
const STEP = 2.6;

type Paint = CanvasRenderingContext2D;

/** The same "random" numbers every time, so a picture never changes. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const cream = (light: number) => `rgba(247, 238, 224, ${light})`;
const red = (light: number) => `rgba(226, 58, 52, ${light})`;

function shade(paint: Paint, from: [number, number], to: [number, number], stops: [number, string][]) {
  const gradient = paint.createLinearGradient(...from, ...to);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

type Strand = { from: [number, number]; to: [number, number]; bend: number; drop?: number };

/**
 * Hair: many fine curved strokes from root to tip, each between `low` and
 * `high` bright. With `cut` they're taken out instead, as shadow between locks.
 */
function strands(
  paint: Paint,
  random: () => number,
  count: number,
  strand: (t: number, r: () => number) => Strand,
  low: number,
  high: number,
  cut = false,
) {
  paint.lineCap = "round";
  paint.globalCompositeOperation = cut ? "destination-out" : "source-over";
  for (let index = 0; index < count; index++) {
    const { from, to, bend, drop = 0 } = strand(random(), random);
    paint.strokeStyle = cream(low + random() * (high - low));
    paint.lineWidth = cut ? 1.6 + random() * 1.8 : 1.4 + random() * 2;
    paint.beginPath();
    paint.moveTo(...from);
    paint.quadraticCurveTo((from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2 + drop, ...to);
    paint.stroke();
  }
  paint.globalCompositeOperation = "source-over";
}

function santa(paint: Paint) {
  const random = seeded(24);
  // Face: mostly in shadow, lit from the left.
  paint.fillStyle = shade(paint, [78, 0], [166, 0], [
    [0, "rgba(246, 196, 160, 0.95)"],
    [0.5, "rgba(236, 172, 134, 0.7)"],
    [1, "rgba(206, 130, 98, 0.3)"],
  ]);
  paint.beginPath();
  paint.ellipse(120, 118, 46, 48, 0, 0, Math.PI * 2);
  paint.fill();
  // Eyes, cut back into the dark.
  paint.globalCompositeOperation = "destination-out";
  for (const x of [101, 139]) {
    const socket = paint.createRadialGradient(x, 114, 1.5, x, 114, 9);
    socket.addColorStop(0, "rgba(0, 0, 0, 1)");
    socket.addColorStop(0.45, "rgba(0, 0, 0, 0.7)");
    socket.addColorStop(1, "rgba(0, 0, 0, 0)");
    paint.fillStyle = socket;
    paint.fillRect(x - 14, 99, 28, 28);
  }
  paint.globalCompositeOperation = "source-over";
  // Nose: one soft highlight.
  const nose = paint.createRadialGradient(117, 126, 1, 120, 127, 11);
  nose.addColorStop(0, "rgba(255, 214, 184, 1)");
  nose.addColorStop(1, "rgba(214, 146, 112, 0)");
  paint.fillStyle = nose;
  paint.fillRect(106, 114, 28, 26);
  // Beard: a full, rounded shape in half-light, then lit and shadowed strands.
  const beard = (t: number, r: () => number) => {
    const side = t * 2 - 1;
    const top = 146 - side ** 2 * 32 + r() * 34;
    const end = 224 - Math.abs(side) ** 3.2 * 58 - r() * 14;
    return {
      from: [120 + side * 47, top] as [number, number],
      to: [120 + side * 47 + Math.sin(side * 9) * 4, Math.max(end, top + 12)] as [number, number],
      bend: side * 13 + Math.sin(side * 14) * 5,
    };
  };
  strands(paint, random, 300, beard, 0.16, 0.3);
  strands(paint, random, 210, beard, 0.5, 1);
  strands(paint, random, 40, beard, 0.3, 0.65, true);
  // Moustache: a dark line under it, then two sweeps out from the nose.
  for (const side of [-1, 1]) {
    const sweep = (t: number, r: () => number) => ({
      from: [120 + side * (1 + t * 7), 137 + r() * 7] as [number, number],
      to: [120 + side * (34 + t * 14), 143 + r() * 15] as [number, number],
      bend: 0,
      drop: 7,
    });
    paint.globalCompositeOperation = "destination-out";
    paint.lineWidth = 5;
    paint.strokeStyle = "rgba(0, 0, 0, 0.75)";
    paint.beginPath();
    paint.moveTo(120, 151);
    paint.quadraticCurveTo(120 + side * 20, 164, 120 + side * 46, 160);
    paint.stroke();
    paint.globalCompositeOperation = "source-over";
    strands(paint, random, 46, sweep, 0.6, 1);
    strands(paint, random, 12, sweep, 0.4, 0.7, true);
  }
  // Brows.
  for (const side of [-1, 1])
    strands(
      paint,
      random,
      18,
      (t, r) => ({
        from: [120 + side * (8 + t * 6), 105 + r() * 3],
        to: [120 + side * (27 + t * 6), 102 + r() * 5],
        bend: 0,
        drop: -4,
      }),
      0.7,
      1,
    );
  // Hat: heavy cloth falling to the right, with folds.
  paint.fillStyle = shade(paint, [70, 30], [200, 90], [
    [0, red(0.95)],
    [0.35, red(0.72)],
    [0.6, red(0.4)],
    [0.8, red(0.62)],
    [1, red(0.3)],
  ]);
  paint.beginPath();
  paint.moveTo(70, 86);
  paint.bezierCurveTo(74, 44, 104, 14, 140, 18);
  paint.bezierCurveTo(178, 22, 200, 62, 204, 112);
  paint.bezierCurveTo(192, 92, 180, 78, 164, 72);
  paint.lineTo(172, 88);
  paint.closePath();
  paint.fill();
  paint.globalCompositeOperation = "destination-out";
  paint.lineCap = "round";
  for (const [x1, y1, cx, cy, x2, y2, width] of [
    [164, 72, 156, 46, 132, 34, 5],
    [146, 76, 140, 54, 118, 44, 3],
    [186, 80, 176, 52, 156, 36, 3],
  ]) {
    paint.strokeStyle = "rgba(0, 0, 0, 0.6)";
    paint.lineWidth = width;
    paint.beginPath();
    paint.moveTo(x1, y1);
    paint.quadraticCurveTo(cx, cy, x2, y2);
    paint.stroke();
  }
  paint.globalCompositeOperation = "source-over";
  // Fur: the band and the pom-pom, tufts lit from the left.
  const fur = (x: number, y: number, light: number) => {
    paint.fillStyle = cream(light);
    paint.beginPath();
    paint.arc(x, y, 2 + random() * 3, 0, Math.PI * 2);
    paint.fill();
  };
  for (let index = 0; index < 330; index++) {
    const t = random();
    fur(66 + t * 108, 90 - Math.sin(t * Math.PI) * 7 + (random() - 0.5) * 17, (1 - t * 0.55) * (0.35 + random() * 0.65));
  }
  for (let index = 0; index < 120; index++) {
    const angle = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * 13;
    fur(205 + Math.cos(angle) * out, 121 + Math.sin(angle) * out, 0.35 + random() * 0.6 - Math.cos(angle) * 0.15);
  }
}

function present(paint: Paint) {
  const side = (x: number, y: number, w: number, h: number, from: number, to: number, tone: typeof red) => {
    paint.fillStyle = shade(paint, [x, y], [x + w, y + h], [
      [0, tone(from)],
      [1, tone(to)],
    ]);
    paint.fillRect(x, y, w, h);
  };
  side(48, 112, 144, 104, 0.85, 0.28, red);
  side(40, 88, 160, 21, 1, 0.45, red);
  paint.clearRect(107, 88, 26, 128);
  side(109, 88, 22, 21, 1, 0.8, cream);
  side(109, 112, 22, 104, 0.95, 0.4, cream);
  // The bow: two loops and two tails of ribbon.
  for (const way of [-1, 1]) {
    for (let index = 0; index < 9; index++) {
      const width = index / 8;
      paint.strokeStyle = cream(0.95 - Math.abs(width - 0.35) * 0.8);
      paint.lineWidth = 2.6;
      paint.beginPath();
      paint.moveTo(120, 84);
      paint.bezierCurveTo(120 + way * (20 + width * 12), 40 - width * 12, 120 + way * (62 + width * 14), 40 - width * 8, 120 + way * (52 + width * 10), 66 + width * 4);
      paint.bezierCurveTo(120 + way * 46, 84, 120 + way * 20, 86, 120, 85);
      paint.stroke();
    }
  }
  paint.fillStyle = cream(1);
  paint.beginPath();
  paint.ellipse(120, 80, 10, 9, 0, 0, Math.PI * 2);
  paint.fill();
}

const PICTURES = { santa, present };

type Dot = { x: number; y: number; r: number; color: string; dx: number; dy: number; wait: number };

function dotsOf(picture: keyof typeof PICTURES): Dot[] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  if (!paint) return [];
  PICTURES[picture](paint);
  const { data } = paint.getImageData(0, 0, SIZE, SIZE);
  const random = seeded(7);
  const dots: Dot[] = [];
  for (let row = 0; row * STEP < SIZE; row++) {
    for (let x = row % 2 ? STEP / 2 : 0; x < SIZE; x += STEP) {
      const y = row * STEP;
      const at = (Math.floor(y) * SIZE + Math.floor(x)) * 4;
      const light = data[at + 3] / 255;
      if (light < 0.08) continue;
      const angle = random() * Math.PI * 2;
      const far = 20 + random() * 90;
      dots.push({
        x,
        y,
        r: 0.35 + Math.sqrt(light) * STEP * 0.42,
        color: `rgb(${data[at]}, ${data[at + 1]}, ${data[at + 2]})`,
        dx: Math.cos(angle) * far,
        dy: Math.sin(angle) * far,
        wait: random() * 0.35,
      });
    }
  }
  return dots;
}

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export function DotArt({
  picture,
  scatter = false,
  className,
}: {
  picture: keyof typeof PICTURES;
  scatter?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const dots = useRef<Dot[] | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const paint = canvas?.getContext("2d");
    if (!canvas || !paint) return;
    dots.current ??= dotsOf(picture);
    const scale = (canvas.clientWidth * Math.min(3, window.devicePixelRatio || 1)) / SIZE;
    canvas.width = canvas.height = Math.round(SIZE * scale);
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let still = calm.matches;
    const started = performance.now();
    let last = 0;
    let frame = 0;
    const draw = (now: number) => {
      const seconds = (now - started) / 1000;
      // Thirty frames a second is plenty for a shimmer.
      if (still || now - last > 32) {
        last = now;
        paint.setTransform(scale, 0, 0, scale, 0, 0);
        paint.clearRect(0, 0, SIZE, SIZE);
        for (const dot of dots.current ?? []) {
          const gone = still ? 0 : scatter ? ease((seconds - dot.wait * 0.4) / 0.6) : 1 - ease((seconds - dot.wait) / 0.9);
          const shimmer = still ? 1 : 1 + 0.13 * Math.sin(seconds * 1.4 - dot.x * 0.035 - dot.y * 0.02);
          paint.globalAlpha = 1 - gone;
          paint.fillStyle = dot.color;
          paint.beginPath();
          paint.arc(dot.x + dot.dx * gone, dot.y + dot.dy * gone, dot.r * shimmer, 0, Math.PI * 2);
          paint.fill();
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    // Turned on or off while the page is open: one still picture, or moving again.
    const changed = () => {
      still = calm.matches;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    calm.addEventListener("change", changed);
    return () => {
      calm.removeEventListener("change", changed);
      cancelAnimationFrame(frame);
    };
  }, [picture, scatter]);

  return <canvas ref={ref} aria-hidden className={cn("aspect-square", className)} />;
}
