import { PRODUCTS, productById, CAT_WORDS, uid, seedLivingRoom } from './data.js';
import {
  getState, setState, updateProject, subscribe, undo, redo, resetAll, esc, money, ftin, parseLength,
  planTotal, lineItems, bbox, clampToRoom, clearance, findFreeSpot, makeItem, runPlanner, parseBudget,
  extractPalette, paletteToItems, matchesBoard, putImage, getImage, downscale, encodeShare, decodeShare,
} from './core.js';
import { initRealty, renderRealty } from './realty.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------------- toast + modal ----------------
let toastT;
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }
export function openModal(html) { $('#modal-body').innerHTML = html; $('#modal').hidden = false; $('#modal-x').focus(); }
export function closeModal() { $('#modal').hidden = true; $('#modal-body').innerHTML = ''; }
$('#modal-x').onclick = closeModal;
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
export function loadScript(src, module = false) {
  return new Promise((res, rej) => { if ($(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; if (module) s.type = 'module'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}

// ---------------- routing ----------------
const TABS = {
  home: [['board', 'Inspiration'], ['studio', 'Studio'], ['projects', 'Projects']],
  realty: [['comps', 'Property & comps'], ['staging', 'Staging & prep'], ['report', 'Report']],
};
function go(mode, tab) {
  const s = getState();
  tab ||= mode === 'home' ? s.tab : s.rtab;
  setState(mode === 'home' ? { mode, tab } : { mode, rtab: tab });
  history.replaceState(null, '', `#/${mode}/${tab}`);
}
$$('.mode-switch button').forEach((b) => (b.onclick = () => go(b.dataset.mode)));
$('#subtabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(getState().mode, b.dataset.tab); });

// ---------------- render ----------------
let view3d = null;
function render() {
  const s = getState();
  $$('.mode-switch button').forEach((b) => b.classList.toggle('on', b.dataset.mode === s.mode));
  const cur = s.mode === 'home' ? s.tab : s.rtab;
  $('#subtabs').innerHTML = TABS[s.mode].map(([id, label]) => `<button data-tab="${id}" class="${id === cur ? 'on' : ''}">${label}</button>`).join('');
  $$('.view').forEach((v) => (v.hidden = v.id !== `v-${cur}`));
  $('#readonly-banner').hidden = !s.readOnly;
  $('#notice').innerHTML = s.mode === 'home'
    ? `<b>Sources:</b> product prices and dimensions are a demo catalog · palette computed from your board images · planner is rule-based and runs in the browser.`
    : `<b>Sources:</b> property facts, value estimate, and comps are a <b>synthetic demo fixture</b> (dated Dec 6, 2026) in RentCast's response shape · market trend is synthetic in Zillow ZHVI format · map © OpenStreetMap contributors. A value estimate is not an appraisal.`;
  if (s.mode === 'home') {
    if (s.tab === 'studio') renderStudio(s);
    if (s.tab === 'board') renderBoard(s);
    if (s.tab === 'projects') renderProjects(s);
  } else renderRealty(s);
}
subscribe(render);

// ================================================================
// STUDIO
// ================================================================
const svg = $('#plan');
const PAD = 26;
let drag = null, measureStart = null, measureHover = null;

function renderStudio(s) {
  const p = s.project;
  if (document.activeElement !== $('#prompt')) $('#prompt').value = p.prompt;
  if (document.activeElement !== $('#budget')) $('#budget').value = p.budget;
  $$('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === s.view));
  $$('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === s.tool));
  $$('[data-insp]').forEach((b) => b.classList.toggle('on', b.dataset.insp === s.inspTab));
  $('#zoom-label').textContent = Math.round(s.zoom * 100) + '%';
  $('#record-btn').disabled = s.view !== '3d';
  $('#record-btn').title = s.view !== '3d' ? 'Switch to 3D to record' : 'Record a 10-second orbit as .webm';
  const in3d = s.view === '3d';
  svg.style.display = in3d ? 'none' : '';
  $('#three-host').hidden = !in3d;
  $('#canvas-hint').textContent = in3d ? 'Drag to orbit · scroll to zoom' : s.tool === 'measure' ? 'Click two points to measure · Esc clears' : 'Drag to move · R rotates · arrows nudge 1″ (Shift 6″) · click a wall length to edit';
  if (in3d) {
    (view3d ? Promise.resolve(view3d) : import('./view3d.js').then((m) => (view3d = m))).then((m) => m.mount($('#three-host'), getState().pendingPlan ? { ...p, items: getState().pendingPlan.resultItems } : p)).catch((e) => { console.error(e); toast('3D needs an internet connection the first time (three.js loads from a CDN).'); });
  }
  drawPlan(s);
  renderChecks(s);
  renderInspector(s);
  renderBudget(s);
  renderCatalog(s);
  renderPlanCard(s);
}

function drawPlan(s) {
  const p = s.project; const { w, d } = p.room;
  const wrap = $('#canvas-wrap');
  const avail = Math.max(300, wrap.clientWidth - 40), availH = Math.max(300, wrap.clientHeight - 40);
  const fit = Math.min(avail / (w + PAD * 2), availH / (d + PAD * 2));
  svg.setAttribute('viewBox', `${-PAD} ${-PAD} ${w + PAD * 2} ${d + PAD * 2}`);
  svg.style.width = (w + PAD * 2) * fit * s.zoom + 'px';
  svg.style.height = (d + PAD * 2) * fit * s.zoom + 'px';
  svg.classList.toggle('measuring', s.tool === 'measure');

  const checks = clearance(p);
  const plan = s.pendingPlan;
  let out = `<defs>
    <pattern id="boards" width="7" height="200" patternUnits="userSpaceOnUse"><rect width="7" height="200" fill="#efe3cf"/><line x1="0" y1="0" x2="0" y2="200" stroke="#e2d3b8" stroke-width=".5"/></pattern>
    <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="rgba(180,72,60,.12)"/><line x1="0" y1="0" x2="0" y2="5" stroke="rgba(180,72,60,.55)" stroke-width="1.4"/></pattern>
  </defs>`;
  out += `<rect x="0" y="0" width="${w}" height="${d}" fill="url(#boards)"/>`;
  out += `<rect x="-3" y="-3" width="${w + 6}" height="${d + 6}" fill="none" stroke="#2f3a32" stroke-width="6"/>`;
  // openings
  for (const o of p.openings) {
    const horiz = o.wall === 'top' || o.wall === 'bottom';
    const y = o.wall === 'top' ? -3 : o.wall === 'bottom' ? d + 3 : 0;
    const x = o.wall === 'left' ? -3 : o.wall === 'right' ? w + 3 : 0;
    if (horiz) {
      out += `<line x1="${o.at}" y1="${y}" x2="${o.at + o.w}" y2="${y}" stroke="${o.type === 'window' ? '#fff' : '#efe3cf'}" stroke-width="7"/>`;
      if (o.type === 'window') out += `<line x1="${o.at}" y1="${y - 2}" x2="${o.at + o.w}" y2="${y - 2}" stroke="#7fa7b5" stroke-width="1.2"/><line x1="${o.at}" y1="${y + 2}" x2="${o.at + o.w}" y2="${y + 2}" stroke="#7fa7b5" stroke-width="1.2"/>`;
      else {
        const hx = o.hinge === 'right' ? o.at + o.w : o.at, fx = o.hinge === 'right' ? o.at : o.at + o.w;
        const dir = o.wall === 'bottom' ? -1 : 1; const yy = o.wall === 'bottom' ? d : 0;
        const sweep = (o.hinge === 'right') === (o.wall === 'bottom') ? 1 : 0;
        out += `<path d="M ${fx} ${yy} A ${o.w} ${o.w} 0 0 ${sweep} ${hx} ${yy + dir * o.w}" fill="rgba(47,74,58,.05)" stroke="#8fa98a" stroke-width=".8" stroke-dasharray="3 2"/>`;
        out += `<line x1="${hx}" y1="${yy}" x2="${hx}" y2="${yy + dir * o.w}" stroke="#2f3a32" stroke-width="1.6"/>`;
      }
    } else {
      out += `<line x1="${x}" y1="${o.at}" x2="${x}" y2="${o.at + o.w}" stroke="#fff" stroke-width="7"/>`;
    }
  }
  // dimension labels (click to edit)
  out += `<g class="dim" data-dim="w"><line x1="0" y1="${-PAD + 8}" x2="${w}" y2="${-PAD + 8}" stroke="#8fa98a" stroke-width=".6"/><rect x="${w / 2 - 20}" y="${-PAD + 2}" width="40" height="12" fill="#fffdf8"/><text x="${w / 2}" y="${-PAD + 11.5}" text-anchor="middle" font-size="8" font-family="DM Sans" font-weight="600" fill="#66705f">${ftin(w)}</text></g>`;
  out += `<g class="dim" data-dim="d"><line x1="${-PAD + 8}" y1="0" x2="${-PAD + 8}" y2="${d}" stroke="#8fa98a" stroke-width=".6"/><rect x="${-PAD + 1}" y="${d / 2 - 18}" width="14" height="36" fill="#fffdf8"/><text transform="translate(${-PAD + 11},${d / 2}) rotate(-90)" text-anchor="middle" font-size="8" font-family="DM Sans" font-weight="600" fill="#66705f">${ftin(d)}</text></g>`;

  // items: rugs first
  const removed = new Set(plan?.remove || []);
  const sorted = [...p.items].sort((a, b) => (productById(b.productId)?.floor ? 1 : 0) - (productById(a.productId)?.floor ? 1 : 0));
  for (const it of sorted) out += itemSVG(it, { selected: it.id === s.selectedId, removed: removed.has(it.id), dim: !!plan });

  // problem areas (computed)
  for (const c of checks) if (c.area) {
    const a = c.area; const strong = s.highlight === c.id;
    out += `<rect x="${a.x1}" y="${a.y1}" width="${Math.max(2, a.x2 - a.x1)}" height="${Math.max(2, a.y2 - a.y1)}" fill="url(#hatch)" stroke="#b4483c" stroke-width="${strong ? 1.6 : .8}" ${strong ? '' : 'stroke-dasharray="3 2"'} pointer-events="none"/>`;
  }
  // plan ghosts
  if (plan) {
    const before = new Map(p.items.map((i) => [i.id, i]));
    for (const it of plan.resultItems) {
      const prev = before.get(it.id);
      const moved = prev && (prev.x !== it.x || prev.y !== it.y || prev.rot !== it.rot);
      const swapped = prev && prev.productId !== it.productId;
      if (!prev || moved || swapped || prev.color !== it.color) {
        out += itemSVG(it, { ghost: !prev ? 'add' : 'move' });
        if (moved) out += `<line x1="${prev.x + prev.w / 2}" y1="${prev.y + prev.d / 2}" x2="${it.x + it.w / 2}" y2="${it.y + it.d / 2}" stroke="#36587a" stroke-width="1" stroke-dasharray="3 2" marker-end="url(#arrow)" pointer-events="none"/>`;
      }
    }
    out = out.replace('</defs>', `<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#36587a"/></marker></defs>`);
  }
  // measurements
  const ms = [...p.measures];
  if (measureStart && measureHover) ms.push({ x1: measureStart.x, y1: measureStart.y, x2: measureHover.x, y2: measureHover.y, live: true });
  for (const m of ms) {
    const len = Math.hypot(m.x2 - m.x1, m.y2 - m.y1); const mx = (m.x1 + m.x2) / 2, my = (m.y1 + m.y2) / 2;
    out += `<g pointer-events="none"><line x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke="#c4602b" stroke-width="1.2" ${m.live ? 'stroke-dasharray="3 2"' : ''}/>
      <circle cx="${m.x1}" cy="${m.y1}" r="1.8" fill="#c4602b"/><circle cx="${m.x2}" cy="${m.y2}" r="1.8" fill="#c4602b"/>
      <rect x="${mx - 17}" y="${my - 6.5}" width="34" height="12" rx="3" fill="#c4602b"/><text x="${mx}" y="${my + 2.5}" text-anchor="middle" font-size="7.5" font-weight="700" font-family="DM Sans" fill="#fff">${ftin(len)}</text></g>`;
  }
  if (measureStart && !measureHover) out += `<circle cx="${measureStart.x}" cy="${measureStart.y}" r="2" fill="#c4602b"/>`;
  svg.innerHTML = out;
}

function itemSVG(it, { selected, removed, ghost, dim } = {}) {
  const p = productById(it.productId) || {};
  const cx = it.x + it.w / 2, cy = it.y + it.d / 2;
  const floor = p.floor;
  const fill = it.color;
  let stroke = 'rgba(31,42,34,.55)', sw = 0.7, dash = '', op = floor ? 0.7 : 1;
  if (selected) { stroke = '#2f4a3a'; sw = 1.8; }
  if (ghost === 'add') { stroke = '#2f7a4a'; sw = 1.4; dash = 'stroke-dasharray="4 2"'; op = 0.75; }
  if (ghost === 'move') { stroke = '#36587a'; sw = 1.4; dash = 'stroke-dasharray="4 2"'; op = 0.7; }
  if (dim && !ghost) op *= 0.55;
  const label = it.w >= 22 && !floor ? `<text y="2" text-anchor="middle" font-size="${Math.min(7, it.w / 7)}" font-family="DM Sans" font-weight="600" fill="${lum(fill) > 0.55 ? '#2a3329' : '#fff'}" transform="rotate(${-it.rot})">${esc(shortName(it))}</text>` : '';
  const back = floor ? '' : `<line x1="${-it.w / 2 + 2}" y1="${-it.d / 2 + 1.2}" x2="${it.w / 2 - 2}" y2="${-it.d / 2 + 1.2}" stroke="rgba(0,0,0,.35)" stroke-width="2.2" stroke-linecap="round"/>`;
  const shape = it.cat === 'side' || it.cat === 'lamp' || it.cat === 'plant' || it.cat === 'dining' || it.cat === 'stool'
    ? `<ellipse rx="${it.w / 2}" ry="${it.d / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${dash}/>`
    : `<rect x="${-it.w / 2}" y="${-it.d / 2}" width="${it.w}" height="${it.d}" rx="${floor ? 1 : 3}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${dash} ${floor ? 'stroke-dasharray="2 2"' : ''}/>`;
  const rm = removed ? `<g transform="rotate(${-it.rot})"><rect x="${-it.w / 2}" y="${-it.d / 2}" width="${it.w}" height="${it.d}" fill="rgba(180,72,60,.25)" stroke="#b4483c" stroke-width="1.4"/><line x1="${-it.w / 2}" y1="${-it.d / 2}" x2="${it.w / 2}" y2="${it.d / 2}" stroke="#b4483c"/></g>` : '';
  const sel = selected ? `<text y="${it.d / 2 + 9}" text-anchor="middle" font-size="6.5" font-family="DM Sans" fill="#2f4a3a" font-weight="700" transform="rotate(${-it.rot})">${ftin(it.w)} × ${ftin(it.d)}</text>` : '';
  const price = ghost === 'add' ? `<text y="${-it.d / 2 - 3}" text-anchor="middle" font-size="6" font-weight="700" font-family="DM Sans" fill="#2f7a4a">+${money(p.price || 0)}</text>` : '';
  return `<g class="${ghost ? 'ghost' : 'item'}" data-id="${esc(it.id)}" transform="translate(${cx} ${cy}) rotate(${it.rot})" opacity="${op}" ${ghost ? 'pointer-events="none"' : ''}>${shape}${back}${label}${rm}${sel}${price}</g>`;
}
const shortName = (it) => ({ sofa: 'Sofa', coffee: 'Coffee table', chair: 'Chair', console: 'Console', lamp: '', side: '', bed: 'Bed', shelf: 'Shelf', island: 'Island', counter: 'Counter', dining: 'Table' }[it.cat] ?? '');
function lum(hex) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.299 * r + 0.587 * g + 0.114 * b; }

function svgPoint(e) {
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const r = pt.matrixTransform(svg.getScreenCTM().inverse());
  return { x: r.x, y: r.y };
}
svg.addEventListener('pointerdown', (e) => {
  const s = getState(); if (s.readOnly) return;
  const pt = svgPoint(e);
  if (e.target.closest('.dim')) return editDim(e.target.closest('.dim').dataset.dim, e);
  if (s.tool === 'measure') {
    const snap = { x: Math.round(pt.x), y: Math.round(pt.y) };
    if (!measureStart) { measureStart = snap; measureHover = null; drawPlan(s); }
    else { const m = { x1: measureStart.x, y1: measureStart.y, x2: snap.x, y2: snap.y }; measureStart = measureHover = null; updateProject((p) => p.measures.push(m), { history: true }); toast(`Measured ${ftin(Math.hypot(m.x2 - m.x1, m.y2 - m.y1))}`); }
    return;
  }
  const g = e.target.closest('.item');
  if (!g) { setState({ selectedId: null, highlight: null }); return; }
  const it = s.project.items.find((i) => i.id === g.dataset.id);
  svg.setPointerCapture(e.pointerId);
  drag = { id: it.id, dx: pt.x - it.x, dy: pt.y - it.y, moved: false, startX: it.x, startY: it.y };
  setState({ selectedId: it.id, inspTab: 'item' });
});
svg.addEventListener('pointermove', (e) => {
  const s = getState();
  if (s.tool === 'measure' && measureStart) { const pt = svgPoint(e); measureHover = { x: Math.round(pt.x), y: Math.round(pt.y) }; drawPlan(s); return; }
  if (!drag) return;
  const pt = svgPoint(e);
  const nx = Math.round(pt.x - drag.dx), ny = Math.round(pt.y - drag.dy);
  const it = s.project.items.find((i) => i.id === drag.id);
  if (!it || (nx === it.x && ny === it.y)) return;
  if (!drag.moved) { drag.moved = true; setState({}, { history: true }); }
  updateProject((p) => { const i = p.items.find((x) => x.id === drag.id); i.x = nx; i.y = ny; clampToRoom(i, p.room); });
});
svg.addEventListener('pointerup', () => { drag = null; });

function editDim(which, e) {
  const s = getState();
  const input = document.createElement('input'); input.className = 'dim-editor';
  input.value = ftin(s.project.room[which]);
  const wrap = $('#canvas-wrap'), r = wrap.getBoundingClientRect();
  input.style.left = e.clientX - r.left + wrap.scrollLeft - 48 + 'px'; input.style.top = e.clientY - r.top + wrap.scrollTop - 14 + 'px';
  wrap.appendChild(input); input.focus(); input.select();
  const done = (commit) => {
    if (commit) {
      const v = parseLength(input.value);
      if (v >= 48 && v <= 600) updateProject((p) => { p.room[which] = Math.round(v); p.items.forEach((i) => clampToRoom(i, p.room)); }, { history: true });
      else toast('Try a length like 15′ 6″, 186in, or 4.7m');
    }
    input.remove();
  };
  input.onkeydown = (ev) => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') done(false); };
  input.onblur = () => input.isConnected && done(true);
}

// checks
function renderChecks(s) {
  const p = s.pendingPlan ? { ...s.project, items: s.pendingPlan.resultItems } : s.project;
  $('#checks').innerHTML = clearance(p).map((c) => `<button class="chip ${c.level === 'ok' ? '' : c.level} ${s.highlight === c.id ? 'active' : ''}" data-check="${c.id}" title="${esc(c.detail)}"><i>${c.ok ? '✓' : '⚠'}</i>${esc(c.label)}</button>`).join('')
    + (s.pendingPlan ? `<span class="muted small" style="align-self:center">Checks show the proposed plan</span>` : '');
}
$('#checks').addEventListener('click', (e) => { const b = e.target.closest('[data-check]'); if (b) setState({ highlight: getState().highlight === b.dataset.check ? null : b.dataset.check }); });

// inspector
function renderInspector(s) {
  const el = $('#inspector'); const p = s.project;
  if (s.inspTab === 'room') {
    el.innerHTML = `<div class="insp-grid">
      <label class="field">Width<input data-room="w" value="${ftin(p.room.w)}"></label>
      <label class="field">Depth<input data-room="d" value="${ftin(p.room.d)}"></label>
      <label class="field">Ceiling<input data-room="h" value="${ftin(p.room.h)}"></label>
      <label class="field">Wall color<input data-room="wallColor" type="color" value="${p.room.wallColor}"></label></div>
      <div class="kv"><span>Floor area</span><span>${Math.round(p.room.w * p.room.d / 144)} sq ft</span></div>
      <div class="kv"><span>Measurements</span><span>${p.measures.length} ${p.measures.length ? '<button class="btn ghost small" id="clear-measures">Clear</button>' : ''}</span></div>
      <p class="muted small">Accepts 15′ 6″, 15'6", 186in, or 4.7m.</p>`;
    return;
  }
  const it = p.items.find((i) => i.id === s.selectedId);
  if (!it) { el.innerHTML = `<p class="muted">Select an item on the plan to see its position, size, and product.</p>`; return; }
  const prod = productById(it.productId); const b = bbox(it);
  const alts = PRODUCTS.filter((x) => x.cat === it.cat && !x.existing);
  el.innerHTML = `<div class="insp-title">${esc(it.name)}</div>
    <div class="muted small" style="margin-bottom:8px">${prod.existing ? 'Existing piece · not in shopping list' : money(prod.price) + ' · demo catalog'}</div>
    <div class="insp-grid">
      <label class="field">X from left wall<input data-f="x" value="${ftin(b.x1)}"></label>
      <label class="field">Y from top wall<input data-f="y" value="${ftin(b.y1)}"></label>
      <label class="field">Rotation<input data-f="rot" type="number" step="15" value="${it.rot}"></label>
      <label class="field">Color<input data-f="color" type="color" value="${it.color}"></label>
    </div>
    <div class="kv"><span>Size (W × D × H)</span><span>${ftin(it.w)} × ${ftin(it.d)} × ${ftin(it.h)}</span></div>
    ${alts.length > 1 ? `<label class="field">Product<select data-f="productId">${alts.map((a) => `<option value="${a.id}" ${a.id === it.productId ? 'selected' : ''}>${esc(a.name)} — ${money(a.price)}</option>`).join('')}</select></label>` : ''}
    <div class="row"><button class="btn small" id="rot90">Rotate 90°</button><button class="btn small danger" id="del-item">Delete</button></div>`;
}
$('#inspector').addEventListener('change', (e) => {
  const t = e.target; const s = getState();
  if (t.dataset.room) {
    const k = t.dataset.room;
    const v = k === 'wallColor' ? t.value : parseLength(t.value);
    if (k !== 'wallColor' && !(v >= 48 && v <= 600)) { toast('Try a length like 15′ 6″ or 186in'); return render(); }
    updateProject((p) => { p.room[k] = k === 'wallColor' ? v : Math.round(v); p.items.forEach((i) => clampToRoom(i, p.room)); }, { history: true });
    return;
  }
  const f = t.dataset.f; if (!f) return;
  updateProject((p) => {
    const it = p.items.find((i) => i.id === s.selectedId); if (!it) return;
    if (f === 'x' || f === 'y') {
      const v = parseLength(t.value); if (isNaN(v)) return;
      const b = bbox(it); if (f === 'x') it.x += Math.round(v - b.x1); else it.y += Math.round(v - b.y1);
    } else if (f === 'rot') it.rot = ((Math.round(+t.value / 15) * 15) % 360 + 360) % 360;
    else if (f === 'color') it.color = t.value;
    else if (f === 'productId') { const np = productById(t.value); Object.assign(it, { productId: np.id, name: np.name, w: np.w, d: np.d, h: np.h, color: np.color }); }
    clampToRoom(it, p.room);
  }, { history: true });
});
$('#inspector').addEventListener('click', (e) => {
  if (e.target.id === 'rot90') rotateSelected(90);
  if (e.target.id === 'del-item') deleteSelected();
  if (e.target.id === 'clear-measures') updateProject((p) => (p.measures = []), { history: true });
});
$$('[data-insp]').forEach((b) => (b.onclick = () => setState({ inspTab: b.dataset.insp })));
function rotateSelected(deg) { const id = getState().selectedId; if (!id) return; updateProject((p) => { const it = p.items.find((i) => i.id === id); it.rot = (it.rot + deg) % 360; clampToRoom(it, p.room); }, { history: true }); }
function deleteSelected() {
  const s = getState(); const it = s.project.items.find((i) => i.id === s.selectedId); if (!it) return;
  updateProject((p) => (p.items = p.items.filter((i) => i.id !== it.id)), { history: true });
  setState({ selectedId: null });
  toast(`Removed ${it.name}${productById(it.productId)?.existing ? '' : ` (−${money(productById(it.productId).price)})`}. Undo with Ctrl+Z.`);
}

// budget + shopping list (all derived from items)
function renderBudget(s) {
  const p = s.project; const total = planTotal(p.items); const pct = Math.min(100, total / Math.max(1, p.budget) * 100);
  const over = total > p.budget;
  const pending = s.pendingPlan ? s.pendingPlan.totalAfter : null;
  $('#budget-card').innerHTML = `<div class="card-h" style="margin-bottom:4px"><h3>Budget</h3><span class="src src-computed" title="Sum of catalog prices for every new item in the room">Computed</span></div>
    <div class="big" id="layout-cost">${money(total)}</div>
    <div class="muted small">Plan total of ${money(p.budget)} budget${pending != null ? ` · proposed ${money(pending)}` : ''}</div>
    <div class="bar ${over ? 'over' : ''}"><div style="width:${pct}%"></div></div>
    <div class="small" style="color:${over ? 'var(--bad)' : 'var(--green)'};font-weight:600">${over ? `${money(total - p.budget)} over budget` : `${money(p.budget - total)} left`}</div>`;
  const lines = lineItems(p.items); const existing = p.items.filter((i) => productById(i.productId)?.existing);
  $('#shopping').innerHTML = `<div class="card-h"><h3>Shopping list</h3><span class="muted small">${lines.length} item${lines.length === 1 ? '' : 's'}</span></div>
    <ul class="list">${lines.map(({ item, product }) => `<li><span class="swatch" style="background:${item.color};width:18px;height:18px"></span><span class="grow">${esc(product.name)}</span><b>${money(product.price)}</b><button class="x-btn" data-remove="${esc(item.id)}" aria-label="Remove ${esc(product.name)}">×</button></li>`).join('') || '<li class="muted">Nothing to buy yet.</li>'}
    <li><span class="grow"><b>Total</b></span><b>${money(planTotal(p.items))}</b></li></ul>
    ${existing.length ? `<p class="muted small">Keeping: ${existing.map((i) => esc(i.name.replace(/ \(existing\)/, ''))).join(', ')}</p>` : ''}`;
}
$('#shopping').addEventListener('click', (e) => { const id = e.target.dataset.remove; if (id) { setState({ selectedId: id }); deleteSelected(); } });

// catalog
function renderCatalog(s) {
  const pal = s.project.palette || [];
  const list = PRODUCTS.filter((p) => !p.existing).map((p) => ({ p, m: matchesBoard(p, pal) })).sort((a, b) => b.m - a.m);
  $('#cat-note').textContent = pal.length ? 'Ranked by your board' : '';
  $('#catalog').innerHTML = list.map(({ p, m }) => `<div class="cat-row"><span class="swatch" style="background:${p.color}"></span>
    <div><div class="nm">${esc(p.name)}${m ? '<span class="match">Matches your board</span>' : ''}</div><div class="meta">${money(p.price)} · ${ftin(p.w)} × ${ftin(p.d)}</div></div>
    <button class="btn small" data-add="${p.id}">Add</button></div>`).join('');
}
$('#catalog').addEventListener('click', (e) => { const id = e.target.dataset.add; if (id) addProduct(id); });
function addProduct(productId) {
  const s = getState(); const it = makeItem(productId);
  Object.assign(it, findFreeSpot(s.project, it));
  updateProject((p) => p.items.push(it), { history: true });
  setState({ selectedId: it.id, view: s.view });
  toast(`Added ${it.name} (+${money(productById(productId).price)})`);
}

// prompt + planner
$('#prompt').addEventListener('input', (e) => updateProject((p) => (p.prompt = e.target.value)));
$('#budget').addEventListener('change', (e) => updateProject((p) => (p.budget = Math.max(0, +e.target.value || 0))));
$('#generate').onclick = () => {
  const s = getState(); const btn = $('#generate');
  btn.disabled = true; btn.textContent = 'Planning…';
  setTimeout(() => {
    const plan = runPlanner(s.project, $('#prompt').value);
    setState({ pendingPlan: plan, highlight: null, selectedId: null });
    btn.disabled = false; btn.textContent = 'Generate plan';
  }, 450);
};
function renderPlanCard(s) {
  const el = $('#plan-card'); const plan = s.pendingPlan;
  el.hidden = !plan; if (!plan) return;
  const d = plan.totalAfter - plan.totalBefore;
  const before = new Map(s.project.items.map((i) => [i.id, i]));
  const changes = [
    ...plan.add.map((a) => `<li><span class="tag add">ADD</span>${esc(productById(a.productId).name)} · ${money(productById(a.productId).price)}</li>`),
    ...plan.move.map((m) => `<li><span class="tag move">MOVE</span>${esc(before.get(m.itemId).name)}</li>`),
    ...plan.swaps.filter((w) => before.has(w.itemId)).map((w) => `<li><span class="tag swap">SWAP</span>${esc(productById(w.from).name)} → ${esc(productById(w.productId).name)}</li>`),
    ...plan.remove.map((id) => `<li><span class="tag remove">REMOVE</span>${esc(before.get(id).name)}</li>`),
  ];
  el.innerHTML = `<div class="card-h"><h3>Proposed plan</h3><span class="pill">${plan.planner}</span></div>
    <div class="row" style="justify-content:space-between"><div><div class="muted small">Plan total</div><div class="delta">${money(plan.totalAfter)}</div></div>
    <div style="text-align:right"><div class="muted small">vs. now</div><div style="font-weight:700;color:${d > 0 ? 'var(--warn)' : 'var(--green)'}">${d >= 0 ? '+' : '−'}${money(Math.abs(d))}</div></div></div>
    <div class="small" style="font-weight:600;color:${plan.totalAfter <= plan.budget ? 'var(--green)' : 'var(--bad)'}">${plan.totalAfter <= plan.budget ? '✓ Within' : '⚠ Over'} the ${money(plan.budget)} budget</div>
    <ul class="diff-list">${changes.join('') || '<li class="muted">No layout changes</li>'}</ul>
    <ul class="small">${plan.rationale.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    <div class="row"><button class="btn primary" id="apply-plan" style="flex:1">Apply</button><button class="btn" id="discard-plan">Discard</button></div>`;
}
$('#plan-card').addEventListener('click', (e) => {
  const s = getState();
  if (e.target.id === 'apply-plan') {
    const plan = s.pendingPlan;
    setState({}, { history: true });
    updateProject((p) => { p.items = plan.resultItems; p.budget = plan.budget; });
    setState({ pendingPlan: null });
    toast('Plan applied. Ctrl+Z undoes it in one step.');
  }
  if (e.target.id === 'discard-plan') setState({ pendingPlan: null });
});

// voice + text commands
function runCommand(text) {
  const t = text.toLowerCase().trim(); if (!t) return;
  const s = getState();
  let m;
  if ((m = t.match(/budget\s*(?:to|of|is)?\s*\$?\s*([\d,]+)\s*(k)?/))) {
    const b = parseBudget('$' + m[1] + (m[2] || '')); updateProject((p) => (p.budget = b), { history: true }); return toast(`Budget set to ${money(b)}`);
  }
  if ((m = t.match(/move (?:the |my )?(.+?) (?:to|by|near|under) (?:the )?window/))) {
    const cat = catOf(m[1]); const it = s.project.items.find((i) => i.cat === cat);
    const win = s.project.openings.find((o) => o.type === 'window');
    if (!it || !win) return toast(`Couldn't find a ${m[1]} to move`);
    updateProject((p) => { const i = p.items.find((x) => x.id === it.id); i.rot = 0; i.x = Math.round(win.at + win.w / 2 - i.w / 2); i.y = win.wall === 'top' ? 12 : p.room.d - i.d - 12; clampToRoom(i, p.room); }, { history: true });
    setState({ selectedId: it.id }); return toast(`Moved the ${it.name.toLowerCase()} to the window`);
  }
  if ((m = t.match(/(?:add|put|place) (?:a |an |another |some )?(.+)/))) {
    const words = m[1];
    const prod = PRODUCTS.filter((p) => !p.existing && (p.name.toLowerCase().includes(words) || p.cat === catOf(words))).sort((a, b) => (matchesBoard(b, s.project.palette) - matchesBoard(a, s.project.palette)) || a.price - b.price)[0];
    if (!prod) return toast(`No "${words}" in the catalog`);
    return addProduct(prod.id);
  }
  if ((m = t.match(/(?:remove|delete|get rid of) (?:the |my )?(.+)/))) {
    const cat = catOf(m[1]); const it = s.project.items.find((i) => i.cat === cat);
    if (!it) return toast(`No ${m[1]} in the room`);
    setState({ selectedId: it.id }); return deleteSelected();
  }
  updateProject((p) => (p.prompt = (p.prompt ? p.prompt.replace(/\s*$/, '') + ' ' : '') + text));
  toast('Added to the design brief. Press Generate plan.');
}
function catOf(words) {
  for (const [c, ws] of Object.entries(CAT_WORDS)) if (ws.some((w) => words.includes(w))) return c;
  return null;
}
$('#cmd').addEventListener('keydown', (e) => { if (e.key === 'Enter') { runCommand(e.target.value); e.target.value = ''; } });
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$('#mic').onclick = () => {
  if (!SR) { toast('Voice needs Chrome, Edge, or Safari. Type the command instead.'); $('#cmd').focus(); return; }
  const rec = new SR(); rec.lang = 'en-US'; rec.interimResults = true;
  const btn = $('#mic'); btn.classList.add('listening');
  rec.onresult = (e) => { const r = e.results[e.results.length - 1]; $('#cmd').value = r[0].transcript; if (r.isFinal) { runCommand(r[0].transcript); $('#cmd').value = ''; } };
  rec.onend = () => btn.classList.remove('listening');
  rec.onerror = (e) => { btn.classList.remove('listening'); toast(e.error === 'not-allowed' ? 'Microphone permission was denied' : 'Voice error: ' + e.error); };
  rec.start();
};

// toolbar
$$('[data-view]').forEach((b) => (b.onclick = () => setState({ view: b.dataset.view })));
$$('[data-tool]').forEach((b) => (b.onclick = () => { measureStart = measureHover = null; setState({ tool: b.dataset.tool, view: '2d' }); }));
$('#zoom-in').onclick = () => setState({ zoom: Math.min(2.5, +(getState().zoom + 0.25).toFixed(2)) });
$('#zoom-out').onclick = () => setState({ zoom: Math.max(0.5, +(getState().zoom - 0.25).toFixed(2)) });
$('#undo').onclick = () => undo() || toast('Nothing to undo');
$('#redo').onclick = () => redo() || toast('Nothing to redo');
$('#save-btn').onclick = () => saveProject();
$('#share-btn').onclick = async () => {
  const url = `${location.origin}${location.pathname}#share=${encodeShare(getState().project)}`;
  try { await navigator.clipboard.writeText(url); toast('Share link copied. It opens this exact room, read-only.'); }
  catch { openModal(`<h2>Share link</h2><p class="muted">Copy this link:</p><textarea rows="4" readonly>${esc(url)}</textarea>`); }
};
$('#record-btn').onclick = async () => {
  if (!view3d) return toast('Open the 3D view first');
  const btn = $('#record-btn'); btn.disabled = true; btn.textContent = 'Recording 10 s…';
  try {
    const blob = await view3d.recordWalkthrough(getState().project, 10);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${getState().project.name.replace(/\W+/g, '-').toLowerCase()}-walkthrough.webm`; a.click();
    toast('Walkthrough saved as .webm');
  } catch (e) { toast(e.message); }
  btn.disabled = false; btn.textContent = 'Record walkthrough';
};
$('#ar-btn').onclick = () => openAR(getState().project.items.find((i) => i.id === getState().selectedId)?.productId || 'p-lamp-arc');

async function openAR(productId) {
  const p = productById(productId);
  if (p.existing) return toast('Pick a catalog item to preview in AR');
  const phoneUrl = `${location.origin}${location.pathname}#ar=${productId}`;
  openModal(`<h2>AR preview · ${esc(p.name)}</h2>
    <p class="muted small">${ftin(p.w)} W × ${ftin(p.d)} D × ${ftin(p.h)} H at true scale. On an ARCore Android phone or an iPhone, tap the AR button in the viewer to place it in your room.</p>
    <div class="ar-grid"><div id="mv-host"><div class="ba-empty" style="position:static;height:300px">Loading 3D model…</div></div>
    <div><div class="qr" id="qr"></div><p class="muted small">Scan to open on your phone. Works once the site is deployed (a phone can't reach localhost).</p></div></div>`);
  try {
    if (!view3d) view3d = await import('./view3d.js');
    await loadScript('https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js', true);
    const blob = await view3d.productGLB(productId);
    const host = $('#mv-host'); if (!host) return;
    host.innerHTML = `<model-viewer src="${URL.createObjectURL(blob)}" ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed" camera-controls auto-rotate shadow-intensity="1" alt="3D model of ${esc(p.name)}"></model-viewer>`;
  } catch (e) { console.error(e); $('#mv-host') && ($('#mv-host').innerHTML = '<p class="muted">The 3D viewer needs an internet connection to load.</p>'); }
  try {
    await loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js');
    const qr = window.qrcode(0, 'M'); qr.addData(phoneUrl); qr.make();
    $('#qr') && ($('#qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }));
  } catch { $('#qr') && ($('#qr').textContent = phoneUrl); }
}

// keyboard
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#modal').hidden) return closeModal();
  const s = getState();
  if (s.mode !== 'home' || s.tab !== 'studio') return;
  if (e.target.matches('input, textarea, select')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (e.key === 'Escape') { measureStart = measureHover = null; if (s.project.measures.length) updateProject((p) => (p.measures = []), { history: true }); else setState({ selectedId: null, highlight: null }); return; }
  if (!s.selectedId || s.readOnly) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return deleteSelected(); }
  if (e.key.toLowerCase() === 'r') return rotateSelected(e.shiftKey ? 15 : 90);
  const step = e.shiftKey ? 6 : 1; const dv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (dv) { e.preventDefault(); updateProject((p) => { const it = p.items.find((i) => i.id === s.selectedId); it.x += dv[0]; it.y += dv[1]; clampToRoom(it, p.room); }, { history: true }); }
});
window.addEventListener('resize', () => { const s = getState(); if (s.mode === 'home' && s.tab === 'studio') { drawPlan(s); view3d?.resize($('#three-host')); } });

// ================================================================
// PROJECTS
// ================================================================
function thumbFor() {
  const clone = svg.cloneNode(true);
  clone.setAttribute('width', '320'); clone.setAttribute('height', String(Math.round(320 * getState().project.room.d / getState().project.room.w)));
  clone.style.cssText = '';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone));
}
function saveProject(silent) {
  const s = getState(); if (s.readOnly) return;
  if (s.view === '3d') drawPlan(s);
  const entry = { id: s.project.id, name: s.project.name, savedAt: Date.now(), thumb: thumbFor(), project: structuredClone(s.project) };
  setState({ projects: [entry, ...s.projects.filter((p) => p.id !== entry.id)] });
  if (!silent) toast(`Saved “${s.project.name}” with ${s.project.items.length} items`);
}
function renderProjects(s) {
  const cur = s.project;
  const list = s.projects.length ? s.projects : [];
  $('#projects').innerHTML = (list.some((p) => p.id === cur.id) ? '' : `<div class="card proj"><div class="thumb"><span class="muted small">Unsaved</span></div><div class="body"><b>${esc(cur.name)}</b> <span class="pill">Open now</span><div class="muted small">${cur.items.length} items · not saved yet</div><div class="row"><button class="btn small primary" data-save-current>Save</button></div></div></div>`)
    + list.map((p) => `<div class="card proj"><div class="thumb"><img src="${p.thumb}" alt=""></div><div class="body">
      <b>${esc(p.name)}</b> ${p.id === cur.id ? '<span class="pill">Open now</span>' : ''}
      <div class="muted small">${p.project.items.length} items · ${money(planTotal(p.project.items))} · ${ftin(p.project.room.w)} × ${ftin(p.project.room.d)} · saved ${new Date(p.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</div>
      <div class="row"><button class="btn small primary" data-open="${esc(p.id)}">Open</button><button class="btn small" data-dup="${esc(p.id)}">Duplicate</button><button class="btn small ghost danger" data-del="${esc(p.id)}">Delete</button></div></div></div>`).join('');
}
$('#projects').addEventListener('click', (e) => {
  const s = getState(); const t = e.target;
  if (t.dataset.saveCurrent !== undefined) return saveProject();
  const find = (id) => s.projects.find((p) => p.id === id);
  if (t.dataset.open) { setState({ project: structuredClone(find(t.dataset.open).project), selectedId: null, pendingPlan: null, readOnly: false }); go('home', 'studio'); hydrateBoard(); }
  if (t.dataset.dup) { const src = find(t.dataset.dup); const copy = { ...structuredClone(src.project), id: uid('proj'), name: src.name + ' (copy)' }; setState({ projects: [{ ...src, id: copy.id, name: copy.name, project: copy, savedAt: Date.now() }, ...s.projects] }); }
  if (t.dataset.del && confirm(`Delete “${find(t.dataset.del).name}”? This can't be undone.`)) setState({ projects: s.projects.filter((p) => p.id !== t.dataset.del) });
});
$('#new-project').addEventListener('submit', (e) => {
  e.preventDefault(); const f = new FormData(e.target);
  const w = parseLength(f.get('w')), d = parseLength(f.get('d'));
  if (!(w >= 48 && w <= 600 && d >= 48 && d <= 600)) return toast('Use lengths like 12′ 0″ or 144in (4–50 ft)');
  const s = getState(); if (!s.readOnly) saveProject(true);
  const p = { id: uid('proj'), name: String(f.get('name')).slice(0, 60), room: { w: Math.round(w), d: Math.round(d), h: 96, wallColor: '#efe9dd' }, openings: [{ id: uid('o'), type: 'door', wall: 'bottom', at: Math.round(w) - 44, w: 32, hinge: 'right' }, { id: uid('o'), type: 'window', wall: 'top', at: Math.round(w / 2 - 24), w: 48 }], items: [], measures: [], budget: 1500, prompt: '', board: [], palette: [] };
  setState({ project: p, selectedId: null, pendingPlan: null, readOnly: false });
  go('home', 'studio'); toast(`Created ${p.name}, ${ftin(p.room.w)} × ${ftin(p.room.d)}`);
});

// ================================================================
// INSPIRATION BOARD
// ================================================================
const imgCache = new Map();
async function hydrateBoard() {
  const s = getState();
  await Promise.all(s.project.board.filter((b) => b.img && !imgCache.has(b.img)).map(async (b) => imgCache.set(b.img, await getImage(b.img))));
  render();
}
function renderBoard(s) {
  const b = s.project.board;
  $('#board').innerHTML = b.length ? b.map((c) => {
    const src = c.img ? imgCache.get(c.img) : null;
    const media = src ? `<img src="${src}" alt="${esc(c.label)}" draggable="false">` : c.kind === 'link'
      ? `<div class="link-card"><div class="dom">${esc(c.domain)}</div><a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.url.slice(0, 70))}</a><label class="btn small">Add an image<input type="file" accept="image/*" hidden data-attach="${esc(c.id)}"></label></div>`
      : `<div class="link-card"><span class="muted">Loading…</span></div>`;
    return `<div class="pin ${c.hero ? 'hero' : ''}" draggable="true" data-pin="${esc(c.id)}">${media}
      <div class="pin-tools"><button data-hero="${esc(c.id)}">${c.hero ? 'Unpin' : 'Hero'}</button><button data-rm="${esc(c.id)}" aria-label="Delete">✕</button></div>
      <div class="pin-meta"><span>${esc(c.label)}</span><span class="src ${c.source === 'demo' ? 'src-synthetic' : 'src-user'}">${c.source === 'demo' ? 'Demo reference' : c.source === 'link' ? 'Link' : 'Your upload'}</span></div></div>`;
  }).join('') : `<div class="board-empty"><div><h3>Drop photos here</h3><p>Upload, drag in, or paste (⌘/Ctrl+V) images. Or load the demo references.</p></div></div>`;
  const pal = s.project.palette || [];
  $('#palette').innerHTML = (pal.length ? pal : ['#e9e5dc', '#dcd6ca', '#cfc8bb', '#c2baac']).map((h) => `<div class="sw" style="background:${h};color:${lum(h) > 0.55 ? '#2a3329' : '#fff'}">${pal.length ? h : ''}</div>`).join('');
  $('#palette-note').textContent = pal.length ? `From ${s.project.board.filter((c) => c.img).length} image(s) on your board.` : 'Add images to extract a palette.';
  $('#apply-palette').disabled = !pal.length;
}
async function addImages(files, source = 'upload') {
  const imgs = [...files].filter((f) => f.type?.startsWith('image/'));
  if (!imgs.length) return;
  for (const f of imgs) {
    const url = URL.createObjectURL(f);
    try {
      const data = await downscale(url); const id = uid('img');
      await putImage(id, data); imgCache.set(id, data);
      updateProject((p) => p.board.push({ id: uid('pin'), kind: 'image', img: id, source, label: (f.name || 'Pasted image').replace(/\.[a-z]+$/i, '').slice(0, 28) }));
    } catch (e) { console.error(e); toast(`Couldn't read ${f.name}`); }
    URL.revokeObjectURL(url);
  }
  toast(`Added ${imgs.length} image${imgs.length > 1 ? 's' : ''} to the board`);
  recomputePalette();
}
async function recomputePalette() {
  const s = getState();
  const els = await Promise.all(s.project.board.filter((c) => c.img && imgCache.get(c.img)).map((c) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = imgCache.get(c.img); })));
  const palette = await extractPalette(els.filter(Boolean));
  updateProject((p) => (p.palette = palette));
}
$('#file-in').onchange = (e) => { addImages(e.target.files); e.target.value = ''; };
$('#cam-in').onchange = (e) => { addImages(e.target.files); e.target.value = ''; };
const boardEl = $('#board');
boardEl.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); boardEl.classList.add('drag-over'); } });
boardEl.addEventListener('dragleave', () => boardEl.classList.remove('drag-over'));
boardEl.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); boardEl.classList.remove('drag-over'); addImages(e.dataTransfer.files); } });
document.addEventListener('paste', (e) => {
  const s = getState(); if (s.mode !== 'home' || s.tab !== 'board' || e.target.matches('input, textarea')) return;
  const files = [...e.clipboardData.items].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile());
  if (files.length) addImages(files);
});
// reorder
let dragPin = null;
boardEl.addEventListener('dragstart', (e) => { const p = e.target.closest('.pin'); if (!p) return; dragPin = p.dataset.pin; p.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragPin); });
boardEl.addEventListener('dragend', (e) => { e.target.closest?.('.pin')?.classList.remove('dragging'); dragPin = null; });
boardEl.addEventListener('dragover', (e) => { if (dragPin) e.preventDefault(); });
boardEl.addEventListener('drop', (e) => {
  if (!dragPin) return; e.preventDefault();
  const target = e.target.closest('.pin')?.dataset.pin; if (!target || target === dragPin) return;
  const from = dragPin;
  updateProject((p) => { const i = p.board.findIndex((c) => c.id === from); const [c] = p.board.splice(i, 1); p.board.splice(p.board.findIndex((x) => x.id === target), 0, c); });
});
boardEl.addEventListener('click', (e) => {
  const t = e.target;
  if (t.dataset.rm) { updateProject((p) => (p.board = p.board.filter((c) => c.id !== t.dataset.rm))); recomputePalette(); }
  if (t.dataset.hero) updateProject((p) => p.board.forEach((c) => (c.hero = c.id === t.dataset.hero ? !c.hero : false)));
});
boardEl.addEventListener('change', async (e) => {
  const id = e.target.dataset.attach; const f = e.target.files?.[0]; if (!id || !f) return;
  const url = URL.createObjectURL(f); const data = await downscale(url); const imgId = uid('img');
  await putImage(imgId, data); imgCache.set(imgId, data);
  updateProject((p) => { const c = p.board.find((x) => x.id === id); c.img = imgId; });
  recomputePalette();
});
$('#url-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const raw = $('#url-in').value.trim(); if (!raw) return;
  let u; try { u = new URL(raw); } catch { return toast('That doesn’t look like a link'); }
  if (!/^https?:$/.test(u.protocol)) return toast('Only http(s) links');
  const domain = u.hostname.replace(/^www\./, '');
  $('#url-in').value = '';
  if (/pinterest\.|pin\.it|instagram\.com/.test(domain)) {
    updateProject((p) => p.board.push({ id: uid('pin'), kind: 'link', source: 'link', url: u.href, domain, label: `Link · ${domain}` }));
    return toast('Saved as a link card. Add your own screenshot to use its colors. Habitat does not scrape posts.');
  }
  try {
    const data = await downscale(u.href); const id = uid('img');
    await putImage(id, data); imgCache.set(id, data);
    updateProject((p) => p.board.push({ id: uid('pin'), kind: 'image', img: id, source: 'link', label: `Link · ${domain}` }));
    recomputePalette();
  } catch {
    updateProject((p) => p.board.push({ id: uid('pin'), kind: 'link', source: 'link', url: u.href, domain, label: `Link · ${domain}` }));
    toast('That host blocks reuse of the image, so it was saved as a link card.');
  }
});
$$('[data-social]').forEach((b) => (b.onclick = () => openModal(`<h2>Connect ${b.dataset.social}</h2>
  <p>Importing boards straight from your ${b.dataset.social} account needs ${b.dataset.social}'s developer app approval, which this demo doesn't have yet. The feature is built behind a flag (<code>SOCIAL_OAUTH=false</code>).</p>
  <p>For now, paste a post or pin link into the board. Habitat saves it as an attributed link card, and you can add your own screenshot to use its colors. We never scrape posts.</p>
  <button class="btn primary" onclick="document.getElementById('modal-x').click();document.getElementById('url-in').focus()">Paste a link instead</button>`)));
$('#apply-palette').onclick = () => {
  const s = getState(); const colors = paletteToItems(s.project.palette, s.project.items);
  updateProject((p) => p.items.forEach((i) => { if (colors[i.id]) i.color = colors[i.id]; }), { history: true });
  toast(`Recolored ${Object.keys(colors).length} items from your palette`);
};
$('#demo-refs').onclick = async () => {
  const scenes = [
    { wall: '#5f7a5b', floor: '#b88a5a', sofa: '#e9e2d2', accent: '#3d5a3f', label: 'Sage wall, oak floor' },
    { wall: '#e8e1d2', floor: '#a9784b', sofa: '#6f855f', accent: '#c4a05a', label: 'Moss sofa, warm oak' },
    { wall: '#7d8f69', floor: '#c49a6c', sofa: '#d8cdb6', accent: '#4a3726', label: 'Olive and walnut' },
  ];
  for (const sc of scenes) {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d');
    g.fillStyle = sc.wall; g.fillRect(0, 0, 800, 420);
    g.fillStyle = '#f4efe4'; g.fillRect(470, 70, 220, 220); g.fillStyle = '#dfe9ee'; g.fillRect(482, 82, 196, 196);
    g.fillStyle = sc.floor; g.fillRect(0, 420, 800, 180);
    for (let x = 0; x < 800; x += 46) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(x, 420, 2, 180); }
    g.fillStyle = sc.sofa; roundRect(g, 70, 300, 330, 150, 26); roundRect(g, 60, 250, 350, 90, 24);
    g.fillStyle = sc.accent; roundRect(g, 120, 290, 70, 60, 14); roundRect(g, 280, 290, 70, 60, 14);
    g.fillStyle = sc.floor; g.filter = 'brightness(.8)'; roundRect(g, 460, 440, 200, 30, 10); g.filter = 'none';
    g.fillStyle = '#4f7a46'; g.beginPath(); g.ellipse(720, 300, 50, 110, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c9b79c'; g.fillRect(690, 390, 60, 60);
    const id = uid('img'); const data = c.toDataURL('image/jpeg', 0.85);
    await putImage(id, data); imgCache.set(id, data);
    updateProject((p) => p.board.push({ id: uid('pin'), kind: 'image', img: id, source: 'demo', label: sc.label }));
  }
  recomputePalette(); toast('Loaded 3 demo references (synthetic images)');
};
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }

// ================================================================
// BOOT
// ================================================================
$('#dup-shared').onclick = () => {
  const s = getState(); const p = { ...s.project, id: uid('proj'), name: s.project.name + ' (shared copy)' };
  setState({ project: p, readOnly: false }); saveProject(true); toast('Duplicated to your projects');
};
export const homeApi = { go, toast, openModal, closeModal, loadScript, saveProject, getView3d: async () => (view3d ||= await import('./view3d.js')) };

function boot() {
  initRealty(homeApi);
  const h = location.hash;
  if (h.startsWith('#share=')) {
    try { setState({ project: decodeShare(h.slice(7)), readOnly: true, mode: 'home', tab: 'studio', selectedId: null }); }
    catch (e) { console.error(e); toast('That share link is damaged'); }
  } else if (h.startsWith('#ar=')) {
    setState({ mode: 'home', tab: 'studio' }); setTimeout(() => openAR(h.slice(4)), 50);
  } else if (h.startsWith('#/')) {
    const [, mode, tab] = h.split('/');
    if (TABS[mode]?.some(([id]) => id === tab)) setState(mode === 'home' ? { mode, tab } : { mode, rtab: tab });
  }
  if (new URLSearchParams(location.search).has('reset')) resetAll();
  hydrateBoard();
}
boot();
window.habitat = { getState, resetAll };
