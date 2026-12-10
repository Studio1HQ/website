import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FabricSim, CARD_W, CARD_H } from './id-card-cloth';
import { buildCardTexturesSliced, buildStrapTexturesSliced, yieldToPage, CARD_TEXT } from './id-card-textures';

export { CARD_TEXT };

/** The page's Geist (next/font's variable when it's there), else whatever the card's text inherits. */
function fontFamily(el) {
  const cs = getComputedStyle(el);
  const v = cs.getPropertyValue('--font-geist-sans').trim();
  return v || cs.fontFamily || 'Geist, system-ui, sans-serif';
}

/** Wait for the faces the ink uses, so the text never bakes in a fallback face (gives up after 3 s). */
async function fontsReady(family) {
  if (!document.fonts) return;
  const load = Promise.all([400, 500, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, 'Aa0'))).then(() => document.fonts.ready);
  await Promise.race([load.catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
}

/**
 * @param {HTMLElement} stage the element to draw in (the canvas fills it)
 * @param {{
 *   root?: HTMLElement,
 *   text?: Partial<typeof CARD_TEXT>,
 *   zoom?: boolean,
 *   entrance?: boolean,
 *   autoplay?: boolean,
 *   onReady?: () => void,
 * }} [opts] root: the component's root, which gets the state attributes
 *   (data-ready, data-hint="show|gone", data-grab, data-grabbing).
 *   entrance (default true): it drops in on its strap; false, it's simply hanging there.
 *   autoplay (default false): it plays on its own, like a product video: a light breeze, a slow
 *   turn now and then, and the camera pushing in on the weave and back out. It doesn't take the
 *   pointer (no grabbing; with zoom on, the wheel still zooms).
 */
export function createIdCard(stage, opts = {}) {
  const root = opts.root || stage;
  let text = { ...opts.text };
  let zoomOn = !!opts.zoom;
  const auto = !!opts.autoplay;
  const grabOn = !auto;
  const dropIn = opts.entrance !== false;
  let destroyed = false;
  const ac = new AbortController();
  const on = (target, type, fn, o = {}) => target.addEventListener(type, fn, { ...o, signal: ac.signal });

  const canvas = document.createElement('canvas');
  canvas.className = 'idcard__gl';
  canvas.setAttribute('aria-hidden', 'true');
  stage.appendChild(canvas);
  const view = { w: Math.max(1, stage.clientWidth), h: Math.max(1, stage.clientHeight) };
  const setHint = (v) => { if (root.dataset.hint !== 'gone') root.dataset.hint = v; };

  /* ------------------------------------------------------------------ */
  /*  Renderer / scene                                                   */
  /* ------------------------------------------------------------------ */

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  // Saving the card as an image: draw the scene now, so the frame is there to copy.
  canvas.addEventListener('idcard:render', () => renderer.render(scene, camera));
  // The card alone, flat and square-on, as a large picture: the listener puts
  // a promise of the canvas (or null) on the event's detail.
  canvas.addEventListener('idcard:capture', (e) => { e.detail.result = capture(e.detail.height); });
  renderer.setClearColor(0x000000, 0);   // see-through: the card sits on the page, like every other component
  // (up to 3: the browser's own zoom raises this too, and the print should stay sharp zoomed in)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 3));
  renderer.setSize(view.w, view.h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();

  // the soft studio light the cloth reflects: baked in init(), a step of its own (it compiles shaders)
  let pmrem = null, envRT = null;
  function bakeEnvironment() {
    pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envRT = pmrem.fromScene(room, 0.04);
    room.dispose();
    scene.environment = envRT.texture;
  }
  scene.environmentIntensity = 0.12;

  const camera = new THREE.PerspectiveCamera(26, view.w / view.h, 0.1, 200);
  const camBase = new THREE.Vector3(0, 0.4, 34);
  camera.position.copy(camBase);
  const camTarget = new THREE.Vector3(0, -0.3, 0);
  let fitZ = 34;

  function frame() {
    // keep the card comfortably framed on narrow screens
    const aspect = view.w / view.h;
    const needW = CARD_W * 2.1;
    const fovH = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect);
    const distW = needW / 2 / Math.tan(fovH / 2);
    fitZ = Math.max(34, distW);
    // zoom off: always the comfortable frame (34 unless the box is narrow); on: as the original, within the zoom range
    camBase.z = zoomOn ? THREE.MathUtils.clamp(camBase.z, 11, fitZ) : fitZ;
  }

  /* ------------------------------------------------------------------ */
  /*  Lights — one soft key, a cool rim, a whisper of fill               */
  /* ------------------------------------------------------------------ */

  const key = new THREE.SpotLight(0xfff4ea, 2900, 0, 0.3, 1, 2);
  key.position.set(-7, 11, 16);
  key.target.position.set(0, -0.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 8;
  key.shadow.camera.far = 50;
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 10;
  key.shadow.blurSamples = 16;
  scene.add(key, key.target);

  const rim = new THREE.SpotLight(0xbfd4ff, 900, 0, 0.5, 1, 2);
  rim.position.set(9, 6, -3.5);
  rim.target.position.set(0, 0, 0);
  scene.add(rim, rim.target);

  const rim2 = new THREE.SpotLight(0xffd9f0, 380, 0, 0.5, 1, 2);
  rim2.position.set(-8, -5, -2.5);
  rim2.target.position.set(0, -1, 0);
  scene.add(rim2, rim2.target);

  const fill = new THREE.HemisphereLight(0x1a1c22, 0x000000, 0.25);
  scene.add(fill);


  /* ------------------------------------------------------------------ */
  /*  Fabric shader injection                                            */
  /* ------------------------------------------------------------------ */

  const shared = {
    uTime: { value: 0 },
  };

  const GLSL_COMMON = /* glsl */ `
  uniform sampler2D uDetail;
  uniform sampler2D uPhoto;
  uniform float uTime;
  uniform vec3 uBase;
  uniform vec3 uInk;
  uniform vec3 uStitch;
  uniform float uAspect;

  float fab_hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float fab_noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(fab_hash(i), fab_hash(i+vec2(1,0)), u.x), mix(fab_hash(i+vec2(0,1)), fab_hash(i+vec2(1,1)), u.x), u.y);
  }
  float fab_fbm(vec2 p){
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++){ s += a*fab_noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return s;
  }
  vec3 fab_lin(vec3 c){ return pow(c, vec3(2.2)); }

  // Studio1 brand: warm white core → amber → brand orange → deep orange → white fringe
  vec3 fab_palette(float t){
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(1.00, 0.88, 0.68);
    vec3 c1 = vec3(1.00, 0.62, 0.24);
    vec3 c2 = vec3(0.976, 0.451, 0.086);
    vec3 c3 = vec3(0.918, 0.345, 0.047);
    vec3 c4 = vec3(1.00, 0.95, 0.88);
    vec3 c = mix(c0, c1, smoothstep(0.00, 0.20, t));
    c = mix(c, c2, smoothstep(0.18, 0.42, t));
    c = mix(c, c3, smoothstep(0.40, 0.66, t));
    c = mix(c, c4, smoothstep(0.62, 0.90, t));
    return fab_lin(c);
  }

  // Soft chromatic wash seeping in from the lower-right corner
  float fab_aurora(vec2 uv, float time, out vec3 col){
    vec2 p = vec2(uv.x * uAspect, uv.y);
    vec2 corner = vec2(uAspect * 1.04, -0.05);
    vec2 w = vec2(fab_fbm(p*2.2 + vec2(0.0, time*0.035)), fab_fbm(p*2.2 + vec2(5.2, 1.3) - time*0.03));
    vec2 q = p + (w - 0.5) * 0.22;
    float reach = 0.8 + 0.05 * sin(time * 0.35);
    float r = length((q - corner) * vec2(1.0, 0.82));
    float m = 1.0 - smoothstep(0.0, reach, r);
    m = m*m*(3.0 - 2.0*m);
    // gentle breathing ribbons inside the wash
    float bands = 0.86 + 0.14 * sin(r*16.0 - time*0.5 + fab_fbm(p*4.0)*6.0);
    float t = r / reach + 0.22*(fab_fbm(p*3.0 + time*0.05) - 0.5) + 0.06*sin(time*0.21);
    col = fab_palette(t);
    return clamp(m * bands, 0.0, 1.0);
  }
  `;

  function makeFabricMaterial(tex) {
    // (kept on the material so a text change can swap the baked texture in place)
    const uDetail = { value: tex.detail };
    const uPhoto = { value: tex.photo };
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      // a printed card: satin plastic under a clear coat, no cloth fuzz
      roughness: 0.7,
      metalness: 0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.6,
      envMapIntensity: 0.25, // a soft satin: the room barely shows in it, so black stays black
      normalMap: tex.normal,
      normalScale: new THREE.Vector2(1, 1),
      alphaMap: tex.alpha,
      alphaTest: 0.5,
      alphaToCoverage: true,
      sheen: 0,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0.24, 0.24, 0.26),
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetail = uDetail;
      shader.uniforms.uPhoto = uPhoto;
      shader.uniforms.uTime = shared.uTime;
      shader.uniforms.uBase = { value: new THREE.Color(0x141416).convertSRGBToLinear() };
      shader.uniforms.uInk = { value: new THREE.Color(0xfafaf7).convertSRGBToLinear() };
      shader.uniforms.uStitch = { value: new THREE.Color(0xffa25c).convertSRGBToLinear() };
      shader.uniforms.uAspect = { value: CARD_W / CARD_H };

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLSL_COMMON)
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          vec4 fabD = texture2D(uDetail, vNormalMapUv);
          float fabGlint = texture2D(normalMap, vNormalMapUv).a;
          float fabShade = fabD.r;
          float fabInk = gl_FrontFacing ? fabD.g : 0.0;
          float fabStitch = fabD.b;
          vec3 fabAur;
          float fabAm = fab_aurora(vNormalMapUv, uTime, fabAur);
          // dyed yarn: aurora replaces the charcoal where it blooms
          vec3 fabYarn = mix(uBase, fabAur * 0.82, fabAm);
          vec3 fabCol = fabYarn * fabShade;
          // stitches catch a lighter thread (and pick up the dye)
          fabCol = mix(fabCol, mix(uStitch, fabAur, fabAm * 0.65) * (0.35 + 0.65 * fabShade), fabStitch);
          // printed ink sits on top, slightly toothy
          fabCol = mix(fabCol, uInk * (0.72 + 0.28 * fabShade), fabInk);
          // metallic fibres
          fabCol = mix(fabCol, mix(vec3(0.5), fabAur + 0.2, fabAm), fabGlint * 0.7);
          // the team portrait, printed in its own colours
          vec4 fabP = gl_FrontFacing ? texture2D(uPhoto, vNormalMapUv) : vec4(0.0);
          fabCol = mix(fabCol, fabP.rgb, fabP.a);
          diffuseColor.rgb = fabCol;
          `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.5, fabInk);
          roughnessFactor = mix(roughnessFactor, 0.5, fabStitch);
          roughnessFactor = mix(roughnessFactor, 0.22, fabGlint);
          `
        )
        .replace(
          '#include <metalnessmap_fragment>',
          /* glsl */ `
          #include <metalnessmap_fragment>
          metalnessFactor = fabGlint;
          `
        )
        .replace(
          '#include <lights_physical_fragment>',
          /* glsl */ `
          #include <lights_physical_fragment>
          #ifdef USE_SHEEN
            // grazing-angle fuzz carries the chromatic tint — dyed fibres glow at the edges
            material.sheenColor = mix(sheenColor, fabAur * 1.4 + 0.04, fabAm) * mix(1.0, 0.35, fabInk);
          #endif
          `
        )
        .replace(
          '#include <colorspace_fragment>',
          /* glsl */ `
          #include <colorspace_fragment>
          // the portrait shows in its own tones exactly: the card's light and
          // tone curve would wash the face out
          gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fabP.rgb, 1.0)).rgb, fabP.a);
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          #include <emissivemap_fragment>
          totalEmissiveRadiance += fabAur * fabAm * fabAm * 0.018 * (1.0 - fabInk);
          `
        );
    };
    mat.userData.uDetail = uDetail;
    mat.userData.uPhoto = uPhoto;
    return mat;
  }

  /* ------------------------------------------------------------------ */
  /*  Build                                                              */
  /* ------------------------------------------------------------------ */

  const sim = new FabricSim();
  sim.shapeK = 0.97;
  sim.rigid = true; // a card holds its shape: it swings on the strap, it doesn't drape

  function buildCardGeometry() {
    const { CX, CY, cardN } = sim;
    const g = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(sim.p.subarray(0, cardN * 3), 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pos);
    const uv = new Float32Array(cardN * 2);
    for (let r = 0; r < CY; r++)
      for (let c = 0; c < CX; c++) {
        const i = r * CX + c;
        uv[i * 2] = c / (CX - 1);
        uv[i * 2 + 1] = 1 - r / (CY - 1);
      }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const idx = [];
    for (let r = 0; r < CY - 1; r++)
      for (let c = 0; c < CX - 1; c++) {
        const a = r * CX + c, b = (r + 1) * CX + c, d = r * CX + c + 1, e = (r + 1) * CX + c + 1;
        idx.push(a, b, d, b, e, d);
      }
    g.setIndex(idx);
    g.computeVertexNormals();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
    return g;
  }

  function buildStrapGeometry() {
    const { SC, SR } = sim;
    const rows = SR + 1;
    const map = new Int32Array(rows * SC);
    for (let r = 0; r < rows; r++) for (let c = 0; c < SC; c++) map[r * SC + c] = sim.strapIdx(r, c);
    const g = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(new Float32Array(rows * SC * 3), 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pos);
    const uv = new Float32Array(rows * SC * 2);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < SC; c++) {
        const i = r * SC + c;
        uv[i * 2] = c / (SC - 1);
        uv[i * 2 + 1] = ((rows - 1 - r) * sim.strapDy) / 1.6;
      }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const idx = [];
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < SC - 1; c++) {
        const a = r * SC + c, b = (r + 1) * SC + c, d = r * SC + c + 1, e = (r + 1) * SC + c + 1;
        idx.push(a, b, d, b, e, d);
      }
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40);
    g.userData.map = map;
    return g;
  }

  function syncStrap(g) {
    const map = g.userData.map;
    const a = g.attributes.position.array;
    const p = sim.p;
    for (let k = 0; k < map.length; k++) {
      const s = map[k] * 3;
      // tuck the strap a hair behind the card so the seam doesn't z-fight
      a[k * 3] = p[s];
      a[k * 3 + 1] = p[s + 1];
      a[k * 3 + 2] = p[s + 2];
    }
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  }

  let cardMesh, strapMesh, cardGeo, strapGeo, cardTex, strapTex;
  let ready = false;
  const family = fontFamily(root);

  // The card first appears with a quick 1024-wide bake, then the full one (sharp up close, and
  // in the saved picture) is baked a few milliseconds at a time between frames and swapped in:
  // no wait, no stall. The full bake is 4096 wide where the machine has the room for it.
  const roomy = renderer.capabilities.maxTextureSize >= 8192
    && (/** @type {any} */ (navigator).deviceMemory ?? 8) >= 8
    && !window.matchMedia('(pointer: coarse)').matches;
  const FULL = roomy ? 4096 : 2048, QUICK = 1024;
  const texSize = (w) => [w, Math.round((w * CARD_H) / CARD_W)];
  function finishTex(tex) {
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    for (const t of [tex.detail, tex.normal]) t.anisotropy = maxAniso;
    return tex;
  }
  function swapCardTex(tex) {
    const old = cardTex;
    cardTex = tex;
    const mat = cardMesh.material;
    mat.normalMap = tex.normal;
    mat.alphaMap = tex.alpha;
    mat.userData.uDetail.value = tex.detail;
    mat.userData.uPhoto.value = tex.photo;
    for (const t of Object.values(old)) t.dispose();
    if (!running) renderer.render(scene, camera);
  }
  let bakeId = 0;
  let fullBake = Promise.resolve();
  function bakeFull() {
    const id = ++bakeId;
    fullBake = (async () => {
      const tex = await buildCardTexturesSliced(...texSize(FULL), { text, family }, () => destroyed || id !== bakeId);
      if (!tex || destroyed || id !== bakeId) { if (tex) for (const t of Object.values(tex)) t.dispose(); return; }
      swapCardTex(finishTex(tex));
    })().catch(() => {});
    return fullBake;
  }

  /**
   * The card on its own as a picture `height` pixels tall: flat, square-on,
   * cut to its edges, nothing behind it and no strap. Drawn a tile at a time
   * (the whole thing at once is more than a graphics card will hold), with
   * the finished print.
   */
  async function capture(height = 7680) {
    if (!ready || destroyed) return null;
    for (let seen = null; seen !== fullBake; ) { seen = fullBake; await seen; }
    if (destroyed) return null;
    const { cardN } = sim;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let k = 0; k < cardN; k++) {
      const x = sim.rest[k * 3], y = sim.rest[k * 3 + 1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const H = Math.round(height), W = Math.round((H * (maxX - minX)) / (maxY - minY));
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    const flat = new THREE.BufferGeometry();
    flat.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(sim.rest), 3));
    flat.setAttribute('uv', cardGeo.attributes.uv);
    flat.setIndex(cardGeo.index);
    flat.computeVertexNormals();
    const mesh = new THREE.Mesh(flat, cardMesh.material);
    const cam = new THREE.OrthographicCamera(minX, maxX, maxY, minY, 0.1, 100);
    cam.position.set(0, 0, 30);
    cam.lookAt(0, 0, 0);
    const ratio = renderer.getPixelRatio();
    const TILE = 2048;
    cardMesh.visible = false;
    strapMesh.visible = false;
    scene.add(mesh);
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(TILE, TILE, false);
      for (let y = 0; y < H; y += TILE)
        for (let x = 0; x < W; x += TILE) {
          cam.setViewOffset(W, H, x, y, TILE, TILE);
          renderer.render(scene, cam);
          ctx.drawImage(canvas, x, y);
        }
    } finally {
      scene.remove(mesh);
      flat.dispose();
      cardMesh.visible = true;
      strapMesh.visible = true;
      renderer.setPixelRatio(ratio);
      renderer.setSize(view.w, view.h, false);
      renderer.render(scene, camera);
    }
    return out;
  }

  async function init() {
    await fontsReady(family);
    if (destroyed) return;
    // Everything heavy here runs a few milliseconds at a time between frames (the bakes, the
    // settling, the shaders' compile), so the page around it never stalls while the card gets ready.
    const gone = () => destroyed;
    await yieldToPage();
    if (destroyed) return;
    bakeEnvironment();
    await yieldToPage();
    if (destroyed) return;
    const quick = await buildCardTexturesSliced(...texSize(QUICK), { text, family }, gone);
    if (!quick || destroyed) return;
    cardTex = finishTex(quick);
    strapTex = await buildStrapTexturesSliced(gone);
    if (!strapTex || destroyed) return;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    for (const t of [strapTex.color, strapTex.normal]) t.anisotropy = maxAniso;

    cardGeo = buildCardGeometry();
    cardMesh = new THREE.Mesh(cardGeo, makeFabricMaterial(cardTex));
    cardMesh.castShadow = true;
    cardMesh.receiveShadow = false; // a rigid card: shadow sampling only left a speckle on its face
    scene.add(cardMesh);

    strapGeo = buildStrapGeometry();
    const strapMat = new THREE.MeshPhysicalMaterial({
      map: strapTex.color,
      normalMap: strapTex.normal,
      roughness: 0.88,
      sheen: 1,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0.42, 0.2, 0.08),
      side: THREE.DoubleSide,
    });
    strapMesh = new THREE.Mesh(strapGeo, strapMat);
    strapMesh.castShadow = true;
    strapMesh.receiveShadow = true;
    scene.add(strapMesh);

    sim.normals = cardGeo.attributes.normal.array;

    // start above the frame, settled, with a slight turn — then fall in
    // (reduced motion: it's simply hanging there, facing you)
    // (entrance off: hanging there too, but still alive)
    const falls = dropIn && !reduceMotion;
    if (falls) sim.translateY(ENTRY_DROP);
    const settle = falls ? 90 : 120;   // it's moving from the start either way: it needn't be quite still
    for (let i = 0; i < settle; ) {
      const until = performance.now() + 8;
      while (i < settle && performance.now() < until) { sim.step(1 / 120); i++; }
      if (i < settle) { await yieldToPage(); if (destroyed) return; }
    }
    if (falls) sim.yaw(ENTRY_YAW);
    // the fall starts as the card's foot reaches the top of the frame, not while it's still out of sight
    if (falls) {
      let low = Infinity;
      for (let i = 1; i < sim.p.length; i += 3) low = Math.min(low, sim.p[i]);
      low -= sim.offsetY;
      frame();
      const top = camTarget.y + camBase.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const hidden = top - low + 0.4;   // the offset at which it comes into view
      entrySkip = hidden < ENTRY_DROP ? FALL_T * Math.sqrt(1 - hidden / ENTRY_DROP) : 0;
    }
    else { entering = false; setHint('show'); }
    cardGeo.attributes.position.needsUpdate = true;
    cardGeo.computeVertexNormals();
    syncStrap(strapGeo);

    frame();
    // the shaders compile off the main thread where the browser can (no hitch on the first frame)
    try { await renderer.compileAsync(scene, camera); } catch {}
    if (destroyed) return;
    ready = true;
    root.dataset.ready = '';
    loop();
    opts.onReady?.();
    bakeFull();
  }

  /* ------------------------------------------------------------------ */
  /*  Entrance                                                           */
  /* ------------------------------------------------------------------ */

  const ENTRY_DROP = 15;
  const ENTRY_YAW = 0.32;
  let entryStart = -1;
  let entrySkip = 0;
  let entering = true;

  // Free fall, then the lanyard catches it: an under-damped spring (bungee bounce).
  const FALL_T = 1.0;
  const V_CATCH = (-2 * ENTRY_DROP) / FALL_T;
  const W0 = (2 * Math.PI) / 0.62;
  const ZETA = 0.24;
  const WD = W0 * Math.sqrt(1 - ZETA * ZETA);
  const ENTRY_END = FALL_T + 2.4;
  function entryOffset(t) {
    if (t <= 0) return ENTRY_DROP;
    if (t < FALL_T) return ENTRY_DROP * (1 - (t / FALL_T) ** 2);
    const tau = t - FALL_T;
    return (V_CATCH / WD) * Math.exp(-ZETA * W0 * tau) * Math.sin(WD * tau);
  }

  function updateEntrance(t) {
    if (!entering) return;
    if (entryStart < 0) entryStart = t - entrySkip;
    const e = t - entryStart;
    const h = 1 / 240;
    const y = entryOffset(e);
    // the frame's acceleration acts on the fabric as a pseudo-force (it lags, lifts, flexes)
    sim.frameAccel = (entryOffset(e + h) - 2 * y + entryOffset(e - h)) / (h * h);
    sim.translateY(y - sim.offsetY);
    if (e >= ENTRY_END) {
      sim.translateY(-sim.offsetY);
      sim.frameAccel = 0;
      entering = false;
      setHint('show');
    }
  }

  /* ------------------------------------------------------------------ */
  /*  Interaction                                                        */
  /* ------------------------------------------------------------------ */

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2(0, 0);
  const pointer = { x: 0, y: 0, has: false };
  const dragPlane = new THREE.Plane();
  const tmp = new THREE.Vector3();
  let dragging = false;
  const hover = { x: 0, y: 0, t: 0, on: false };
  const drag = { x: 0, t: 0 };
  let windAmt = 0;
  const windPush = 1; // steady-push multiplier
  const parallaxAmt = 1;
  const camFocus = new THREE.Vector2(0, 0); // extra framing offset when zoomed (world units)

  let appTime = 0;

  function setNdc(x, y) {
    ndc.x = (x / view.w) * 2 - 1;
    ndc.y = -(y / view.h) * 2 + 1;
    pointer.x = ndc.x; pointer.y = ndc.y; pointer.has = true;
  }

  function pickCard() {
    if (!cardMesh) return null;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(cardMesh, false);
    return hits.length ? hits[0].point.clone() : null;
  }

  /** Pointer pressed at view coords (x, y). Returns true if it pinched the card. */
  function pointerDown(x, y) {
    if (entering || !grabOn) return false;
    setNdc(x, y);
    const hit = pickCard();
    if (!hit || !sim.startGrab(hit.x, hit.y, hit.z)) return false;
    dragging = true;
    const n = camera.getWorldDirection(new THREE.Vector3()).negate();
    dragPlane.setFromNormalAndCoplanarPoint(n, hit);
    drag.x = hit.x; drag.t = appTime;
    root.dataset.hint = 'gone';
    return true;
  }

  /** Pointer moved to view coords (x, y). Returns whether it's over the card. */
  function pointerMove(x, y) {
    setNdc(x, y);
    if (dragging) {
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(dragPlane, tmp)) {
        sim.moveGrab(tmp.x, tmp.y, tmp.z);
        // sideways motion twists the card about your fingers
        const dt = Math.max(1 / 240, appTime - drag.t);
        const vx = (tmp.x - drag.x) / dt;
        sim.spinTarget = THREE.MathUtils.clamp(sim.spinTarget * 0.4 + vx * 0.07, -3, 3);
        drag.x = tmp.x; drag.t = appTime;
      }
      return true;
    }
    const hit = entering || !grabOn ? null : pickCard();
    if (hit) {
      if (hover.on) {
        const dt = Math.max(1 / 240, appTime - hover.t);
        sim.stroke(hit.x, hit.y, hit.z, (hit.x - hover.x) / dt, (hit.y - hover.y) / dt);
      }
      hover.x = hit.x; hover.y = hit.y; hover.t = appTime; hover.on = true;
    } else {
      hover.on = false;
    }
    return !!hit;
  }

  function pointerUp() {
    if (!dragging) return;
    dragging = false;
    sim.endGrab();
  }

  // client coords → this canvas's view coords
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) * view.w) / (r.width || 1), ((e.clientY - r.top) * view.h) / (r.height || 1)];
  };
  const setFlag = (name, v) => { if (v) root.setAttribute(name, ''); else root.removeAttribute(name); };

  // Touch fingers currently down. One finger pulls the cloth; with zoom on, a
  // second finger lets go of the cloth and pinches the camera in and out instead.
  const touches = new Map();
  const pinch = { on: false, gap: 1, locked: false };
  const fingerGap = () => {
    const [a, b] = [...touches.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  on(canvas, 'pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size >= 2) {
        if (zoomOn && !pinch.on && touches.size === 2) {
          pointerUp(); // drop the cloth so the pinch doesn't tug it
          setFlag('data-grabbing', false);
          pinch.on = true;
          pinch.gap = Math.max(1, fingerGap());
          root.dataset.hint = 'gone';
        }
        pinch.locked = true; // no cloth grabs until every finger is up
        return;
      }
      if (pinch.locked) return;
    }
    if (e.button > 0) return;
    if (!pointerDown(...local(e))) return;
    canvas.setPointerCapture(e.pointerId);
    setFlag('data-grabbing', true);
  });
  on(canvas, 'pointermove', (e) => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.on && touches.size >= 2) {
        // fingers apart → closer to the weave; incremental so it reverses at once at either limit
        const gap = Math.max(1, fingerGap());
        camBase.z = THREE.MathUtils.clamp(camBase.z * (pinch.gap / gap), 11, fitZ);
        pinch.gap = gap;
        return;
      }
      if (pinch.locked) return;
    }
    setFlag('data-grab', pointerMove(...local(e)) && !dragging);
  });
  on(canvas, 'pointerleave', () => { hover.on = false; });
  const endDrag = (e) => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch.on = false;
      else pinch.gap = Math.max(1, fingerGap()); // a third finger lifted: no jump
      if (touches.size === 0) { pinch.locked = false; hover.on = false; }
    }
    pointerUp();
    setFlag('data-grabbing', false);
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  on(canvas, 'pointerup', endDrag);
  on(canvas, 'pointercancel', endDrag);
  on(canvas, 'lostpointercapture', (e) => { if (dragging && e.pointerType !== 'touch') endDrag(e); });
  // Phones: the page still scrolls under a finger that misses the card (touch-action
  // pans in CSS); a finger that pinches the card keeps the page still.
  on(canvas, 'touchstart', (e) => { if (dragging || (zoomOn && e.touches.length > 1)) e.preventDefault(); }, { passive: false });
  on(canvas, 'touchmove', (e) => { if (dragging || pinch.on) e.preventDefault(); }, { passive: false });
  // Safari's own page pinch would fight ours
  on(canvas, 'gesturestart', (e) => { if (zoomOn) e.preventDefault(); });

  // scroll / pinch to get close to the weave (only with zoom on: otherwise the page scrolls)
  on(
    canvas,
    'wheel',
    (e) => {
      if (!zoomOn) return;
      // all the way out and still scrolling down: that's the page's scroll, not a zoom
      // (and all the way in, still scrolling up: the page's too, so it never traps the wheel)
      if (e.deltaY > 0 && camBase.z >= fitZ - 0.01) return;
      if (e.deltaY < 0 && camBase.z <= 11.01) return;
      // a zoom: keep it from the page, and from a smooth-scroll library listening further up
      e.preventDefault();
      e.stopPropagation();
      camBase.z = THREE.MathUtils.clamp(camBase.z * Math.exp(e.deltaY * 0.0012), 11, fitZ);
      root.dataset.hint = 'gone';
    },
    { passive: false }
  );

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h || (w === view.w && h === view.h)) return;
    view.w = w; view.h = h;
    camera.aspect = view.w / view.h;
    camera.updateProjectionMatrix();
    renderer.setSize(view.w, view.h, false);
    frame();
    if (ready && !running) renderer.render(scene, camera);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  /* ------------------------------------------------------------------ */
  /*  Loop                                                               */
  /* ------------------------------------------------------------------ */

  const timer = new THREE.Timer();
  timer.connect(document);
  let acc = 0;
  const DT = 1 / 120;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // autoplay: how hard the breeze blows (0..1), how far and how often it turns
  const AUTO_WIND = 0.3, AUTO_TURN = 0.9, AUTO_EVERY = 4.5;   // AUTO_TURN: rad/s, given in one push
  let nextTurn = 1.2, turnDir = 1;
  if (auto) sim.breath = 1;
  // how far in the camera is (0 out, 1 in) at time t: out 3.5 s, in over 2.2 s, held 2.8 s, out over 2.2 s
  const ZOOM_LOOP = [3.5, 2.2, 2.8, 2.2];
  const ZOOM_PERIOD = ZOOM_LOOP.reduce((a, b) => a + b, 0);
  const ease = (x) => x * x * (3 - 2 * x);
  function autoZoom(t) {
    let q = (t + 1) % ZOOM_PERIOD;
    const [out, inn, hold, back] = ZOOM_LOOP;
    if (q < out) return 0;
    q -= out;
    if (q < inn) return ease(q / inn);
    q -= inn;
    if (q < hold) return 1;
    q -= hold;
    return 1 - ease(Math.min(1, q / back));
  }
  if (reduceMotion) sim.breath = 0;

  // while the page scrolls, the card holds still (no cloth steps, no redraw): scrolling stays smooth
  let scrollingUntil = 0;
  on(window, 'scroll', () => { scrollingUntil = performance.now() + 140; }, { passive: true });

  function tick(now) {
    if (!dragging && !entering && performance.now() < scrollingUntil) { timer.update(now); return; }
    timer.update(now);
    update(Math.max(0, Math.min(timer.getDelta(), 1 / 20)), timer.getElapsed());
    renderer.render(scene, camera);
  }

  /** Advance everything by dt (s) at app time t. `fixedSteps` forces exact sim steps. */
  function update(dt, t, fixedSteps) {
    appTime = t;
    shared.uTime.value = reduceMotion ? 0 : t; // reduced motion: the dye holds still

    updateEntrance(t);

    // still air at rest; a gusty breeze picks up only while you're holding it
    // (autoplay: a light breeze always, and now and then a slow turn)
    const windTarget = reduceMotion ? 0 : dragging ? 1 : auto ? AUTO_WIND : 0;
    if (auto && !reduceMotion && !entering && t >= nextTurn) {
      sim.nudgeSpin(turnDir * AUTO_TURN, DT);
      turnDir = -turnDir;
      nextTurn = t + AUTO_EVERY;
    }
    // autoplay: the camera's slow push in on the name and back out, on a loop
    if (auto && !reduceMotion && !zoomOn) {
      const k = autoZoom(t);
      camBase.z = fitZ + (Math.max(12, fitZ * 0.45) - fitZ) * k;
      camFocus.set(0, -1.6 * k);
    }
    windAmt += (windTarget - windAmt) * (windTarget > windAmt ? 0.04 : 0.06);
    sim.flutter = Math.min(1, windAmt);
    const gust = 0.55 + 0.3 * Math.sin(t * 2.3) + 0.2 * Math.sin(t * 5.1 + 1.7) + 0.12 * Math.sin(t * 9.7);
    sim.windForce[0] = windAmt * windPush * (Math.sin(t * 1.3) * 8 + 5);
    sim.windForce[1] = windAmt * windPush * Math.sin(t * 3.1) * 6;
    sim.windForce[2] = -windAmt * windPush * gust * 30;
    // when the pointer stops, the twist stops
    if (dragging) sim.spinTarget *= 0.85;

    if (fixedSteps) {
      for (let i = 0; i < fixedSteps; i++) sim.step(DT);
    } else {
      acc += dt;
      let steps = 0;
      while (acc >= DT && steps < 3) {
        sim.step(DT);
        acc -= DT;
        steps++;
      }
      if (steps === 3) acc = 0;
    }

    cardGeo.attributes.position.needsUpdate = true;
    cardGeo.computeVertexNormals();
    syncStrap(strapGeo);

    // gentle parallax
    // (autoplay: the pointer doesn't move it at all)
    const px = grabOn && pointer.has && !dragging ? pointer.x : 0;
    const py = grabOn && pointer.has && !dragging ? pointer.y : 0;
    camera.position.x += (camBase.x + px * 0.8 * parallaxAmt - camera.position.x) * 0.04;
    camera.position.y += (camBase.y + py * 0.5 * parallaxAmt - camera.position.y) * 0.04;
    camera.position.z += (camBase.z - camera.position.z) * 0.08;
    // the closer you are, the more the camera tracks the card
    const zf = 1 - (camera.position.z - 11) / Math.max(1, fitZ - 11);
    const cc = sim.cardN >> 1;
    const ccx = sim.p[cc * 3], ccy = sim.p[cc * 3 + 1];
    camTarget.x += ((ccx + camFocus.x) * zf - camTarget.x) * 0.06;
    camTarget.y += (-0.3 + (ccy + 0.3 + camFocus.y) * zf - camTarget.y) * 0.06;
    camera.position.x += (camTarget.x - camera.position.x) * 0.04 * zf;
    camera.position.y += (camTarget.y - camera.position.y) * 0.04 * zf;
    camera.lookAt(camTarget);
    camera.updateMatrixWorld();
  }

  // only draw while it's on screen and the tab is showing
  let onScreen = false;
  let running = false;
  function loop() {
    const want = ready && onScreen && !document.hidden && !destroyed;
    if (want === running) return;
    running = want;
    if (want) timer.reset();
    renderer.setAnimationLoop(want ? tick : null);
  }
  const io = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    loop();
  });
  io.observe(stage);
  on(document, 'visibilitychange', loop);

  // re-bake the ink when the text changes (a burst of changes bakes once)
  let rebake = 0;
  function setText(next) {
    text = { ...next };
    if (!ready) return; // init bakes the latest
    clearTimeout(rebake);
    rebake = window.setTimeout(() => { if (!destroyed) bakeFull(); }, 120);
  }

  function setZoom(v) {
    zoomOn = !!v;
    if (!zoomOn) camBase.z = fitZ; // back out to the full card
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clearTimeout(rebake);
    renderer.setAnimationLoop(null);
    ac.abort();
    ro.disconnect();
    io.disconnect();
    timer.dispose();
    for (const m of [cardMesh, strapMesh]) {
      if (!m) continue;
      m.geometry.dispose();
      m.material.dispose();
    }
    for (const t of [...Object.values(cardTex || {}), ...Object.values(strapTex || {})]) t.dispose();
    envRT?.dispose();
    pmrem?.dispose();
    key.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    for (const a of ['data-ready', 'data-hint', 'data-grab', 'data-grabbing']) root.removeAttribute(a);
  }

  init();

  return { setText, setZoom, destroy, get ready() { return ready; } };
}
