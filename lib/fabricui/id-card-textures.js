import * as THREE from 'three';
import { STUDIO1_LOGO } from '@/lib/internal/team/studio1-logo';
import { qrModules } from './qr';

/* ------------------------------------------------------------------ */
/*  Small deterministic helpers                                        */
/* ------------------------------------------------------------------ */

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Periodic value-noise grid sampled bilinearly (cheap low-frequency dye variation). */
function makeNoiseGrid(gw, gh, rand) {
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rand();
  return (u, v) => {
    // u, v in grid units, wraps
    const x0 = Math.floor(u), y0 = Math.floor(v);
    const fx = u - x0, fy = v - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % gw) + gw) % gw, xb = (xa + 1) % gw;
    const ya = ((y0 % gh) + gh) % gh, yb = (ya + 1) % gh;
    const a = g[ya * gw + xa], b = g[ya * gw + xb];
    const c = g[yb * gw + xa], d = g[yb * gw + xb];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
}

/* ------------------------------------------------------------------ */
/*  Plain-weave field                                                  */
/*  Returns per-pixel height, albedo shade and which yarn is on top.   */
/* ------------------------------------------------------------------ */

function* weaveField(W, H, pitch, seed, { glintRate = 0.0 } = {}) {
  const rand = mulberry32(seed);
  const nWarp = Math.ceil(W / pitch) + 2;
  const nWeft = Math.ceil(H / pitch) + 2;

  // Per-yarn variation: thickness + dye lot
  const warpW = new Float32Array(nWarp), warpC = new Float32Array(nWarp);
  const weftW = new Float32Array(nWeft), weftC = new Float32Array(nWeft);
  for (let i = 0; i < nWarp; i++) { warpW[i] = 0.8 + rand() * 0.14; warpC[i] = 0.9 + rand() * 0.12; }
  for (let j = 0; j < nWeft; j++) { weftW[j] = 0.8 + rand() * 0.14; weftC[j] = 0.84 + rand() * 0.12; }

  // Slub noise along yarns + blotchy dye variation
  const slub = makeNoiseGrid(64, 64, rand);
  const blotch = makeNoiseGrid(16, 16, rand);

  // Column (x) precompute
  const colI = new Int32Array(W), colPw = new Float32Array(W), colSin = new Float32Array(W), colF = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const s = (x + 0.5) / pitch;
    const i = Math.floor(s);
    const f = s - i;
    const d = Math.abs(f - 0.5) / (warpW[i] * 0.5);
    colI[x] = i;
    colF[x] = f;
    colPw[x] = d < 1 ? Math.pow(1 - d * d, 0.55) : 0;
    colSin[x] = Math.sin(Math.PI * s);
  }
  // Row (y) precompute
  const rowJ = new Int32Array(H), rowPe = new Float32Array(H), rowSin = new Float32Array(H), rowF = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    const t = (y + 0.5) / pitch;
    const j = Math.floor(t);
    const f = t - j;
    const d = Math.abs(f - 0.5) / (weftW[j] * 0.5);
    rowJ[y] = j;
    rowF[y] = f;
    rowPe[y] = d < 1 ? Math.pow(1 - d * d, 0.55) : 0;
    rowSin[y] = Math.sin(Math.PI * t);
  }

  const height = new Float32Array(W * H);
  const shade = new Float32Array(W * H);
  const glint = glintRate > 0 ? new Uint8Array(W * H) : null;
  const TAU = Math.PI * 2;

  for (let y = 0; y < H; y++) {
    const j = rowJ[y], pe = rowPe[y], sT = rowSin[y], fy = rowF[y];
    const sgnJ = j & 1 ? -1 : 1;
    const vn = (y / H) * 16;
    for (let x = 0; x < W; x++) {
      const i = colI[x], pw = colPw[x], fx = colF[x];
      const sgnI = i & 1 ? -1 : 1;
      // undulation: warp rides over weft where (i+j) even
      const hw = 0.5 + 0.5 * sT * sgnI;
      const he = 0.5 - 0.5 * colSin[x] * sgnJ;
      // fibre twist striations + slubs along each yarn
      const twW = 0.9 + 0.1 * Math.sin(TAU * (fy * 3.0 + fx * 1.3));
      const twE = 0.9 + 0.1 * Math.sin(TAU * (fx * 3.0 - fy * 1.3));
      const slW = 0.92 + 0.16 * slub(i * 0.37, y / pitch * 0.25);
      const slE = 0.92 + 0.16 * slub(x / pitch * 0.25 + 31.7, j * 0.37);
      const warpH = pw * (0.38 + 0.62 * hw) * twW * slW;
      const weftH = pe * (0.38 + 0.62 * he) * twE * slE;

      const k = y * W + x;
      let h, c;
      if (warpH >= weftH) {
        h = warpH;
        c = warpC[i] * (0.55 + 0.45 * twW);
      } else {
        h = weftH;
        c = weftC[j] * (0.55 + 0.45 * twE);
      }
      // ambient occlusion in the gaps between yarns
      const ao = 0.28 + 0.72 * Math.pow(Math.min(1, h * 1.1), 0.8);
      const dye = 0.9 + 0.2 * blotch((x / W) * 16, vn);
      height[k] = h;
      shade[k] = Math.min(1, ao * c * dye);

      if (glint) {
        // sparse metallic fibre at a yarn crossing, sitting on the top yarn
        const g = hash2(i, j);
        if (g < glintRate && h > 0.55) {
          const local = warpH >= weftH ? pw : pe;
          glint[k] = Math.min(255, Math.round(255 * Math.pow(local, 3)));
        }
      }
    }
    yield;
  }
  return { height, shade, glint };
}

/* ------------------------------------------------------------------ */
/*  Height -> tangent-space normal map                                 */
/* ------------------------------------------------------------------ */

function* heightToNormals(height, W, H, strength, out, alphaSrc, wrap = false) {
  // out is Uint8Array(W*H*4), rows written bottom-first (flipY handled here)
  for (let y = 0; y < H; y++) {
    const yu = wrap ? (y - 1 + H) % H : Math.max(0, y - 1);
    const yd = wrap ? (y + 1) % H : Math.min(H - 1, y + 1);
    const orow = (H - 1 - y) * W;
    for (let x = 0; x < W; x++) {
      const xl = wrap ? (x - 1 + W) % W : Math.max(0, x - 1);
      const xr = wrap ? (x + 1) % W : Math.min(W - 1, x + 1);
      // image row y grows downward; texture v grows upward
      const dHdu = (height[y * W + xr] - height[y * W + xl]) * 0.5;
      const dHdv = (height[yu * W + x] - height[yd * W + x]) * 0.5;
      let nx = -dHdu * strength, ny = -dHdv * strength, nz = 1;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= inv; ny *= inv; nz *= inv;
      const o = (orow + x) * 4;
      out[o] = (nx * 0.5 + 0.5) * 255;
      out[o + 1] = (ny * 0.5 + 0.5) * 255;
      out[o + 2] = (nz * 0.5 + 0.5) * 255;
      out[o + 3] = alphaSrc ? alphaSrc[y * W + x] : 255;
    }
    yield;
  }
}

function dataTex(data, W, H, { srgb = false, repeat = false, anisotropy = 8 } = {}) {
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.flipY = false;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = anisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  else t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ */
/*  Card artwork (ink layer), drawn with Geist                        */
/*  (the page's own Geist, loaded before this runs)                    */
/* ------------------------------------------------------------------ */

/** The card's printed text (each line is shrunk to fit if it's long). */
export const CARD_TEXT = {
  org: 'Fabric Kit',
  year: '2026',
  name: 'Aditya S',
  role: 'Design Engineer',
  member: '0427',
  access: 'All areas',
  /** What the QR code in the corner opens; empty for no code. */
  qr: '',
  /** The holder's photo, loaded (an image or canvas), printed as a dot portrait; null for none. */
  photo: /** @type {HTMLImageElement | HTMLCanvasElement | null} */ (null),
  /** True when the photo is already a dot print (the team page's portraits): it goes on as it is. */
  printed: false,
};

/**
 * @param {number} W
 * @param {number} H
 * @param {Partial<typeof CARD_TEXT>} [text]
 * @param {string} [family] CSS font-family list for the ink (the page's Geist)
 */
function drawInk(W, H, text = {}, family = 'Geist, system-ui, sans-serif') {
  const t = { ...CARD_TEXT, ...text };
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);

  const u = W / 54; // px per mm
  const pad = 6.2 * u;
  const ink = (a) => `rgba(255,255,255,${a})`;
  const font = (w, px) => `${w} ${px}px ${family}`;
  g.textBaseline = 'alphabetic';
  // a long line shrinks to fit its room (the defaults all fit at their own size)
  const fit = (str, w, px, room, track = 0) => {
    g.font = font(w, px);
    g.letterSpacing = `${track * px}px`;
    const m = g.measureText(str).width;
    return m > room ? (px * room) / m : px;
  };

  // The layout of a membership card, stood on end: the mark and wordmark top
  // left, a small spaced-out label top right, the name and role, and along
  // the bottom the member number with "since" under it.
  const mono = (w, px) => `${w} ${px}px ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", Menlo, Consolas, monospace`;
  const caps = (str) => String(str ?? '').toUpperCase();

  // — top row: mark + wordmark, and the label
  const wordSize = 2.2 * u;
  const markSize = 3.3 * u;
  const baseY = pad + 2.4 * u;

  const tag = caps(t.year);
  const tagSize = 1.45 * u;
  g.font = mono(500, tagSize);
  g.letterSpacing = `${0.2 * tagSize}px`;
  g.textAlign = 'right';
  g.fillStyle = ink(0.62);
  g.fillText(tag, W - pad + 0.2 * tagSize, baseY - 0.25 * u);
  const tagW = tag ? g.measureText(tag).width + 2 * u : 0;
  g.textAlign = 'left';
  g.letterSpacing = '0px';

  // The mark and wordmark are embossed, as on a bank card: drawn again on
  // their own so the card can raise them out of its face.
  const ec = document.createElement('canvas');
  ec.width = W;
  ec.height = Math.ceil(baseY + 1.5 * u);
  const eg = ec.getContext('2d');
  const orgX = pad + markSize + 1.1 * u;
  for (const ctx of [g, eg]) {
    ctx.fillStyle = ctx === g ? ink(1) : '#fff';
    ctx.save();
    ctx.translate(pad, baseY - markSize * 0.8);
    ctx.scale(markSize / STUDIO1_LOGO.height, markSize / STUDIO1_LOGO.height);
    ctx.fill(new Path2D(STUDIO1_LOGO.mark.d), 'evenodd');
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
    ctx.font = font(600, fit(t.org, 600, wordSize, W - pad - orgX - tagW));
    ctx.letterSpacing = '0px';
    ctx.fillText(t.org, orgX, baseY);
  }

  // — name and role
  // the holder's photo as a dot print, above the name: each dot's size is
  // how light the photo is there, in the card's white ink
  if (t.photo) {
    const side = 26 * u;
    const px = pad;
    const py = H * 0.5 - side - 1.6 * u;
    // fine enough that the face reads at a glance and the dots show up close
    // (never finer than the print can hold: about three pixels a dot)
    const N = Math.max(48, Math.min(150, Math.floor((side - 2 * u) / 3))); // dots across
    // a fine frame round it, the dots set in from the frame
    const frame = 0.16 * u;
    const inset = 1.0 * u;
    const inner = side - 2 * inset;
    const cell = inner / N;
    const small = document.createElement('canvas');
    small.width = N;
    small.height = N;
    const sg = small.getContext('2d', { willReadFrequently: true });
    sg.imageSmoothingQuality = 'high';
    const iw = t.photo.naturalWidth || t.photo.width;
    const ih = t.photo.naturalHeight || t.photo.height;
    const crop = Math.min(iw, ih);
    // (a little above centre: faces sit high in a portrait)
    sg.drawImage(t.photo, (iw - crop) / 2, Math.max(0, (ih - crop) * 0.3), crop, crop, 0, 0, N, N);
    const data = sg.getImageData(0, 0, N, N).data;
    const lum = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) lum[i] = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
    // stretch to the photo's own range, so a dim or flat photo still prints with depth
    const sorted = Float32Array.from(lum).sort();
    const lo = sorted[Math.floor(sorted.length * 0.03)];
    const hi = Math.max(lo + 0.05, sorted[Math.floor(sorted.length * 0.995)]);
    const frameCorner = 2.6 * u;
    g.strokeStyle = ink(0.6);
    g.lineWidth = frame;
    g.beginPath();
    const frameW = t.printed ? PHOTO_W(u) : side;
    g.roundRect(px + frame / 2, py + frame / 2, frameW - frame, side - frame, frameCorner);
    g.stroke();
    const corner = frameCorner - inset * 0.6;
    g.fillStyle = ink(1);
    // A team page portrait (printed) goes on as it is, in its own colours:
    // drawn by photoPrint below, not in the ink.
    for (let y = 0; y < N && !t.printed; y++) {
      for (let x = 0; x < N; x++) {
        const cx = (x + 0.5) * cell;
        const cy = (y + 0.5) * cell;
        // rounded corners: leave out the dots beyond them
        const dx = Math.max(corner - cx, cx - (inner - corner), 0);
        const dy = Math.max(corner - cy, cy - (inner - corner), 0);
        if (dx * dx + dy * dy > corner * corner) continue;
        const v = Math.min(1, Math.max(0, (lum[y * N + x] - lo) / (hi - lo)));
        // a gentle S-curve for depth; a dot's area follows the tone, and the
        // lightest parts close up into solid ink
        const curve = 0.4 * v + 0.6 * v * v * (3 - 2 * v);
        // (held back a little, so skin keeps its shading instead of printing solid)
        const tone = Math.pow(curve, 1.45) * 0.86;
        const r = cell * 0.72 * Math.sqrt(tone);
        if (r < cell * 0.12) continue;
        g.beginPath();
        g.arc(px + inset + cx, py + inset + cy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  const nameSize = 7.4 * u;
  g.fillStyle = ink(1);
  const nameFit = fit(t.name, 600, nameSize, W - 2 * pad + 0.3 * u, -0.04);
  g.font = font(600, nameFit);
  g.letterSpacing = `${-0.04 * nameFit}px`;
  const nameY = H * 0.5 + nameSize * 0.95;
  g.fillText(t.name, pad - 0.3 * u, nameY);

  const roleFit = fit(t.role, 400, 2.6 * u, W - 2 * pad, -0.01);
  g.font = font(400, roleFit);
  g.letterSpacing = `${-0.01 * roleFit}px`;
  g.fillStyle = ink(0.72);
  g.fillText(t.role, pad, nameY + 4.8 * u);

  // — bottom: the member number, and since when
  const by = H - pad;
  // a QR code in the bottom right corner, on its own: just the modules, in
  // the card's white ink, no plate or line round it (phone cameras read a
  // light-on-dark code; the card's dark round it is the clear margin)
  const qr = t.qr ? qrModules(t.qr) : null;
  if (qr) {
    const cell = Math.max(1, Math.floor((11 * u) / qr.length));
    const full = cell * qr.length;
    const qx = Math.round(W - pad - full);
    const qy = Math.round(by - full + 0.3 * u);
    g.fillStyle = ink(1);
    for (let y = 0; y < qr.length; y++) {
      for (let x = 0; x < qr.length; x++) {
        if (qr[y][x]) g.fillRect(qx + x * cell, qy + y * cell, cell, cell);
      }
    }
  }
  const idSize = 2.25 * u;
  g.fillStyle = ink(0.96);
  g.font = mono(500, fit(caps(t.member), 500, idSize, W - 2 * pad, 0.06));
  g.letterSpacing = `${0.06 * idSize}px`;
  g.fillText(caps(t.member), pad, by - 3.3 * u);

  const sinceSize = 1.5 * u;
  g.fillStyle = ink(0.55);
  g.font = mono(500, fit(caps(t.access), 500, sinceSize, W - 2 * pad, 0.2));
  g.letterSpacing = `${0.2 * sinceSize}px`;
  g.fillText(caps(t.access), pad, by);
  g.letterSpacing = '0px';

  return { data: g.getImageData(0, 0, W, H).data, emboss: { data: eg.getImageData(0, 0, W, ec.height).data, rows: ec.height } };
}

/** A box blur of a mask's first `rows` rows (r pixels each way), run twice: a soft, round-shouldered ramp. */
function blurMask(src, W, rows, r) {
  let a = Float32Array.from(src);
  const b = new Float32Array(a.length);
  const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < rows; y++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += a[y * W + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        b[y * W + x] = acc / n;
        acc += a[y * W + Math.min(W - 1, x + r + 1)] - a[y * W + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[Math.min(rows - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < rows; y++) {
        a[y * W + x] = acc / n;
        acc += b[Math.min(rows - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x];
      }
    }
  }
  return a;
}

/* ------------------------------------------------------------------ */
/*  Card                                                               */
/* ------------------------------------------------------------------ */

function roundedBoxSdf(px, py, hx, hy, r) {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}

/** Approximate arc-length coordinate along a rounded rect (for stitch dashes). */
function perimeterParam(px, py, hx, hy, r) {
  const ax = Math.abs(px), ay = Math.abs(py);
  const sx = hx - r, sy = hy - r;
  if (ax <= sx) return px + 10000 * (py > 0 ? 1 : 0);
  if (ay <= sy) return py + 20000 * (px > 0 ? 1 : 0);
  const ang = Math.atan2(ay - sy, ax - sx);
  return ang * r + 30000 + (px > 0 ? 1000 : 0) + (py > 0 ? 2000 : 0);
}

/** Run a bake to the end, in one go. */
function drain(gen) {
  for (;;) { const r = gen.next(); if (r.done) return r.value; }
}

/** The photo box's width for a team portrait: the team page's 4 : 4.4 cards. */
const PHOTO_W = (u) => (26 * u) / 1.1;

/**
 * The team page portrait, exactly as on the team page (the same picture on
 * the same light card, nothing laid over it), in the box above the name.
 * RGBA, rows bottom-up like the other maps; null when there's none.
 */
function photoPrint(W, H, text = {}) {
  const t = { ...CARD_TEXT, ...text };
  if (!t.photo || !t.printed) return null;
  const u = W / 54;
  const pad = 6.2 * u;
  const side = 26 * u;
  const px = pad;
  const py = H * 0.5 - side - 1.6 * u;
  const inset = 1.0 * u;
  const bw = PHOTO_W(u) - 2 * inset, bh = side - 2 * inset;
  const corner = 2.6 * u - inset * 0.6;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.save();
  g.beginPath();
  g.roundRect(px + inset, py + inset, bw, bh, corner);
  g.clip();
  // a light ground behind them, lighter than the team card's so they stand clear
  const ground = g.createLinearGradient(0, py + inset, 0, py + inset + bh);
  ground.addColorStop(0, '#fbfaf8');
  ground.addColorStop(1, '#f1eee9');
  g.fillStyle = ground;
  g.fillRect(px + inset, py + inset, bw, bh);
  // the picture, covering the box from the top (as object-cover object-top)
  const iw = t.photo.naturalWidth || t.photo.width;
  const ih = t.photo.naturalHeight || t.photo.height;
  const k = Math.max(bw / iw, bh / ih);
  g.imageSmoothingQuality = 'high';
  g.drawImage(t.photo, px + inset + (bw - iw * k) / 2, py + inset, iw * k, ih * k);
  g.restore();
  const src = g.getImageData(0, 0, W, H).data;
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) out.set(src.subarray(y * W * 4, (y + 1) * W * 4), (H - 1 - y) * W * 4);
  return out;
}

/**
 * The card's textures, baked in one go (it blocks for a moment: about 0.2 s at 1024 wide, 0.9 s at 2048).
 * @param {number} W
 * @param {number} H
 * @param {{ text?: Partial<typeof CARD_TEXT>, family?: string }} [opts]
 */
export function buildCardTextures(W, H, opts) {
  return drain(cardTextures(W, H, opts));
}

/**
 * The same, baked a few milliseconds at a time between frames, so the page never stalls.
 * Resolves to null if `isCancelled()` turns true on the way.
 */
export function buildCardTexturesSliced(W, H, opts, isCancelled = () => false) {
  return runSliced(cardTextures(W, H, opts), isCancelled);
}

/** The strap's, a few milliseconds at a time. */
export function buildStrapTexturesSliced(isCancelled = () => false) {
  return runSliced(strapTextures(), isCancelled);
}

/**
 * Hand the main thread back for a moment (input, a frame) and carry on: a MessageChannel
 * message, which unlike setTimeout(0) isn't held back 4 ms each time.
 */
export function yieldToPage() {
  return new Promise((res) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => { ch.port1.close(); res(); };
    ch.port2.postMessage(0);
  });
}

async function runSliced(gen, isCancelled) {
  for (;;) {
    const until = performance.now() + 8;
    for (;;) {
      const r = gen.next();
      if (r.done) return r.value;
      if (performance.now() > until) break;
    }
    await yieldToPage();
    if (isCancelled()) return null;
  }
}

// A Studio1 card is a printed card, not cloth: a smooth face with a rounded
// edge, no weave and no topstitch border. (The lanyard it hangs from is woven.)
const STITCHED = false;
const WOVEN = false;

function* cardTextures(W, H, { text, family } = {}) {
  const u = W / 54;
  const pitch = W / 118; // ≈ 22 yarns per cm
  // No metallic specks on a Studio1 card: a rate too small to place any, but
  // still above 0 so the (empty) glint map is made and nothing reads as metal.
  const { height, shade, glint } = yield* weaveField(W, H, pitch, 7, { glintRate: Number.MIN_VALUE });
  const drawn = drawInk(W, H, text, family);
  const inkData = drawn.data;
  // the embossed logo: a raised face with rounded shoulders, and a faint
  // shadow it throws down and to the right onto the card
  const eRows = drawn.emboss.rows;
  const eMask = new Float32Array(W * eRows);
  for (let i = 0; i < eMask.length; i++) eMask[i] = drawn.emboss.data[i * 4 + 3] / 255;
  const eRise = blurMask(eMask, W, eRows, Math.max(1, Math.round(0.07 * u)));
  const eShade = blurMask(eMask, W, eRows, Math.max(1, Math.round(0.22 * u)));
  const eOff = Math.max(1, Math.round(0.14 * u));
  const photoData = photoPrint(W, H, text);

  const detail = new Uint8Array(W * H * 4); // r: shade, g: ink, b: stitch
  const alphaFull = new Uint8Array(W * H);

  const hx = W / 2, hy = H / 2;
  const R = 3.4 * u;
  const inset = 2.1 * u;
  const stitchW = 0.32 * u;
  const stitchPeriod = 2.9 * u;
  const stitchLen = 2.25 * u;
  const rIn = R - inset;
  const fray = makeNoiseGrid(512, 8, mulberry32(3));

  for (let y = 0; y < H; y++) {
    const py = y + 0.5 - hy;
    for (let x = 0; x < W; x++) {
      const px = x + 0.5 - hx;
      const k = y * W + x;
      const sd = roundedBoxSdf(px, py, hx, hy, R);
      // edge distance with a little frayed irregularity
      const pp = perimeterParam(px, py, hx, hy, R);
      // (cloth frays a little along its edge; a card is cut clean)
      let e = -sd + (WOVEN ? (fray(pp / (0.25 * u), 0) - 0.5) * 0.12 * u : 0);

      let h = WOVEN ? height[k] : 0.5;
      let sh = WOVEN ? shade[k] : 0.55; // as deep as the cloth was, so black stays black
      if (y < eRows) {
        h += 0.42 * eRise[k];
        const sy = y - eOff, sx = x - eOff;
        const cast = sy >= 0 && sx >= 0 ? eShade[sy * W + sx] : 0;
        sh *= 1 - 0.55 * Math.max(0, cast - eRise[k]);
      }

      // printed ink: sits on yarn tops, thins in the gaps
      const inkA = inkData[k * 4] / 255;
      let ink = 0;
      if (inkA > 0.003) {
        const cover = Math.min(1, Math.max(0, (h - 0.04) / 0.32));
        ink = inkA * (0.55 + 0.45 * cover);
        // on a smooth card the print lies flat
        if (WOVEN) h = h + inkA * 0.16 * (1.0 - 0.5 * h);
      }

      // hem: puffed double layer outside the stitch line, rolled edge
      const dS = e - inset;
      if (WOVEN && e < inset + 0.6 * u) {
        const hemPuff = Math.max(0, Math.min(1, e / (0.6 * u))) * Math.max(0, Math.min(1, -dS / (0.35 * u)));
        h += 0.35 * hemPuff;
      }
      if (STITCHED) h -= 0.55 * Math.exp(-(dS * dS) / (0.18 * u * 0.18 * u)); // stitch pulls fabric in
      const roll = Math.max(0, Math.min(1, e / ((WOVEN ? 0.55 : 0.3) * u)));
      h *= 0.35 + 0.65 * Math.sqrt(roll);
      sh *= WOVEN ? 0.55 + 0.45 * Math.sqrt(roll) : 0.85 + 0.15 * Math.sqrt(roll);

      // topstitch
      let stitch = 0;
      if (STITCHED && Math.abs(dS) < stitchW) {
        const sp = perimeterParam(px, py, hx - inset, hy - inset, rIn);
        let q = sp % stitchPeriod;
        if (q < 0) q += stitchPeriod;
        if (q < stitchLen) {
          const along = Math.pow(Math.sin((Math.PI * q) / stitchLen), 0.3);
          const a = dS / stitchW;
          const prof = Math.sqrt(Math.max(0, 1 - a * a)) * along;
          const twist = 0.85 + 0.15 * Math.sin(Math.PI * 2 * (q / (0.28 * u) + a * 0.6));
          const hs = 0.25 + prof * 1.25 * twist;
          if (prof > 0.02 && hs > h) {
            h = hs;
            stitch = Math.min(1, prof * 3);
            sh = (0.45 + 0.55 * prof) * twist;
          }
        }
      }

      const a = Math.max(0, Math.min(1, e + 0.5));
      alphaFull[k] = a * 255;
      height[k] = h;

      const o = ((H - 1 - y) * W + x) * 4;
      detail[o] = Math.min(255, sh * 255);
      detail[o + 1] = Math.min(255, ink * 255);
      detail[o + 2] = stitch * 255;
      detail[o + 3] = 255;
    }
    yield;
  }

  const normals = new Uint8Array(W * H * 4);
  // (the slope is per pixel, so a smaller bake needs proportionally less: same relief at any size)
  yield* heightToNormals(height, W, H, 7.5 * (W / 2048), normals, glint);

  // quarter-res alpha for alpha-tested shadows and coverage
  const AW = W >> 1, AH = H >> 1;
  const alpha = new Uint8Array(AW * AH * 4);
  for (let y = 0; y < AH; y++) {
    for (let x = 0; x < AW; x++) {
      const sx = x * 2, sy = y * 2;
      const v = (alphaFull[sy * W + sx] + alphaFull[sy * W + sx + 1] + alphaFull[(sy + 1) * W + sx] + alphaFull[(sy + 1) * W + sx + 1]) >> 2;
      const o = ((AH - 1 - y) * AW + x) * 4;
      alpha[o] = alpha[o + 1] = alpha[o + 2] = v;
      alpha[o + 3] = 255;
    }
  }

  return {
    detail: dataTex(detail, W, H, { anisotropy: 16 }),
    normal: dataTex(normals, W, H, { anisotropy: 16 }),
    alpha: dataTex(alpha, AW, AH),
    // (an empty pixel when there's no team portrait)
    photo: photoData ? dataTex(photoData, W, H, { srgb: true, anisotropy: 16 }) : dataTex(new Uint8Array(4), 1, 1, { srgb: true }),
  };
}

/* ------------------------------------------------------------------ */
/*  Lanyard strap (tiles along its length)                             */
/* ------------------------------------------------------------------ */

export function buildStrapTextures() {
  return drain(strapTextures());
}

function* strapTextures() {
  const S = 512;
  const pitch = 16; // 32 yarns per tile (tile = 1.6 cm)
  const { height, shade } = yield* weaveField(S, S, pitch, 19);

  const color = new Uint8Array(S * S * 4);
  const edge = 0.075; // selvedge stitch line position (fraction of width)
  const sw = 4.5;
  const period = 128, len = 100;
  const base = [0.86, 0.13, 0.006]; // Studio1 orange (#f97316, linear)
  // "Studio1" with its mark, printed along the strap once per tile.
  const print = document.createElement('canvas');
  print.width = S;
  print.height = S;
  const pg = print.getContext('2d');
  pg.fillStyle = '#000';
  pg.fillRect(0, 0, S, S);
  pg.translate(S / 2, S / 2);
  pg.rotate(-Math.PI / 2);
  pg.fillStyle = '#fff';
  const markPx = 92;
  const wordPx = 78;
  pg.font = `700 ${wordPx}px ${getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'}`;
  pg.textBaseline = 'middle';
  const wordW = pg.measureText('Studio1').width;
  const runW = markPx + 26 + wordW;
  pg.save();
  pg.translate(-runW / 2, -markPx / 2);
  pg.scale(markPx / STUDIO1_LOGO.height, markPx / STUDIO1_LOGO.height);
  pg.fill(new Path2D(STUDIO1_LOGO.mark.d), 'evenodd');
  pg.restore();
  pg.fillText('Studio1', -runW / 2 + markPx + 26, 4);
  const printed = pg.getImageData(0, 0, S, S).data;
  const white = [0.9, 0.9, 0.88];
  const thread = [0.9, 0.9, 0.88]; // white stitching

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      let h = height[k];
      let sh = shade[k];
      let col = base;

      // ribbed selvedge stitching both sides
      for (const ex of [edge * S, (1 - edge) * S]) {
        const d = x + 0.5 - ex;
        h -= 0.35 * Math.exp(-(d * d) / 40);
        if (Math.abs(d) < sw) {
          const q = (y + (ex > S / 2 ? 50 : 0)) % period;
          if (q < len) {
            const along = Math.pow(Math.sin((Math.PI * q) / len), 0.3);
            const a = d / sw;
            const prof = Math.sqrt(1 - a * a) * along;
            const hs = 0.3 + prof * 1.2;
            if (hs > h) {
              h = hs;
              sh = 0.5 + 0.5 * prof;
              col = thread;
            }
          }
        }
      }
      // rolled long edges
      const ed = Math.min(x, S - 1 - x) / 14;
      if (ed < 1) { h *= 0.4 + 0.6 * ed; sh *= 0.5 + 0.5 * ed; }

      height[k] = h;
      const o = ((S - 1 - y) * S + x) * 4;
      // write linear → sRGB 8-bit
      for (let c = 0; c < 3; c++) {
        const m = col === thread ? 0 : printed[k * 4] / 255;
        const lin = (col[c] * (1 - m) + white[c] * m) * sh;
        color[o + c] = Math.min(255, Math.round(Math.pow(lin, 1 / 2.2) * 255));
      }
      color[o + 3] = 255;
    }
  }

  const normals = new Uint8Array(S * S * 4);
  yield* heightToNormals(height, S, S, 6.0, normals, null, true);
  return {
    color: dataTex(color, S, S, { srgb: true, repeat: true, anisotropy: 16 }),
    normal: dataTex(normals, S, S, { repeat: true, anisotropy: 16 }),
  };
}
