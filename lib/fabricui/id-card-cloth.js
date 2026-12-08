export const CARD_W = 5.4;
export const CARD_H = 8.56;

export class FabricSim {
  constructor() {
    // ---- card grid
    this.CX = 29;
    this.CY = 45;
    const dx = CARD_W / (this.CX - 1);
    const dy = CARD_H / (this.CY - 1);
    this.cardTop = 3.95;

    // ---- strap grid (shares bottom row with card top centre)
    this.SC = 9; // columns, same spacing as the card
    this.SR = 38; // rows above the card
    this.strapDy = 0.3;
    this.sx0 = (this.CX - this.SC) >> 1;

    const cardN = this.CX * this.CY;
    const N = cardN + this.SC * this.SR;
    this.N = N;
    this.cardN = cardN;
    this.p = new Float32Array(N * 3);
    this.o = new Float32Array(N * 3);
    this.w = new Float32Array(N).fill(1);

    const card = (r, c) => r * this.CX + c;
    const strap = (r, c) => (r === this.SR ? card(0, this.sx0 + c) : cardN + r * this.SC + c);
    this.cardIdx = card;
    this.strapIdx = strap;

    for (let r = 0; r < this.CY; r++)
      for (let c = 0; c < this.CX; c++) {
        const i = card(r, c) * 3;
        this.p[i] = -CARD_W / 2 + c * dx;
        this.p[i + 1] = this.cardTop - r * dy;
      }
    for (let r = 0; r < this.SR; r++)
      for (let c = 0; c < this.SC; c++) {
        const i = strap(r, c) * 3;
        this.p[i] = -CARD_W / 2 + (this.sx0 + c) * dx;
        this.p[i + 1] = this.cardTop + (this.SR - r) * this.strapDy;
      }
    this.o.set(this.p);

    this.anchors = [];
    for (let c = 0; c < this.SC; c++) {
      const id = strap(0, c);
      this.w[id] = 0;
      this.anchors.push({ id, x: this.p[id * 3], y: this.p[id * 3 + 1], z: 0 });
    }

    // ---- constraints
    const A = [], B = [], K = [];
    const add = (a, b, k) => { A.push(a); B.push(b); K.push(k); };
    for (let r = 0; r < this.SR; r++)
      for (let c = 0; c < this.SC; c++) {
        add(strap(r, c), strap(r + 1, c), 1);
        if (c < this.SC - 1) add(strap(r, c), strap(r, c + 1), 1);
        if (c < this.SC - 1) { add(strap(r, c), strap(r + 1, c + 1), 0.9); add(strap(r, c + 1), strap(r + 1, c), 0.9); }
        if (r + 2 <= this.SR) add(strap(r, c), strap(r + 2, c), 0.3);
        if (c + 2 < this.SC) add(strap(r, c), strap(r, c + 2), 0.8);
      }
    for (let r = 0; r < this.CY; r++)
      for (let c = 0; c < this.CX; c++) {
        if (c < this.CX - 1) add(card(r, c), card(r, c + 1), 1);
        if (r < this.CY - 1) add(card(r, c), card(r + 1, c), 1);
        if (c < this.CX - 1 && r < this.CY - 1) {
          add(card(r, c), card(r + 1, c + 1), 1);
          add(card(r, c + 1), card(r + 1, c), 1);
        }
        if (c + 2 < this.CX) add(card(r, c), card(r, c + 2), 1);
        if (r + 2 < this.CY) add(card(r, c), card(r + 2, c), 1);
      }
    this.cA = Int32Array.from(A);
    this.cB = Int32Array.from(B);
    this.cK = Float32Array.from(K);
    this.cR = new Float32Array(A.length);
    for (let k = 0; k < A.length; k++) this.cR[k] = this.dist(A[k], B[k]);

    // ---- tethers to pinned anchors only (geodesic: down the strap, then across the card)
    const TA = [], TB = [], TG = [];
    for (let r = 1; r <= this.SR; r++)
      for (let c = 0; c < this.SC; c++) { TA.push(strap(0, c)); TB.push(strap(r, c)); TG.push(this.dist(strap(0, c), strap(r, c))); }
    for (let r = 1; r < this.CY; r++)
      for (let c = 0; c < this.CX; c++) {
        const sc = Math.min(this.SC - 1, Math.max(0, c - this.sx0));
        TA.push(strap(0, sc)); TB.push(card(r, c));
        TG.push(this.dist(strap(0, sc), strap(this.SR, sc)) + this.dist(card(0, this.sx0 + sc), card(r, c)));
      }
    this.tA = Int32Array.from(TA);
    this.tB = Int32Array.from(TB);
    this.tR = new Float32Array(TA.length);
    for (let k = 0; k < TA.length; k++) this.tR[k] = TG[k] * 1.002;

    // ---- rest shape (for shape matching)
    this.rest = new Float32Array(cardN * 3);
    let mx = 0, my = 0;
    for (let k = 0; k < cardN; k++) { mx += this.p[k * 3]; my += this.p[k * 3 + 1]; }
    mx /= cardN; my /= cardN;
    for (let k = 0; k < cardN; k++) {
      this.rest[k * 3] = this.p[k * 3] - mx;
      this.rest[k * 3 + 1] = this.p[k * 3 + 1] - my;
    }

    // ---- tuning
    this.gravity = -330;
    this.damping = 0.988;
    this.swingDamping = 0.06; // extra damping on the card's centre-of-mass velocity
    this.iterations = 8;
    this.shapeK = 0.32; // stiffness toward the flat card (below ~0.3 a fold by the seam can buzz forever)
    this.shapeScale = 1; // eased down while pinching so fabric can wrinkle locally
    this.rigid = false; // a stiff card instead of cloth: every step ends flat, so nothing printed on it bends
    this.faceRate = 0.035; // per step: how quickly it turns back to face you
    this.faceMaxSpeed = 2.4; // rad/s cap on that turn
    this.breath = 0; // idle drift (0 = hangs perfectly still)
    this.offsetY = 0; // entrance offset
    this.time = 0;

    this.windForce = [0, 0, 0];
    this.normals = null; // card normals (Float32Array) supplied by renderer
    this.grab = null;
    this.brush = { x: 0, y: 0, z: 0, vx: 0, vy: 0, amt: 0 };
    this.frame = { cx: 0, cy: 0, cz: 0, ux: 1, uy: 0, uz: 0, vx: 0, vy: 1, vz: 0 };
    this.spinTarget = 0; // angular velocity (rad/s, about +y) requested while dragging
    this.frameAccel = 0; // pseudo-force from the entrance motion
    this.flutterSoft = 0.96; // how much the free hem relaxes in full wind
    this.gustWave = 320; // travelling gust strength (accel along the normal)
    this.flutter = 0; // 0..1 — how much the wind is blowing (softens the card, adds travelling gusts)
  }

  dist(a, b) {
    const p = this.p;
    const dx = p[b * 3] - p[a * 3], dy = p[b * 3 + 1] - p[a * 3 + 1], dz = p[b * 3 + 2] - p[a * 3 + 2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  /** Rigidly move the whole sheet (used for the entrance). */
  translateY(dy) {
    for (let k = 0; k < this.N; k++) { this.p[k * 3 + 1] += dy; this.o[k * 3 + 1] += dy; }
    this.offsetY += dy;
  }

  /** Rotate the whole sheet about the vertical axis (entrance twist). */
  /** A push about the vertical axis (w rad/s, over one step dt): the card swings round, then eases back to face you. */
  nudgeSpin(w, dt) {
    const a = -w * dt, c = Math.cos(a), s = Math.sin(a), o = this.o;
    for (let k = 0; k < this.cardN; k++) {
      const x = o[k * 3], z = o[k * 3 + 2];
      o[k * 3] = x * c + z * s;
      o[k * 3 + 2] = -x * s + z * c;
    }
  }

  yaw(a) {
    const c = Math.cos(a), s = Math.sin(a);
    for (const arr of [this.p, this.o])
      for (let k = 0; k < this.N; k++) {
        const x = arr[k * 3], z = arr[k * 3 + 2];
        arr[k * 3] = x * c + z * s;
        arr[k * 3 + 2] = -x * s + z * c;
      }
    for (const a2 of this.anchors) { a2.x = this.p[a2.id * 3]; a2.z = this.p[a2.id * 3 + 2]; }
  }

  /** Best-fit rigid frame of the card (centre + in-plane axes). */
  computeFrame() {
    const { p, CX, CY, cardN } = this;
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < cardN; i++) { cx += p[i * 3]; cy += p[i * 3 + 1]; cz += p[i * 3 + 2]; }
    cx /= cardN; cy /= cardN; cz /= cardN;
    let lx = 0, ly = 0, lz = 0, rx = 0, ry = 0, rz = 0;
    for (let r = 0; r < CY; r++) {
      const a = r * CX * 3, b = (r * CX + CX - 1) * 3;
      lx += p[a]; ly += p[a + 1]; lz += p[a + 2];
      rx += p[b]; ry += p[b + 1]; rz += p[b + 2];
    }
    let tx = 0, ty = 0, tz = 0, bx = 0, by = 0, bz = 0;
    for (let c = 0; c < CX; c++) {
      const a = c * 3, b = ((CY - 1) * CX + c) * 3;
      tx += p[a]; ty += p[a + 1]; tz += p[a + 2];
      bx += p[b]; by += p[b + 1]; bz += p[b + 2];
    }
    let ux = rx - lx, uy = ry - ly, uz = rz - lz;
    let l = Math.hypot(ux, uy, uz) || 1;
    ux /= l; uy /= l; uz /= l;
    let vx = tx - bx, vy = ty - by, vz = tz - bz;
    const d = vx * ux + vy * uy + vz * uz;
    vx -= d * ux; vy -= d * uy; vz -= d * uz;
    l = Math.hypot(vx, vy, vz) || 1;
    vx /= l; vy /= l; vz /= l;
    const f = this.frame;
    f.cx = cx; f.cy = cy; f.cz = cz; f.ux = ux; f.uy = uy; f.uz = uz; f.vx = vx; f.vy = vy; f.vz = vz;
    return f;
  }

  shapeMatch(k, dt, soft = 0) {
    const { p, w, cardN, rest, CX, CY } = this;
    let { cx, cy, cz, ux, uy, uz, vx, vy, vz } = this.computeFrame();
    const g = this.grab;

    // Steer the target frame about the vertical axis instead of pushing particles:
    // at rest it eases back to face the viewer; held, it follows your swipe and
    // twists about your fingers.
    const theta = Math.atan2(uz, ux);
    let a, px = cx, pz = cz;
    if (g) {
      a = this.spinTarget * dt;
      const gi = g.ids[g.center] * 3;
      px = p[gi]; pz = p[gi + 2];
    } else {
      // ease back to face the viewer, but never faster than a calm turn
      const maxA = this.faceMaxSpeed * dt;
      a = Math.max(-maxA, Math.min(maxA, theta * this.faceRate));
    }
    if (a !== 0) {
      const ca = Math.cos(a), sa = Math.sin(a);
      const rx = (x, z) => x * ca + z * sa, rz = (x, z) => -x * sa + z * ca;
      let t1 = rx(ux, uz), t2 = rz(ux, uz); ux = t1; uz = t2;
      t1 = rx(vx, vz); t2 = rz(vx, vz); vx = t1; vz = t2;
      const dx = cx - px, dz = cz - pz;
      cx = px + rx(dx, dz); cz = pz + rz(dx, dz);
    }
    for (let i = 0; i < cardN; i++) {
      if (w[i] === 0) continue;
      let ki = k;
      // fabric right around the fingers is free to bunch up
      if (g) ki *= 1 - g.wt[i] * 0.9;
      // in wind the free hem loosens most; the seam stays crisp
      if (soft > 0) {
        const fr = Math.floor(i / CX) / (CY - 1);
        ki *= 1 - soft * fr * Math.sqrt(fr);
      }
      const ox = rest[i * 3], oy = rest[i * 3 + 1];
      p[i * 3] += (cx + ux * ox + vx * oy - p[i * 3]) * ki;
      p[i * 3 + 1] += (cy + uy * ox + vy * oy - p[i * 3 + 1]) * ki;
      p[i * 3 + 2] += (cz + uz * ox + vz * oy - p[i * 3 + 2]) * ki;
    }
  }

  step(dt) {
    const { p, o, w, cardN } = this;
    this.time += dt;
    const t = this.time;

    // anchors: essentially still, a whisper of drift
    const b = this.breath;
    for (const a of this.anchors) {
      const i = a.id * 3;
      p[i] = a.x + Math.sin(t * 0.31) * 0.03 * b;
      p[i + 1] = a.y + this.offsetY;
      p[i + 2] = a.z + Math.sin(t * 0.23 + 1.3) * 0.04 * b;
      o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2];
    }


    // centre-of-mass velocity of the card
    let vx = 0, vy = 0, vz = 0;
    for (let k = 0; k < cardN; k++) {
      const i = k * 3;
      vx += p[i] - o[i]; vy += p[i + 1] - o[i + 1]; vz += p[i + 2] - o[i + 2];
    }
    vx /= cardN; vy /= cardN; vz /= cardN;
    const sd = this.swingDamping;

    // hover brush (fades on its own)
    const br = this.brush;
    br.amt *= Math.exp(-dt * 6);
    const brushOn = br.amt > 0.002;

    const g = this.gravity * dt * dt;
    const dt2 = dt * dt;
    const n = this.normals;
    const [wx, wy, wz] = this.windForce;
    const damp = this.damping;
    const fl = this.flutter;
    for (let k = 0; k < this.N; k++) {
      if (w[k] === 0) continue;
      const i = k * 3;
      let ux = (p[i] - o[i]) * damp, uy = (p[i + 1] - o[i + 1]) * damp, uz = (p[i + 2] - o[i + 2]) * damp;
      o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2];
      let ax = 0, ay = 0, az = 0;
      if (k < cardN) {
        ux -= vx * sd; uy -= vy * sd; uz -= vz * sd;
        if (n) {
          let d = n[i] * wx + n[i + 1] * wy + n[i + 2] * wz;
          // gusts travel across the cloth (zero-mean, strongest at the free hem)
          if (fl > 0) {
            const fr = Math.floor(k / this.CX) / (this.CY - 1);
            const wave = 0.65 * Math.sin(p[i] * 1.5 + p[i + 1] * 0.8 - t * 6.5) + 0.35 * Math.sin(p[i] * -0.8 + p[i + 1] * 1.9 - t * 9.7);
            d += fl * this.gustWave * wave * (0.25 + 0.75 * fr);
          }
          ax = n[i] * d; ay = n[i + 1] * d; az = n[i + 2] * d;
        }
        if (brushOn) {
          const ddx = p[i] - br.x, ddy = p[i + 1] - br.y;
          const f = br.amt * Math.exp(-(ddx * ddx + ddy * ddy) / 1.1);
          if (f > 1e-4) { ax += br.vx * f; ay += br.vy * f * 0.5; az -= f * 26; }
        }
      }
      ay -= this.frameAccel * 0.5;
      p[i] += ux + ax * dt2;
      p[i + 1] += uy + g + ay * dt2;
      p[i + 2] += uz + az * dt2;
    }

    // ---- pinch: a fingertip-sized patch of fabric follows the pointer
    const gr = this.grab;
    if (gr) {
      // pulling further meets more resistance (fabric + strap), never runaway
      let Dx = gr.tx - gr.sx, Dy = gr.ty - gr.sy, Dz = gr.tz - gr.sz;
      const L = Math.hypot(Dx, Dy, Dz);
      if (L > 1e-5) {
        const s = (gr.maxL * Math.tanh(L / gr.maxL)) / L;
        Dx *= s; Dy *= s; Dz *= s;
      }
      // ease the applied offset for a soft, fabric-like response
      gr.dx += (Dx * 0.65 - gr.dx) * 0.18; gr.dy += (Dy - gr.dy) * 0.18; gr.dz += (Dz - gr.dz) * 0.18;
      // patch keeps its woven shape in the card's current orientation, anchored at the fingers
      const f = this.frame;
      const Gx = gr.sx + gr.dx, Gy = gr.sy + gr.dy, Gz = gr.sz + gr.dz;
      const rest = this.rest;
      for (let j = 0; j < gr.ids.length; j++) {
        const id = gr.ids[j], i = id * 3;
        const rx = rest[i] - gr.rx, ry = rest[i + 1] - gr.ry;
        const k = 0.5 * gr.wts[j];
        p[i] += (Gx + f.ux * rx + f.vx * ry - p[i]) * k;
        p[i + 1] += (Gy + f.uy * rx + f.vy * ry - p[i + 1]) * k;
        p[i + 2] += (Gz + f.uz * rx + f.vz * ry - p[i + 2]) * k;
      }
    }

    // ---- constraints
    const { cA, cB, cR, cK } = this;
    const M = cA.length;
    for (let it = 0; it < this.iterations; it++) {
      for (let k = 0; k < M; k++) {
        const a = cA[k], bb = cB[k];
        const wa = w[a], wb = w[bb];
        const ws = wa + wb;
        if (ws === 0) continue;
        const ia = a * 3, ib = bb * 3;
        const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < 1e-9) continue;
        const s = ((d - cR[k]) / (d * ws)) * cK[k];
        p[ia] += dx * s * wa; p[ia + 1] += dy * s * wa; p[ia + 2] += dz * s * wa;
        p[ib] -= dx * s * wb; p[ib + 1] -= dy * s * wb; p[ib + 2] -= dz * s * wb;
      }
    }

    // shape matching; eased back in after a release so nothing snaps
    const targetScale = gr ? 0.75 : 1;
    this.shapeScale += (targetScale - this.shapeScale) * (gr ? 0.1 : 0.02);
    this.shapeMatch(this.shapeK * this.shapeScale, dt, this.flutterSoft * this.flutter);

    const { tA, tB, tR } = this;
    for (let k = 0; k < tA.length; k++) {
      const bb = tB[k];
      if (w[bb] === 0) continue;
      const ia = tA[k] * 3, ib = bb * 3;
      const dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > tR[k]) {
        const s = tR[k] / d;
        p[ib] = p[ia] + dx * s; p[ib + 1] = p[ia + 1] + dy * s; p[ib + 2] = p[ia + 2] + dz * s;
      }
    }

    for (let k = 0; k < this.N; k++) {
      const i = k * 3 + 2;
      if (p[i] < -7.5) p[i] = -7.5;
    }

    // a stiff card: whatever the strap and the swing did to it, it ends the step flat
    if (this.rigid) this.shapeMatch(1, dt, 0);
  }

  /** Hover: the pointer brushes the fabric like a breath of air. */
  stroke(x, y, z, vx, vy) {
    const br = this.brush;
    const sp = Math.min(1, Math.hypot(vx, vy) / 25);
    br.x = x; br.y = y; br.z = z;
    br.vx = Math.max(-40, Math.min(40, vx)) * 0.9;
    br.vy = Math.max(-40, Math.min(40, vy)) * 0.9;
    br.amt = Math.max(br.amt, sp);
  }

  /** Pinch a soft patch of fabric around the hit point. */
  startGrab(x, y, z) {
    const R = 1.05; // ~1 cm fingertip patch
    const ids = [], wts = [];
    const wt = new Float32Array(this.cardN);
    for (let k = 0; k < this.cardN; k++) {
      const i = k * 3;
      const dx = this.p[i] - x, dy = this.p[i + 1] - y, dz = this.p[i + 2] - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R * R * 4) continue;
      const f = Math.exp(-d2 / (R * R * 0.55));
      if (f < 0.02) continue;
      ids.push(k); wts.push(f);
      wt[k] = f;
    }
    if (!ids.length) return false;
    let sw = 0, rx = 0, ry = 0, center = 0;
    for (let j = 0; j < ids.length; j++) {
      sw += wts[j]; rx += this.rest[ids[j] * 3] * wts[j]; ry += this.rest[ids[j] * 3 + 1] * wts[j];
      if (wts[j] > wts[center]) center = j;
    }
    this.computeFrame();
    this.spinTarget = 0;
    this.grab = { ids, wts, wt, center, rx: rx / sw, ry: ry / sw, sx: x, sy: y, sz: z, tx: x, ty: y, tz: z, dx: 0, dy: 0, dz: 0, maxL: 2.9 };
    return true;
  }
  moveGrab(x, y, z) {
    if (!this.grab) return;
    this.grab.tx = x; this.grab.ty = y; this.grab.tz = z;
  }
  endGrab() {
    if (!this.grab) return;
    // let go gently: bleed off most of the pinch velocity
    const { p, o } = this;
    for (const id of this.grab.ids) {
      const i = id * 3;
      o[i] = p[i] - (p[i] - o[i]) * 0.35;
      o[i + 1] = p[i + 1] - (p[i + 1] - o[i + 1]) * 0.35;
      o[i + 2] = p[i + 2] - (p[i + 2] - o[i + 2]) * 0.35;
    }
    this.grab = null;
  }
}
