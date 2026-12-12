"use client";

import { useEffect, useRef } from "react";

/* ================================================================== */
/*  Shaded, dithered pixel-art planets rendered to a tiny canvas and   */
/*  scaled up with `image-rendering: pixelated`.                       */
/* ================================================================== */

export type PlanetKind = "earth" | "moon" | "mars" | "jupiter" | "saturn" | "neptune" | "mercury" | "venus" | "uranus" | "pluto";

/* ---------- noise ---------- */
function hash3(x: number, y: number, z: number, s: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const fade = (t: number) => t * t * (3 - 2 * t);
function vnoise(x: number, y: number, z: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz, s);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf
  );
}
function fbm(x: number, y: number, z: number, s: number, oct = 4) {
  let a = 0.5, f = 1, sum = 0, norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += a * vnoise(x * f, y * f, z * f, s + o * 17);
    norm += a; a *= 0.5; f *= 2.03;
  }
  return sum / norm;
}

/* ---------- Earth land mask (64x32, bilinear) ---------- */
const LAND_RUNS: [number, number][][] = [
  [], [[16, 19], [21, 28]], [[11, 17], [19, 28], [42, 42], [48, 51]], [[3, 19], [22, 28], [35, 63]],
  [[3, 21], [23, 25], [28, 29], [33, 63]], [[4, 15], [18, 21], [24, 24], [33, 60]], [[9, 22], [31, 56], [60, 60]],
  [[10, 22], [32, 57]], [[10, 19], [30, 31], [33, 55], [57, 57]], [[10, 18], [31, 33], [36, 53], [55, 57]],
  [[11, 17], [30, 37], [38, 53]], [[12, 14], [17, 17], [29, 38], [39, 42], [44, 53]],
  [[13, 16], [18, 18], [29, 41], [44, 47], [49, 51]], [[16, 17], [29, 39], [45, 46], [49, 51], [53, 53]],
  [[17, 21], [29, 40], [46, 46], [49, 50], [54, 54]], [[18, 23], [33, 39], [49, 52]], [[17, 25], [33, 39], [49, 56]],
  [[18, 25], [34, 39], [51, 58]], [[18, 25], [34, 39], [40, 40], [55, 57]], [[19, 24], [34, 38], [40, 40], [53, 58]],
  [[19, 23], [34, 37], [52, 59]], [[19, 22], [35, 37], [52, 59]], [[19, 21], [56, 58], [63, 63]],
  [[19, 20], [58, 58], [62, 62]], [[18, 20]], [[19, 19]], [], [[21, 21]], [[0, 18], [22, 63]], [[0, 63]], [[0, 63]], [[0, 63]],
];
const MASK = (() => {
  const m = new Float32Array(64 * 32);
  LAND_RUNS.forEach((runs, r) => runs.forEach(([a, b]) => { for (let c = a; c <= b; c++) m[r * 64 + c] = 1; }));
  return m;
})();
const mcell = (r: number, c: number) => MASK[Math.min(31, Math.max(0, r)) * 64 + (((c % 64) + 64) % 64)];
function landValue(lat: number, lon: number) {
  const fr = (90 - lat) / 5.625 - 0.5, fc = (lon + 180) / 5.625 - 0.5;
  const r0 = Math.floor(fr), c0 = Math.floor(fc), tr = fr - r0, tc = fc - c0;
  const top = mcell(r0, c0) * (1 - tc) + mcell(r0, c0 + 1) * tc;
  const bot = mcell(r0 + 1, c0) * (1 - tc) + mcell(r0 + 1, c0 + 1) * tc;
  return top * (1 - tr) + bot * tr;
}

/* ---------- palettes: each ramp is dark → light ---------- */
type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (...c: string[]) => c.map(hex);

const RAMPS: Record<PlanetKind, RGB[][]> = {
  //            0 ocean                                          1 land                                            2 desert                                          3 ice
  earth: [
    ramp("#0a2766", "#0f42a3", "#1764d2", "#3a8ff0", "#7cc0ff"),
    ramp("#1a4d24", "#2b7232", "#4a9a40", "#78c158", "#a8e07a"),
    ramp("#4a3720", "#86643a", "#bf9555", "#e0bd7b", "#f3daa4"),
    ramp("#5c6f8a", "#98abc4", "#cfdcea", "#f1f6fb", "#ffffff"),
  ],
  moon: [ramp("#24262c", "#4b4e57", "#7d8089", "#b2b4ba", "#e2e3e6")],
  mars: [ramp("#2c0f07", "#6e2611", "#ad4521", "#dc6a36", "#f59a64"), ramp("#6f5550", "#b49690", "#e7d6d2", "#fff3ef", "#ffffff")],
  jupiter: [
    ramp("#5b4636", "#9b7b5e", "#cfae8a", "#ead3b1", "#fbeedb"),
    ramp("#3e2a1d", "#6d4a31", "#9c6d47", "#c69669", "#e2bd93"),
    ramp("#5c1f12", "#8e3420", "#c25433", "#e07a52", "#f6a57c"),
  ],
  saturn: [
    ramp("#4f4128", "#8f7748", "#c9ad72", "#e6d29e", "#f8ecc6"),
    ramp("#3e321e", "#6f5c39", "#a68b5a", "#cdb381", "#e7d3a4"),
  ],
  mercury: [ramp("#2e2622", "#5e4f46", "#8f7d70", "#bfab9c", "#e3d6ca")],
  venus: [ramp("#6e4a1c", "#a87a35", "#d8aa58", "#efce88", "#fff0c4"), ramp("#5c3d16", "#90672b", "#c4964a", "#e2bd79", "#f6e2b0")],
  uranus: [ramp("#1d5a63", "#36868f", "#62b9be", "#9adcdc", "#d2f4f2"), ramp("#1a515a", "#307b84", "#57adb2", "#8ed2d3", "#c6eeec")],
  pluto: [ramp("#3e302a", "#6e5a4f", "#a38b7a", "#cdb6a3", "#efe1d2"), ramp("#7a5c4e", "#a8836f", "#d3b29c", "#ecd5c2", "#fbefe3")],
  neptune: [
    ramp("#0f2350", "#1f4596", "#3a6fd0", "#6c9ef0", "#a9cdfc"),
    ramp("#0b1a3c", "#173679", "#2d5ab5", "#5285de", "#8ab5f6"),
  ],
};
const RING = ramp("#3d3424", "#7a6a4b", "#b9a57d", "#e2d1a8", "#f6ead0");
const CLOUD = ramp("#3c4a63", "#8392aa", "#c7d2e1", "#eef3f9", "#ffffff");
const ATMOS: RGB = hex("#5fb4ff");
const CITY: RGB = hex("#ffd36b");
const SPACE: RGB = [3, 5, 12];

/* ---------- surface textures (equirectangular, built once per kind) ---------- */
const TW = 512, TH = 256;
type Tex = { rampId: Uint8Array; bias: Int8Array; cloud?: Uint8Array };
const TEX: Partial<Record<PlanetKind, Tex>> = {};

function angDist(la1: number, lo1: number, la2: number, lo2: number) {
  const r = Math.PI / 180;
  return Math.acos(Math.min(1, Math.sin(la1 * r) * Math.sin(la2 * r) + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.cos((lo1 - lo2) * r))) / r;
}

function buildTex(kind: PlanetKind): Tex {
  const rampId = new Uint8Array(TW * TH), bias = new Int8Array(TW * TH);
  const cloud = kind === "earth" ? new Uint8Array(TW * TH) : undefined;
  let s = 99;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const craters = Array.from({ length: 22 }, () => [rnd() * 150 - 75, rnd() * 360 - 180, 3 + rnd() * 9] as const);

  for (let ty = 0; ty < TH; ty++) {
    const lat = 90 - ((ty + 0.5) * 180) / TH;
    const la = (lat * Math.PI) / 180;
    for (let tx = 0; tx < TW; tx++) {
      const lon = -180 + ((tx + 0.5) * 360) / TW;
      const lo = (lon * Math.PI) / 180;
      const x = Math.cos(la) * Math.sin(lo), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo);
      const i = ty * TW + tx;
      let id = 0, b = 0;

      if (kind === "earth") {
        const lv = landValue(lat, lon) + (fbm(x * 5, y * 5, z * 5, 3) - 0.5) * 0.45;
        const n = fbm(x * 9, y * 9, z * 9, 7);
        if (lv > 0.5) {
          id = 1;
          const desert =
            (lat > 12 && lat < 33 && lon > -17 && lon < 60) ||
            (lat > -32 && lat < -18 && lon > 117 && lon < 145) ||
            (lat > 25 && lat < 42 && lon > -117 && lon < -102) ||
            (lat > 36 && lat < 48 && lon > 60 && lon < 110);
          if (desert && fbm(x * 6, y * 6, z * 6, 11) > 0.38) id = 2;
          if (lat > 72 || lat < -60) id = 3;
          b = n > 0.64 ? -1 : n < 0.34 ? 1 : 0;
        } else {
          id = Math.abs(lat) > 75 || lat < -66 ? 3 : 0;
          b = lv > 0.34 && id === 0 ? 1 : n > 0.62 ? -1 : 0;
        }
        const band = 0.5 + 0.5 * Math.cos((lat * Math.PI) / 30);
        const cn = fbm(x * 2.1 + 10, y * 8.5, z * 2.1, 23, 5) * (0.8 + 0.28 * band);
        cloud![i] = cn > 0.66 ? 2 : cn > 0.6 ? 1 : 0;
      } else if (kind === "moon") {
        const n = fbm(x * 2.2, y * 2.2, z * 2.2, 5);
        b = n > 0.56 ? -1 : n < 0.4 ? 1 : 0;
        for (const [cla, clo, cr] of craters) {
          const d = angDist(lat, lon, cla, clo);
          if (d < cr * 0.72) { b = -1; break; }
          if (d < cr) { b = 1; break; }
        }
      } else if (kind === "mars") {
        const n = fbm(x * 3, y * 3, z * 3, 13);
        id = 0; // no polar caps: at the limb they read as stray lines
        b = n > 0.58 ? -1 : n < 0.4 ? 1 : 0;
      } else if (kind === "jupiter") {
        const w = (fbm(x * 3, y * 6, z * 3, 31) - 0.5) * 1.6;
        const band = Math.sin(lat * 0.23 + w);
        id = band > 0.35 ? 0 : band > -0.3 ? 1 : 1;
        b = band > 0.75 ? 1 : band < -0.6 ? -1 : 0;
        const dl = (lat + 22) / 7, dn = ((((lon - 20 + 540) % 360) - 180)) / 14;
        if (dl * dl + dn * dn < 1) { id = 2; b = dl * dl + dn * dn < 0.4 ? 0 : -1; }
      } else if (kind === "mercury") {
        const n = fbm(x * 3, y * 3, z * 3, 61);
        b = n > 0.58 ? -1 : n < 0.38 ? 1 : 0;
        for (const [cla, clo, cr] of craters) {
          const d = angDist(lat, lon, cla, clo);
          if (d < cr * 0.7) { b = -1; break; }
          if (d < cr) { b = 1; break; }
        }
      } else if (kind === "venus") {
        const band = Math.sin(lat * 0.12 + (fbm(x * 2.5, y * 4, z * 2.5, 71) - 0.5) * 2.2);
        id = band > 0 ? 0 : 1;
        b = band > 0.8 ? 1 : 0;
      } else if (kind === "uranus") {
        const band = Math.sin(lat * 0.1 + (fbm(x * 1.5, y * 3, z * 1.5, 81) - 0.5) * 0.6);
        id = band > -0.2 ? 0 : 1;
      } else if (kind === "pluto") {
        const n = fbm(x * 3, y * 3, z * 3, 91);
        // the "heart" (Tombaugh Regio): a bright patch facing the viewer
        const heart = angDist(lat, lon, -10, 20) < 28 && !(lat > 5 && Math.abs(lon - 20) < 6);
        id = heart ? 1 : 0;
        b = n > 0.6 ? -1 : n < 0.36 ? 1 : 0;
      } else if (kind === "neptune") {
        const band = Math.sin(lat * 0.16 + (fbm(x * 2, y * 6, z * 2, 51) - 0.5) * 1.2);
        id = band > 0.1 ? 0 : 1;
        b = band > 0.85 ? 1 : 0;
        const dl = (lat - 18) / 6, dn = ((((lon + 40 + 540) % 360) - 180)) / 11;
        if (dl * dl + dn * dn < 1) b = -2;
      } else {
        const band = Math.sin(lat * 0.19 + (fbm(x * 2, y * 5, z * 2, 41) - 0.5) * 0.8);
        id = band > 0 ? 0 : 1;
        b = band > 0.8 ? 1 : 0;
      }
      rampId[i] = id;
      bias[i] = b;
    }
  }
  return { rampId, bias, cloud };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

type Props = {
  kind: PlanetKind;
  cells?: number;
  speed?: number; // radians / second
  tilt?: number; // axial tilt in radians (screen rotation)
  viewLat?: number; // degrees
  startLon?: number; // degrees
  light?: [number, number, number];
  className?: string;
  label?: string;
};

export default function PixelPlanet({
  kind, cells = 32, speed = 0.12, tilt = 0, viewLat = 0, startLon = 0, light = [-0.6, 0.45, 0.66], className, label,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tex = (TEX[kind] ??= buildTex(kind));
    const ramps = RAMPS[kind];
    const ringed = kind === "saturn";
    const atmos = kind === "earth";

    const H = cells + (atmos ? 4 : 0);
    const W = ringed ? Math.round(cells * 2.35) : H;
    canvas.width = W;
    canvas.height = H;
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const cx = W / 2, cy = H / 2, R = cells / 2;

    const ln = Math.hypot(...light);
    const L = light.map((v) => v / ln) as [number, number, number];
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const phi = (viewLat * Math.PI) / 180, cp = Math.cos(phi), sp = Math.sin(phi);
    const ringTilt = -0.36, rct = Math.cos(ringTilt), rst = Math.sin(ringTilt), squash = 0.3;

    const put = (o: number, c: RGB, a = 255) => { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = a; };
    const level = (shade: number, i: number, j: number) => {
      const v = 0.04 + 0.96 * Math.max(0, shade);
      return Math.max(0, Math.min(4, Math.floor(v * 4.6 + (BAYER[(j & 3) * 4 + (i & 3)] - 0.5) * 0.4)));
    };
    const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

    const draw = (t: number) => {
      const rot = (startLon * Math.PI) / 180 + t * speed;
      const crot = rot * 1.35 + 0.8;
      for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
          const o = (j * W + i) * 4;
          const sx = (i + 0.5 - cx) / R, sy = (cy - (j + 0.5)) / R;
          const rr = sx * sx + sy * sy;
          d[o + 3] = 0;

          // ---- rings (Saturn)
          let ringHit = false, ringFront = false, ringR = 0;
          if (ringed) {
            const u = sx * rct + sy * rst, v = (-sx * rst + sy * rct) / squash;
            ringR = Math.sqrt(u * u + v * v);
            ringHit = ringR > 1.28 && ringR < 2.2 && !(ringR > 1.74 && ringR < 1.82);
            ringFront = v < 0;
            if (ringHit && (rr > 1 || ringFront)) {
              const bandL = ringR < 1.5 ? 2 : ringR < 1.74 ? 3 : 1;
              const lv = Math.max(0, Math.min(4, bandL + (BAYER[(j & 3) * 4 + (i & 3)] > 0.7 ? 1 : 0) - (u > 0.2 ? 1 : 0)));
              put(o, RING[lv]);
              continue;
            }
          }

          if (rr > 1) {
            // ---- atmosphere halo
            if (atmos && rr < (1 + 2.2 / R) ** 2) {
              const r = Math.sqrt(rr);
              const lit = Math.max(0, (sx / r) * L[0] + (sy / r) * L[1]);
              const a = (0.2 + 0.75 * lit) * (1 - (r - 1) / (2.2 / R));
              if (a > 0.12) put(o, ATMOS, Math.round(a * 255));
            }
            continue;
          }

          // ---- planet surface
          const sz = Math.sqrt(1 - rr);
          const shade = sx * L[0] + sy * L[1] + sz * L[2];
          // axial tilt (screen space) then view latitude
          const nx = sx * ct + sy * st, ny = -sx * st + sy * ct;
          const wy = ny * cp + sz * sp, wz = -ny * sp + sz * cp;
          const lat = Math.asin(Math.max(-1, Math.min(1, wy)));
          const lonA = Math.atan2(nx, wz);
          const ty = Math.min(TH - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * TH)));
          const tIndex = (lonRad: number) => {
            const u = ((lonRad / (Math.PI * 2)) % 1 + 1) % 1;
            return ty * TW + Math.floor(u * TW) % TW;
          };
          const ti = tIndex(lonA + rot + Math.PI);
          const rmp = ramps[tex.rampId[ti]];
          const lv = level(shade, i, j);

          let col: RGB;
          if (shade < 0.02) {
            col = mix(rmp[0], SPACE, 0.55);
            if (kind === "earth" && tex.rampId[ti] === 1 && hash3(i, j, Math.floor(rot * 8), 5) > 0.9 && shade < -0.08) col = CITY;
          } else {
            col = rmp[Math.max(0, Math.min(4, lv + tex.bias[ti]))];
          }

          if (tex.cloud) {
            const ci = tIndex(lonA + crot + Math.PI);
            const c = tex.cloud[ci];
            if (c) {
              const cl = shade < 0.02 ? mix(CLOUD[0], SPACE, 0.5) : CLOUD[Math.max(0, Math.min(4, lv + (c === 2 ? 1 : 0)))];
              col = c === 2 ? cl : mix(col, cl, 0.55);
            }
          }
          // sun glint on the oceans
          if (kind === "earth" && tex.rampId[ti] === 0 && shade > 0.02) {
            const hl = Math.hypot(L[0], L[1], L[2] + 1);
            const spec = Math.max(0, (sx * L[0] + sy * L[1] + sz * (L[2] + 1)) / hl) ** 40;
            if (spec > 0.15) col = mix(col, [214, 236, 255], Math.min(0.75, spec));
          }
          // limb glow on Earth's lit edge
          if (atmos && rr > 0.86 && shade > 0.05) col = mix(col, ATMOS, 0.35 * ((rr - 0.86) / 0.14));
          put(o, col);
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    draw(0);
    if (reduce || speed === 0) return;
    let raf = 0, last = 0, visible = true;
    const t0 = performance.now();
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(loop);
    });
    io.observe(canvas);
    const loop = (ms: number) => {
      raf = 0;
      if (!visible) return;
      raf = requestAnimationFrame(loop);
      if (ms - last < 80) return; // ~12fps — steppy, like real pixel animation
      last = ms;
      draw((ms - t0) / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, cells, speed, tilt, viewLat, startLon, light.join(",")]);

  return <canvas ref={ref} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
