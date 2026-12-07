// Store, persistence, units, geometry, clearance checks, rule-based planner, palette, IndexedDB.
import { PRODUCTS, productById, CAT_WORDS, uid, seedLivingRoom, seedKitchen, seedBedroom, SEED_RENOS, COMPS } from './data.js';

// ---------------- escape + format ----------------
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const kmoney = (n) => (Math.abs(n) >= 1000 ? '$' + (n / 1000).toFixed(n >= 100000 ? 0 : 1) + 'k' : money(n));
export function ftin(inches) {
  const neg = inches < 0; inches = Math.abs(Math.round(inches));
  const f = Math.floor(inches / 12), i = inches % 12;
  return (neg ? '−' : '') + (f ? `${f}′ ${i}″` : `${i}″`);
}
// Accepts 15′ 6″, 15'6", 15 ft 6 in, 186in, 186, 4.7m, 120cm
export function parseLength(str) {
  const s = String(str).trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  let m;
  if ((m = s.match(/^([\d.]+)\s*m$/))) return +m[1] * 39.3701;
  if ((m = s.match(/^([\d.]+)\s*cm$/))) return +m[1] / 2.54;
  if ((m = s.match(/^([\d.]+)\s*(?:'|ft|feet)\s*(?:([\d.]+)\s*(?:"|in|inches)?)?$/))) return +m[1] * 12 + (+m[2] || 0);
  if ((m = s.match(/^([\d.]+)\s*(?:"|in|inches)?$/))) return +m[1];
  return NaN;
}

// ---------------- store ----------------
const KEY = 'habitat.v2';
const SCHEMA = 2;
const listeners = new Set();
let undoStack = [], redoStack = [];

function defaultState() {
  return {
    v: SCHEMA,
    mode: 'home', tab: 'studio', rtab: 'comps',
    project: seedLivingRoom(),
    projects: [],
    selectedId: null, tool: 'select', view: '2d', zoom: 1, inspTab: 'item',
    pendingPlan: null, highlight: null, readOnly: false,
    realty: {
      filter: 'all', radius: 1, manual: [], listPrice: 419000, preparedFor: 'The Rivera family',
      renos: structuredClone(SEED_RENOS), checklist: [true, true, true, false, false],
      stagingRoom: 'living', staging: { living: { photo: null, staged: true }, kitchen: { photo: null, staged: false }, bed: { photo: null, staged: false } },
      stagingRooms: { living: seedLivingRoom(), kitchen: seedKitchen(), bed: seedBedroom() },
      searched: '1842 Linden Ave', hoverComp: null,
    },
  };
}

let state = load();
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.v === SCHEMA) return { ...defaultState(), ...raw, pendingPlan: null, highlight: null, readOnly: false };
  } catch (e) { console.warn('Could not read saved state', e); }
  return defaultState();
}
export const getState = () => state;
export function setState(patch, { history = false } = {}) {
  if (history) { undoStack.push(structuredClone(state.project)); redoStack = []; if (undoStack.length > 50) undoStack.shift(); }
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  persist();
  listeners.forEach((fn) => fn(state));
}
export function updateProject(fn, opts) {
  const p = structuredClone(state.project); fn(p); setState({ project: p }, opts);
}
export function updateRealty(fn) {
  const r = structuredClone(state.realty); fn(r); setState({ realty: r });
}
export const subscribe = (fn) => listeners.add(fn);
export function undo() { if (!undoStack.length) return false; redoStack.push(structuredClone(state.project)); setState({ project: undoStack.pop(), selectedId: null }); return true; }
export function redo() { if (!redoStack.length) return false; undoStack.push(structuredClone(state.project)); setState({ project: redoStack.pop(), selectedId: null }); return true; }
export function resetAll() { localStorage.removeItem(KEY); state = defaultState(); undoStack = []; redoStack = []; listeners.forEach((fn) => fn(state)); }
let persistTimer;
function persist() {
  if (state.readOnly) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const { pendingPlan, highlight, readOnly, ...rest } = state;
      localStorage.setItem(KEY, JSON.stringify(rest));
    } catch (e) { console.warn('Save failed', e); }
  }, 120);
}

// share links: project → base64url(JSON) in the hash
export function encodeShare(project) {
  const { board, ...p } = project; // images stay local
  const json = JSON.stringify(p);
  return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeShare(s) {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  return { ...JSON.parse(decodeURIComponent(escape(atob(b)))), board: [] };
}

// ---------------- derived numbers (single source of truth) ----------------
export function lineItems(items) {
  return items.filter((it) => it.productId && !productById(it.productId)?.existing).map((it) => ({ item: it, product: productById(it.productId) }));
}
export const planTotal = (items) => lineItems(items).reduce((s, l) => s + l.product.price, 0);

// ---------------- geometry ----------------
export function bbox(it) {
  const r = ((it.rot % 360) + 360) % 360 * Math.PI / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  const bw = it.w * c + it.d * s, bd = it.w * s + it.d * c;
  const cx = it.x + it.w / 2, cy = it.y + it.d / 2;
  return { x1: cx - bw / 2, y1: cy - bd / 2, x2: cx + bw / 2, y2: cy + bd / 2 };
}
const inter = (a, b, pad = 0) => a.x1 < b.x2 - pad && b.x1 < a.x2 - pad && a.y1 < b.y2 - pad && b.y1 < a.y2 - pad;
export function clampToRoom(it, room) {
  const b = bbox(it); let dx = 0, dy = 0;
  if (b.x1 < 0) dx = -b.x1; if (b.x2 > room.w) dx = room.w - b.x2;
  if (b.y1 < 0) dy = -b.y1; if (b.y2 > room.d) dy = room.d - b.y2;
  // snap to wall if within 3"
  const b2 = { x1: b.x1 + dx, x2: b.x2 + dx, y1: b.y1 + dy, y2: b.y2 + dy };
  if (b2.x1 > 0 && b2.x1 < 3) dx -= b2.x1; if (room.w - b2.x2 > 0 && room.w - b2.x2 < 3) dx += room.w - b2.x2;
  if (b2.y1 > 0 && b2.y1 < 3) dy -= b2.y1; if (room.d - b2.y2 > 0 && room.d - b2.y2 < 3) dy += room.d - b2.y2;
  it.x = Math.round(it.x + dx); it.y = Math.round(it.y + dy);
  return it;
}
export function doorSwing(o, room) {
  // door swings into the room; returns its square footprint
  if (o.wall === 'bottom') return { x1: o.at, x2: o.at + o.w, y1: room.d - o.w, y2: room.d };
  if (o.wall === 'top') return { x1: o.at, x2: o.at + o.w, y1: 0, y2: o.w };
  if (o.wall === 'left') return { x1: 0, x2: o.w, y1: o.at, y2: o.at + o.w };
  return { x1: room.w - o.w, x2: room.w, y1: o.at, y2: o.at + o.w };
}

// ---------------- computed clearance ----------------
export function clearance(project) {
  const { room, items, openings } = project;
  const solid = items.filter((i) => !productById(i.productId)?.floor);
  const checks = [];

  // 1. Walkway from the main door into the room: clear width of the lane through the door centre.
  const door = openings.find((o) => o.type === 'door');
  if (door && (door.wall === 'bottom' || door.wall === 'top')) {
    const cx = door.at + door.w / 2;
    let min = Infinity, at = null;
    const yFrom = door.wall === 'bottom' ? room.d : 0, yTo = door.wall === 'bottom' ? room.d * 0.42 : room.d * 0.58;
    const step = yFrom > yTo ? -2 : 2;
    for (let y = yFrom; step < 0 ? y >= yTo : y <= yTo; y += step) {
      let L = 0, R = room.w, blocked = false;
      for (const it of solid) {
        const b = bbox(it);
        if (y < b.y1 || y > b.y2) continue;
        if (b.x1 <= cx && b.x2 >= cx) { blocked = true; L = b.x1; R = b.x2; break; }
        if (b.x2 <= cx) L = Math.max(L, b.x2); else R = Math.min(R, b.x1);
      }
      const width = blocked ? 0 : R - L;
      if (width < min) { min = width; at = { x1: blocked ? L : L, x2: blocked ? R : R, y1: y - 6, y2: y + 6, blocked }; }
    }
    const ok = min >= 36;
    checks.push({
      id: 'walkway', ok, level: ok ? 'ok' : min >= 30 ? 'warn' : 'bad',
      label: ok ? `Walkway ${ftin(min)} ≥ 36″` : min === 0 ? 'Walkway blocked' : `Walkway ${ftin(min)} < 36″`,
      detail: 'Clear lane from the door into the room. Target 36″, never under 30″.',
      area: ok ? null : { x1: at.x1, x2: at.x2, y1: Math.max(0, at.y1), y2: Math.min(room.d, at.y2) },
    });
  }

  // 2. Door swing area clear
  const swings = openings.filter((o) => o.type === 'door').map((o) => doorSwing(o, room));
  const swingHit = swings.find((s) => solid.some((it) => inter(bbox(it), s, 0.5)));
  checks.push({ id: 'door', ok: !swingHit, level: swingHit ? 'bad' : 'ok', label: swingHit ? 'Door swing blocked' : 'Door swing clear', detail: 'Nothing in the arc of the door.', area: swingHit || null });

  // 3. Coffee table 14–18" from sofa
  const sofa = items.find((i) => i.cat === 'sofa'), table = items.find((i) => i.cat === 'coffee');
  if (sofa && table) {
    const a = bbox(sofa), b = bbox(table);
    const gx = Math.max(b.x1 - a.x2, a.x1 - b.x2, 0), gy = Math.max(b.y1 - a.y2, a.y1 - b.y2, 0);
    const gap = Math.round(Math.max(gx, gy));
    const ok = gap >= 14 && gap <= 18;
    checks.push({ id: 'coffee', ok, level: ok ? 'ok' : 'warn', label: `Coffee table ${gap}″ from sofa`, detail: 'Comfortable reach is 14–18″.', area: ok ? null : { x1: Math.min(a.x1, b.x1), x2: Math.max(a.x2, b.x2), y1: Math.min(a.y2, b.y2), y2: Math.max(a.y1, b.y1) } });
  }

  // 4. Overlaps / outside walls
  let bad = null;
  for (const it of items) {
    const b = bbox(it);
    if (b.x1 < -0.5 || b.y1 < -0.5 || b.x2 > room.w + 0.5 || b.y2 > room.d + 0.5) { bad = { area: b, msg: `${it.name} outside walls` }; break; }
  }
  if (!bad) {
    outer: for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const a = bbox(solid[i]), b = bbox(solid[j]);
      if (inter(a, b, 0.5)) { bad = { area: { x1: Math.max(a.x1, b.x1), x2: Math.min(a.x2, b.x2), y1: Math.max(a.y1, b.y1), y2: Math.min(a.y2, b.y2) }, msg: 'Items overlap' }; break outer; }
    }
  }
  checks.push({ id: 'overlap', ok: !bad, level: bad ? 'bad' : 'ok', label: bad ? bad.msg : 'No overlaps', detail: 'Every item sits inside the walls without collisions.', area: bad?.area || null });
  return checks;
}

// find a free spot for a new item (grid search, prefers walls)
export function findFreeSpot(project, it) {
  const candidates = [];
  for (let y = 0; y <= project.room.d - it.d; y += 6) for (let x = 0; x <= project.room.w - it.w; x += 6) {
    const wallDist = Math.min(x, y, project.room.w - x - it.w, project.room.d - y - it.d);
    candidates.push({ x, y, score: wallDist });
  }
  candidates.sort((a, b) => a.score - b.score);
  for (const c of candidates) {
    const test = { ...structuredClone(project), items: [...project.items, { ...it, x: c.x, y: c.y }] };
    if (clearance(test).every((k) => k.ok || k.id === 'coffee')) return { x: c.x, y: c.y };
  }
  return { x: Math.round((project.room.w - it.w) / 2), y: Math.round((project.room.d - it.d) / 2) };
}

export function makeItem(productId, x = 0, y = 0, rot = 0) {
  const p = productById(productId);
  return { id: uid(), productId, name: p.name, cat: p.cat, x, y, w: p.w, d: p.d, h: p.h, rot, color: p.color };
}

// ---------------- rule-based planner ----------------
const catFromText = (t) => Object.entries(CAT_WORDS).filter(([, ws]) => ws.some((w) => new RegExp(`\\b${w}s?\\b`).test(t))).map(([c]) => c);

export function parseBudget(t) {
  const s = t.replace(/(\d),(\d)/g, '$1$2');
  const m = s.match(/\$\s?(\d+(?:\.\d+)?)\s*(k)?\b/i) || s.match(/(?:under|below|budget|max|up to|within)\s+(?:of\s+)?(\d+(?:\.\d+)?)\s*(k)?\b/i);
  if (!m) return null;
  return Math.round(+m[1] * (m[2] ? 1000 : 1));
}

export function runPlanner(project, promptText) {
  const t = promptText.toLowerCase();
  const budget = parseBudget(promptText) ?? project.budget;
  const rationale = [];
  const keepCats = new Set();
  for (const m of t.matchAll(/keep (?:the |my )?([a-z ]+?)(?:,|\.|$| and )/g)) catFromText(m[1]).forEach((c) => keepCats.add(c));
  const items = structuredClone(project.items);
  const before = new Map(project.items.map((i) => [i.id, i]));
  const added = [];
  const { room } = project;

  if (keepCats.size) rationale.push(`Kept your ${[...keepCats].map((c) => CAT_WORDS[c][0]).join(', ')} exactly where it is.`);

  // Goal: reading corner near the window
  if (/read/.test(t)) {
    const win = project.openings.find((o) => o.type === 'window' && o.wall === 'top') || { at: room.w - 60, w: 60 };
    let chair = items.find((i) => i.cat === 'chair');
    if (!chair) { chair = makeItem('p-chair-cane'); items.push(chair); added.push(chair.id); }
    const cx = Math.min(room.w - chair.w - 14, Math.max(0, win.at + win.w - chair.w));
    if (!keepCats.has('chair')) { chair.x = cx; chair.y = 14; chair.rot = 0; }
    const reuse = (cat, pid) => { let it = items.find((i) => i.cat === cat); if (!it) { it = makeItem(pid); items.push(it); added.push(it.id); } return it; };
    const lamp = reuse('lamp', 'p-lamp-arc'); lamp.x = Math.min(chair.x + chair.w, room.w - lamp.w); lamp.y = 8;
    const side = reuse('side', 'p-side-oak'); side.x = chair.x - side.w - 4; side.y = Math.round(chair.y + (chair.d - side.d) / 2);
    rationale.push('Moved the lounge chair under the window for daylight, with a floor lamp and side table to make a reading corner.');
    rationale.push('Freeing the chair’s old spot widens the walkway from the door.');
  }
  // Goal: better flow — push the chair out of the door lane
  if (/flow|walk|space|open/.test(t) && !/read/.test(t)) {
    const chair = items.find((i) => i.cat === 'chair');
    if (chair && !keepCats.has('chair')) { chair.x = Math.max(0, chair.x - 18); rationale.push('Shifted the chair 18″ toward the seating group to widen the walkway.'); }
  }
  // Explicit adds in prompt ("add a plant", "add a bookshelf")
  for (const m of t.matchAll(/add (?:a |an |some )?([a-z ]+?)(?:,|\.|$| and )/g)) {
    for (const c of catFromText(m[1])) {
      if (items.some((i) => i.cat === c && added.includes(i.id))) continue;
      const p = PRODUCTS.filter((p) => p.cat === c && !p.existing).sort((a, b) => b.price - a.price)[0];
      if (!p) continue;
      const it = makeItem(p.id); Object.assign(it, findFreeSpot({ ...project, items }, it)); items.push(it); added.push(it.id);
      rationale.push(`Added a ${p.name.toLowerCase()} in a free spot along the wall.`);
    }
  }
  // Explicit removals
  for (const m of t.matchAll(/(?:remove|drop|lose) (?:the |my )?([a-z ]+?)(?:,|\.|$| and )/g)) {
    for (const c of catFromText(m[1])) {
      const idx = items.findIndex((i) => i.cat === c && !keepCats.has(c));
      if (idx >= 0) { rationale.push(`Removed the ${items[idx].name.toLowerCase()}.`); items.splice(idx, 1); }
    }
  }
  // Palette shift
  const colors = {};
  if (/earth|warm|cozy|cosy/.test(t)) {
    const earthy = { rug: '#c9a77a', chair: '#8a5a3b', coffee: '#7a5536', side: '#7a5536', lamp: '#b8893f' };
    items.forEach((i) => { if (earthy[i.cat] && !keepCats.has(i.cat)) colors[i.id] = earthy[i.cat]; });
    rationale.push('Shifted accent colors toward clay, walnut, and ochre for an earthier feel.');
  }

  // Fit the budget: swap to the cheapest same-category alternative with the biggest saving, then drop extras.
  const swaps = [];
  const total = () => planTotal(items);
  let guard = 0;
  while (total() > budget && guard++ < 30) {
    let best = null;
    for (const it of items) {
      if (keepCats.has(it.cat) || productById(it.productId)?.existing) continue;
      const cur = productById(it.productId);
      const alt = PRODUCTS.filter((p) => p.cat === it.cat && !p.existing && p.price < cur.price).sort((a, b) => a.price - b.price)[0];
      if (alt && (!best || cur.price - alt.price > best.saving)) best = { it, alt, saving: cur.price - alt.price };
    }
    if (!best) break;
    const { it, alt } = best;
    swaps.push({ itemId: it.id, from: it.productId, productId: alt.id });
    Object.assign(it, { productId: alt.id, name: alt.name, w: alt.w, d: alt.d, h: alt.h, color: colors[it.id] || alt.color });
  }
  const dropOrder = ['side', 'lamp', 'plant', 'shelf', 'console'];
  for (const c of dropOrder) {
    if (total() <= budget) break;
    const idx = items.findIndex((i) => i.cat === c && !keepCats.has(c) && !productById(i.productId)?.existing);
    if (idx >= 0) { rationale.push(`Left out the ${items[idx].name.toLowerCase()} to hold the budget.`); items.splice(idx, 1); }
  }
  const kept = swaps.filter((w) => items.some((i) => i.id === w.itemId) && before.has(w.itemId));
  const swappedIds = new Set(kept.map((w) => w.itemId));
  if (swappedIds.size) rationale.push(`Swapped ${swappedIds.size} item${swappedIds.size > 1 ? 's' : ''} for lower-priced matches to stay within ${money(budget)}.`);
  swaps.splice(0, swaps.length, ...[...swappedIds].map((id) => ({ itemId: id, from: before.get(id).productId, productId: items.find((i) => i.id === id).productId })));
  items.forEach((i) => clampToRoom(i, room));

  if (!rationale.length) rationale.push('No specific goal recognized, so the layout was only tuned to the budget.');
  const result = { ...project, items };
  const checks = clearance(result);
  const failing = checks.filter((c) => !c.ok);
  rationale.push(failing.length ? `Heads up: ${failing.map((c) => c.label.toLowerCase()).join(', ')}.` : 'All clearance checks pass.');

  // Build the PlanResult diff
  const after = new Map(items.map((i) => [i.id, i]));
  const plan = {
    planner: 'Rule-based planner', budget, rationale, colors, swaps,
    keep: [...before.keys()].filter((id) => after.has(id) && !added.includes(id)),
    remove: [...before.keys()].filter((id) => !after.has(id)),
    add: items.filter((i) => added.includes(i.id)).map((i) => ({ ...i })),
    move: items.filter((i) => before.has(i.id) && (before.get(i.id).x !== i.x || before.get(i.id).y !== i.y || before.get(i.id).rot !== i.rot)).map((i) => ({ itemId: i.id, x: i.x, y: i.y, rotation: i.rot })),
    resultItems: items.map((i) => ({ ...i, color: colors[i.id] || i.color })),
    totalBefore: planTotal(project.items), totalAfter: total(),
  };
  return plan;
}

// ---------------- palette (k-means in Lab) ----------------
function srgbToLin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function rgbToLab([r, g, b]) {
  const R = srgbToLin(r), G = srgbToLin(g), B = srgbToLin(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const rgbToHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const deltaE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export async function extractPalette(imgEls, k = 5) {
  const px = [];
  const c = document.createElement('canvas'); const ctx = c.getContext('2d', { willReadFrequently: true });
  for (const img of imgEls) {
    const s = 64; c.width = s; c.height = s;
    try { ctx.drawImage(img, 0, 0, s, s); const d = ctx.getImageData(0, 0, s, s).data; for (let i = 0; i < d.length; i += 4 * 2) px.push([d[i], d[i + 1], d[i + 2]]); } catch (e) { /* cross-origin image: skip */ }
  }
  if (px.length < k) return [];
  const labs = px.map(rgbToLab);
  // k-means++ init
  let cents = [labs[Math.floor(labs.length / 2)]];
  while (cents.length < k) {
    const dists = labs.map((p) => Math.min(...cents.map((c) => deltaE(p, c))) ** 2);
    const sum = dists.reduce((a, b) => a + b, 0); let r = Math.random() * sum, i = 0;
    while ((r -= dists[i]) > 0 && i < labs.length - 1) i++;
    cents.push(labs[i]);
  }
  let assign = new Array(labs.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    assign = labs.map((p) => { let bi = 0, bd = Infinity; cents.forEach((c, j) => { const dd = deltaE(p, c); if (dd < bd) { bd = dd; bi = j; } }); return bi; });
    cents = cents.map((c, j) => {
      const mem = px.filter((_, i) => assign[i] === j); if (!mem.length) return c;
      return rgbToLab([0, 1, 2].map((ch) => mem.reduce((s, p) => s + p[ch], 0) / mem.length));
    });
  }
  const clusters = cents.map((_, j) => {
    const mem = px.filter((_, i) => assign[i] === j);
    const rgb = mem.length ? [0, 1, 2].map((ch) => mem.reduce((s, p) => s + p[ch], 0) / mem.length) : [0, 0, 0];
    return { hex: rgbToHex(rgb), lab: rgbToLab(rgb), n: mem.length };
  });
  return clusters.filter((c) => c.lab[0] > 12 && c.lab[0] < 94).sort((a, b) => b.n - a.n).slice(0, 4).map((c) => c.hex);
}

export function paletteToItems(palette, items) {
  if (!palette.length) return {};
  const P = palette.map((h) => ({ h, lab: rgbToLab(hexToRgb(h)), chroma: 0 }));
  P.forEach((p) => (p.chroma = Math.hypot(p.lab[1], p.lab[2])));
  const light = [...P].sort((a, b) => b.lab[0] - a.lab[0])[0].h;
  const dark = [...P].sort((a, b) => a.lab[0] - b.lab[0])[0].h;
  const strong = [...P].filter((p) => p.lab[0] > 25 && p.lab[0] < 80).sort((a, b) => b.chroma - a.chroma)[0]?.h || P[0].h;
  const mid = [...P].sort((a, b) => a.lab[0] - b.lab[0])[Math.floor(P.length / 2)].h;
  const role = { rug: light, chair: strong, console: dark, coffee: mid, side: mid, lamp: light, shelf: mid, bed: light };
  const out = {};
  items.forEach((i) => { if (role[i.cat] && !productById(i.productId)?.existing) out[i.id] = role[i.cat]; });
  return out;
}
export function matchesBoard(product, palette) {
  if (!palette.length) return false;
  const lab = rgbToLab(hexToRgb(product.color));
  return palette.some((h) => deltaE(lab, rgbToLab(hexToRgb(h))) < 22);
}

// ---------------- IndexedDB for images ----------------
let dbp;
function db() {
  dbp ??= new Promise((res, rej) => { const r = indexedDB.open('habitat-media', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return dbp;
}
export async function putImage(id, dataUrl) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('img', 'readwrite'); tx.objectStore('img').put(dataUrl, id); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
export async function getImage(id) { const d = await db(); return new Promise((res) => { const r = d.transaction('img').objectStore('img').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }

export function downscale(src, max = 1600) {
  return new Promise((res, rej) => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      try { res(c.toDataURL('image/jpeg', 0.85)); } catch (e) { rej(e); }
    };
    img.onerror = rej; img.src = src;
  });
}

// ---------------- Realty math ----------------
export function milesBetween(a, b) {
  const R = 3958.8, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function fitScore(subject, c, dist) {
  const months = Math.max(0, (new Date('2026-12-06') - new Date(c.date)) / 2.6e9);
  const s = 100 - Math.abs(c.sqft - subject.sqft) / subject.sqft * 120 - Math.abs(c.beds - subject.beds) * 8 - dist * 18 - months * 2;
  return Math.max(0, Math.min(100, Math.round(s)));
}
export const median = (arr) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const quantile = (arr, q) => { const s = [...arr].sort((a, b) => a - b); const p = (s.length - 1) * q; const lo = Math.floor(p); return s[lo] + (s[Math.ceil(p)] - s[lo]) * (p - lo); };
export const allComps = (r) => [...COMPS.map((c) => ({ ...c, source: 'synthetic' })), ...r.manual];
