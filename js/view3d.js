// three.js preview built from the plan. Lazy-loaded the first time 3D opens.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { productById } from './data.js';

const IN = 0.0254;
const matCache = new Map();
function mat(hex, opts = {}) {
  const key = hex + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0, ...opts }));
  return matCache.get(key);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * IN, h * IN, d * IN), mat(color, opts));
  m.position.set(x * IN, y * IN + (h * IN) / 2, z * IN); m.castShadow = true; m.receiveShadow = true; return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt * IN, rb * IN, h * IN, 24), mat(color, opts));
  m.position.set(x * IN, y * IN + (h * IN) / 2, z * IN); m.castShadow = true; m.receiveShadow = true; return m;
}
const shade = (hex, f) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, f); return '#' + c.getHexString(); };

// Builds one piece of furniture, centered on its footprint, back toward −z.
export function buildItem(it) {
  const g = new THREE.Group();
  const { w, d, h } = it; const c = it.color; const leg = '#3b3127';
  const legs = (top, inset = 2, r = 0.9) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => g.add(cyl(r, r, top, leg, sx * (w / 2 - inset), 0, sz * (d / 2 - inset))));
  switch (it.cat) {
    case 'sofa':
      g.add(box(w, 10, d, shade(c, -0.08), 0, 4, 0));
      g.add(box(w - 12, 6, d - 10, c, 0, 14, 4));
      g.add(box(w, 18, 9, c, 0, 14, -d / 2 + 4.5));
      g.add(box(6, 12, d, shade(c, -0.04), -w / 2 + 3, 14, 0)); g.add(box(6, 12, d, shade(c, -0.04), w / 2 - 3, 14, 0));
      legs(4, 4, 1.2); break;
    case 'chair':
      g.add(box(w, 8, d, c, 0, 8, 2)); g.add(box(w, h - 16, 6, c, 0, 16, -d / 2 + 3));
      g.add(box(4, 9, d - 6, shade(c, -0.05), -w / 2 + 2, 16, 3)); g.add(box(4, 9, d - 6, shade(c, -0.05), w / 2 - 2, 16, 3));
      legs(8, 3); break;
    case 'coffee': case 'dining': {
      const round = it.cat === 'dining';
      const top = round ? cyl(w / 2, w / 2, 1.5, c, 0, h - 1.5, 0) : box(w, 1.5, d, c, 0, h - 1.5, 0);
      if (!round) { top.scale.set(1, 1, 1); }
      g.add(top);
      if (round) g.add(cyl(2, 5, h - 1.5, leg)); else legs(h - 1.5, 4);
      break;
    }
    case 'side': g.add(cyl(w / 2, w / 2, 2, c, 0, h - 2, 0)); g.add(cyl(w / 2 - 2, w / 2 - 3, h - 2, shade(c, -0.1))); break;
    case 'lamp':
      g.add(cyl(5, 6, 1.2, '#2e2a25')); g.add(cyl(0.6, 0.6, h - 10, '#2e2a25', 0, 1, 0));
      g.add(cyl(5, 7, 10, c, 0, h - 10, 0, { emissive: '#ffd9a0', emissiveIntensity: 0.35, roughness: 0.6 })); break;
    case 'rug': { const r = box(w, 0.4, d, c, 0, 0, 0); r.castShadow = false; g.add(r); break; }
    case 'console': g.add(box(w, h - 4, d, c, 0, 4, 0)); g.add(box(w - 4, h - 10, 0.5, shade(c, -0.08), 0, 7, d / 2)); legs(4, 3); break;
    case 'plant': g.add(cyl(7, 5.5, 12, '#c9b79c')); { const s = new THREE.Mesh(new THREE.SphereGeometry(w / 2 * IN, 16, 12), mat(c)); s.scale.set(1, 1.7, 1); s.position.y = (12 + (h - 12) / 2) * IN; s.castShadow = true; g.add(s); } break;
    case 'shelf': g.add(box(w, h, 1, c, 0, 0, -d / 2)); for (let y = 0; y <= h; y += 14) g.add(box(w, 1, d, c, 0, Math.min(y, h - 1), 0)); g.add(box(1, h, d, c, -w / 2, 0, 0)); g.add(box(1, h, d, c, w / 2, 0, 0)); break;
    case 'bed':
      g.add(box(w, 12, d, shade(c, -0.12), 0, 3, 0)); g.add(box(w - 2, 9, d - 6, '#f6f3ec', 0, 15, 3)); g.add(box(w - 2, 3, d * 0.6, c, 0, 22, d * 0.18));
      g.add(box(w, h, 4, shade(c, -0.06), 0, 0, -d / 2 + 2));
      g.add(box(22, 5, 12, '#ffffff', -w / 4, 24, -d / 2 + 12)); g.add(box(22, 5, 12, '#ffffff', w / 4, 24, -d / 2 + 12)); break;
    case 'stool': g.add(cyl(w / 2, w / 2, 2, c, 0, h - 2, 0)); legs(h - 2, 3, 0.6); break;
    case 'island': case 'counter': g.add(box(w, h - 2, d, c, 0, 0, 0)); g.add(box(w + 1, 2, d + 1, '#f4f2ee', 0, h - 2, 0)); break;
    default: g.add(box(w, h, d, c));
  }
  return g;
}

function wallWithOpenings(length, height, openings, color) {
  const g = new THREE.Group(); const t = 5;
  const ops = [...openings].sort((a, b) => a.at - b.at);
  let cur = 0;
  for (const o of ops) {
    if (o.at > cur) g.add(box(o.at - cur, height, t, color, cur + (o.at - cur) / 2, 0, -t / 2));
    if (o.type === 'window') {
      g.add(box(o.w, 30, t, color, o.at + o.w / 2, 0, -t / 2));
      g.add(box(o.w, height - 84, t, color, o.at + o.w / 2, 84, -t / 2));
      g.add(box(o.w, 54, 0.5, '#cfe3ea', o.at + o.w / 2, 30, -t / 2, { transparent: true, opacity: 0.35, roughness: 0.1 }));
      g.add(box(o.w + 2, 1.5, 7, '#f4f1ea', o.at + o.w / 2, 30, -t / 2));
    } else {
      g.add(box(o.w, height - 82, t, color, o.at + o.w / 2, 82, -t / 2));
    }
    cur = o.at + o.w;
  }
  if (cur < length) g.add(box(length - cur, height, t, color, cur + (length - cur) / 2, 0, -t / 2));
  return g;
}

export function buildScene(project, { furnished = true } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f3efe6');
  const { w, d, h, wallColor } = project.room;
  scene.add(new THREE.HemisphereLight('#fffaf0', '#b9a888', 1.1));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.8);
  sun.position.set(w * 0.75 * IN, 6, d * 1.1 * IN); sun.target.position.set(w / 2 * IN, 0, d / 2 * IN);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.1, far: 15 });
  scene.add(sun, sun.target);

  const root = new THREE.Group(); scene.add(root);
  const floor = box(w, 1, d, '#c7a57c', w / 2, -1, d / 2); floor.castShadow = false; root.add(floor);
  // floorboards
  for (let x = 0; x < w; x += 7) { const b = box(0.25, 0.05, d, '#b08f66', x, 0, d / 2); b.castShadow = false; root.add(b); }
  const back = wallWithOpenings(w, h, project.openings.filter((o) => o.wall === 'top'), wallColor); root.add(back);
  const left = wallWithOpenings(d, h, project.openings.filter((o) => o.wall === 'left'), shade(wallColor, -0.03));
  left.rotation.y = -Math.PI / 2; left.position.x = -5 * IN; root.add(left);
  // low cutaway walls on the near sides
  const nr = box(4, 6, d, shade(wallColor, -0.05), w + 2, 0, d / 2); root.add(nr);
  const nb = box(w, 6, 4, shade(wallColor, -0.05), w / 2, 0, d + 2); root.add(nb);

  if (furnished) for (const it of project.items) {
    const m = buildItem(it);
    m.position.set((it.x + it.w / 2) * IN, 0, (it.y + it.d / 2) * IN);
    m.rotation.y = -(it.rot || 0) * Math.PI / 180;
    root.add(m);
  }
  return scene;
}

function makeCamera(project, aspect) {
  const { w, d } = project.room;
  const cam = new THREE.PerspectiveCamera(42, aspect, 0.05, 50);
  const c = new THREE.Vector3(w / 2 * IN, 0.6, d / 2 * IN);
  cam.position.set(c.x + w * IN * 0.5, 3.9, c.z + d * IN * 1.55);
  cam.lookAt(c);
  return { cam, center: c };
}

function makeRenderer(canvas, preserve = false) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: preserve });
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  return r;
}

// Live view
let live = null;
export function mount(container, project) {
  if (!live) {
    const canvas = document.createElement('canvas'); canvas.className = 'three-canvas';
    const renderer = makeRenderer(canvas, true);
    const { cam, center } = makeCamera(project, 1);
    const controls = new OrbitControls(cam, canvas); controls.target.copy(center); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.48;
    live = { canvas, renderer, cam, controls, scene: null, anim: null, key: '' };
    const loop = () => { live.raf = requestAnimationFrame(loop); if (!live.scene) return; if (live.anim) live.anim(); else controls.update(); renderer.render(live.scene, cam); };
    loop();
  }
  if (!container.contains(live.canvas)) container.appendChild(live.canvas);
  resize(container);
  update(project);
}
export function resize(container) {
  if (!live) return;
  const w = container.clientWidth || 800, h = container.clientHeight || 520;
  live.renderer.setSize(w, h, false); live.cam.aspect = w / h; live.cam.updateProjectionMatrix();
}
export function update(project) {
  if (!live) return;
  const key = JSON.stringify([project.room, project.items, project.openings]);
  if (key === live.key) return;
  live.key = key; live.scene = buildScene(project);
}

// Record a 10 s orbit as .webm
export function recordWalkthrough(project, seconds = 10) {
  return new Promise((resolve, reject) => {
    if (!live || !window.MediaRecorder) return reject(new Error('Recording is not supported in this browser'));
    const stream = live.canvas.captureStream(30);
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4e6 });
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => { live.anim = null; resolve(new Blob(chunks, { type: 'video/webm' })); };
    const { center } = makeCamera(project, 1);
    const start = performance.now(); const r = Math.hypot(project.room.w, project.room.d) * IN * 0.95;
    live.anim = () => {
      const t = (performance.now() - start) / (seconds * 1000);
      const a = Math.PI * 0.15 + t * Math.PI * 0.55;
      live.cam.position.set(center.x + Math.cos(a) * r, 2.6 - t * 0.8, center.z + Math.sin(a) * r);
      live.cam.lookAt(center);
      if (t >= 1) { rec.stop(); live.controls.update(); }
    };
    rec.start(200);
  });
}

// Offscreen still for staging and the report
let still = null;
export function snapshot(project, { furnished = true, width = 960, height = 600 } = {}) {
  if (!still) still = makeRenderer(document.createElement('canvas'), true);
  still.setSize(width, height, false); still.setPixelRatio(1);
  const { cam } = makeCamera(project, width / height);
  still.render(buildScene(project, { furnished }), cam);
  return still.domElement.toDataURL('image/jpeg', 0.88);
}

// GLB of one product for the AR sheet
export function productGLB(productId) {
  const p = productById(productId);
  const g = buildItem({ ...p, rot: 0 });
  return new Promise((res, rej) => new GLTFExporter().parse(g, (buf) => res(new Blob([buf], { type: 'model/gltf-binary' })), rej, { binary: true }));
}
