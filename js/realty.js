import { SUBJECT, MARKET, FIXTURE_DATE, CHECKLIST, uid } from './data.js';
import { getState, setState, updateRealty, esc, money, kmoney, milesBetween, fitScore, median, quantile, allComps, planTotal, putImage, getImage, downscale, encodeShare } from './core.js';

const $ = (s, el = document) => el.querySelector(s);
let api;
const SRC = {
  synthetic: (what = 'Synthetic demo fixture') => `<span class="src src-synthetic" title="${esc(what)} · RentCast response shape · ${FIXTURE_DATE}">Synthetic</span>`,
  zhvi: () => `<span class="src src-synthetic" title="Synthetic series in Zillow ZHVI ZIP-level format. Live mode would use Zillow Research data with attribution.">Synthetic · ZHVI format</span>`,
  user: () => `<span class="src src-user" title="Entered by you">User-supplied</span>`,
  computed: (how) => `<span class="src src-computed" title="${esc(how)}">Computed</span>`,
};

// ---------------- comps helpers ----------------
function compsWithMeta(r) {
  return allComps(r).map((c) => { const dist = milesBetween(SUBJECT, c); return { ...c, dist, ppsf: c.price / c.sqft, fit: fitScore(SUBJECT, c, dist) }; });
}
function visibleComps(r) {
  const min = +$('#sq-min')?.value || 0, max = +$('#sq-max')?.value || Infinity;
  return compsWithMeta(r).filter((c) => (r.filter === 'all' || c.status === r.filter) && c.dist <= r.radius && c.sqft >= min && c.sqft <= max).sort((a, b) => b.fit - a.fit);
}
export function compStats(r) {
  const v = visibleComps(r); const pp = v.map((c) => c.ppsf);
  if (!v.length) return { n: 0 };
  return { n: v.length, median: median(v.map((c) => c.price)), ppsfLo: Math.min(...pp), ppsfHi: Math.max(...pp), impliedLo: SUBJECT.sqft * quantile(pp, 0.25), impliedHi: SUBJECT.sqft * quantile(pp, 0.75), hasUser: v.some((c) => c.source === 'user') };
}

// ---------------- readiness ----------------
export function readiness(r) {
  const W = { high: 3, med: 2, low: 1 };
  const check = r.checklist.filter(Boolean).length / CHECKLIST.length;
  const renoTot = r.renos.reduce((s, x) => s + W[x.impact], 0) || 1;
  const reno = r.renos.filter((x) => x.on).reduce((s, x) => s + W[x.impact], 0) / renoTot;
  const rooms = Object.values(r.staging);
  const photo = rooms.filter((x) => x.photo).length / rooms.length;
  const staged = rooms.filter((x) => x.staged).length / rooms.length;
  const score = Math.round(40 * check + 20 * reno + 20 * photo + 20 * staged);
  return { score, check, reno, photo, staged };
}
const renoTotal = (r) => r.renos.filter((x) => x.on).reduce((s, x) => s + (+x.cost || 0), 0);
const stagingTotal = (r) => Object.entries(r.staging).filter(([, v]) => v.staged).reduce((s, [k]) => s + planTotal(r.stagingRooms[k].items), 0);

// ---------------- render ----------------
export function renderRealty(s) {
  if (s.rtab === 'comps') renderComps(s.realty);
  if (s.rtab === 'staging') renderStaging(s.realty);
  if (s.rtab === 'report') renderReport(s.realty);
}

function renderComps(r) {
  const st = compStats(r);
  const a = SUBJECT.avm; const span = a.high - a.low;
  $('#subject').innerHTML = `<div class="card-h"><div><h3 style="font-size:18px">${esc(SUBJECT.address)}</h3><div class="muted small">${esc(SUBJECT.cityLine)}</div></div>${SRC.synthetic('Synthetic subject property')}</div>
    <div class="facts"><div><b>${SUBJECT.beds}</b><span>beds</span></div><div><b>${SUBJECT.baths}</b><span>baths</span></div><div><b>${SUBJECT.sqft.toLocaleString()}</b><span>sq ft</span></div><div><b>${SUBJECT.year}</b><span>built</span></div></div>
    <div class="muted small">Value estimate ${SRC.synthetic('Synthetic AVM')}</div>
    <div class="big">${money(a.value)}</div>
    <div class="range"><div class="fill" style="left:0;right:0"></div><div class="mark" style="left:${(a.value - a.low) / span * 100}%"></div></div>
    <div class="row small muted" style="justify-content:space-between;margin:0"><span>${money(a.low)}</span><span>${money(a.high)}</span></div>
    ${st.n ? `<div class="kv" style="margin-top:8px"><span>Implied from visible comps ${SRC.computed('Subject sq ft × 25th–75th percentile $/sq ft of the comps currently shown')}</span><span><b>${kmoney(st.impliedLo)}–${kmoney(st.impliedHi)}</b></span></div>` : ''}
    <p class="muted small" style="margin-bottom:0">An automated estimate, not an appraisal.</p>`;
  renderMarket();
  document.querySelectorAll('#status-filter button').forEach((b) => b.classList.toggle('on', b.dataset.f === r.filter));
  $('#radius').value = String(r.radius);
  const v = visibleComps(r);
  $('#comps-table').innerHTML = `<thead><tr><th>Address</th><th>Status</th><th>Price</th><th>$/sq ft</th><th>Bd/Ba</th><th>Sq ft</th><th>Dist.</th><th>Date</th><th>Fit</th><th>Source</th></tr></thead>
    <tbody>${v.map((c) => `<tr data-comp="${esc(c.id)}" class="${r.hoverComp === c.id ? 'hl' : ''}"><td><b>${esc(c.address)}</b></td><td><span class="status ${c.status}">${c.status === 'sold' ? 'Sold' : 'Active'}</span></td>
      <td>${money(c.price)}</td><td>${money(c.ppsf)}</td><td>${c.beds}/${c.baths}</td><td>${c.sqft.toLocaleString()}</td><td>${c.dist.toFixed(2)} mi</td><td>${new Date(c.date + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td>
      <td><span class="fit" title="Similarity of size, beds, distance, and recency"><i><b style="width:${c.fit}%"></b></i>${c.fit}</span></td><td>${c.source === 'user' ? SRC.user() : SRC.synthetic()}${c.source === 'user' ? ` <button class="x-btn" data-del-comp="${esc(c.id)}" aria-label="Remove comp">×</button>` : ''}</td></tr>`).join('')
      || '<tr><td colspan="10" class="muted">No comps match these filters.</td></tr>'}</tbody>`;
  const how = 'Recomputed from the rows currently shown';
  $('#comp-stats').innerHTML = st.n ? `<div><span>Median price ${SRC.computed(how)}</span><b>${money(st.median)}</b></div><div><span>$/sq ft range</span><b>${money(st.ppsfLo)}–${money(st.ppsfHi)}</b></div><div><span>Implied range for subject</span><b>${kmoney(st.impliedLo)}–${kmoney(st.impliedHi)}</b></div><div><span>Comps shown</span><b>${st.n}${st.hasUser ? ' <span class="src src-user">incl. yours</span>' : ''}</b></div>` : '<div><span>No comps in view</span><b>—</b></div>';
  renderMap(r, v);
}

function renderMarket() {
  const d = MARKET; const W = 520, H = 150, P = { l: 44, r: 10, t: 12, b: 22 };
  const vals = d.map((x) => x.value); const lo = Math.min(...vals) * 0.99, hi = Math.max(...vals) * 1.01;
  const X = (i) => P.l + i / (d.length - 1) * (W - P.l - P.r), Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = d.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.value).toFixed(1)}`).join('');
  const last = d[d.length - 1], yoy = (last.value / d[d.length - 13].value - 1) * 100;
  const ticks = [lo, (lo + hi) / 2, hi];
  const fmtM = (m) => m.toLocaleString('en-US', { month: 'short', year: '2-digit' });
  $('#market').innerHTML = `<div class="card-h"><div><h3>Demo ZIP home values</h3><div class="muted small">Typical home value, last 24 months</div></div>${SRC.zhvi()}</div>
    <div class="row" style="gap:24px;margin:0 0 4px"><div><div class="big" style="font-size:22px">${money(last.value)}</div><div class="muted small">${fmtM(last.month)}</div></div><div><div class="big" style="font-size:22px;color:var(--green)">${yoy >= 0 ? '+' : ''}${yoy.toFixed(1)}%</div><div class="muted small">year over year</div></div></div>
    ${chartSVG(W, H, P, ticks, Y, path, X, d, fmtM)}`;
}
function chartSVG(W, H, P, ticks, Y, path, X, d, fmtM) {
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Line chart of typical home value over 24 months">
    ${ticks.map((t) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="#ebe6da"/><text x="${P.l - 6}" y="${Y(t) + 3.5}" text-anchor="end">${kmoney(t)}</text>`).join('')}
    ${[0, 8, 16, 23].map((i) => `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${fmtM(d[i].month)}</text>`).join('')}
    <path d="${path} L${X(d.length - 1)} ${H - P.b} L${X(0)} ${H - P.b}Z" fill="#8fa98a" opacity=".14"/>
    <path d="${path}" fill="none" stroke="#6f8f6a" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="${X(d.length - 1)}" cy="${Y(d[d.length - 1].value)}" r="3.5" fill="#2f4a3a"/></svg>`;
}

// Leaflet map, linked to rows
let map = null, markers = new Map(), radiusCircle = null;
async function renderMap(r, visible) {
  try {
    if (!window.L) {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
      await api.loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js');
    }
  } catch { $('#map').innerHTML = '<div class="ba-empty">Map needs an internet connection.</div>'; return; }
  const L = window.L;
  if (!map) {
    map = L.map('map', { scrollWheelZoom: false }).setView([SUBJECT.lat, SUBJECT.lng], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
    L.circleMarker([SUBJECT.lat, SUBJECT.lng], { radius: 10, color: '#fff', weight: 3, fillColor: '#2f4a3a', fillOpacity: 1 }).addTo(map).bindTooltip(`Subject · ${SUBJECT.address} (synthetic)`);
  }
  setTimeout(() => map.invalidateSize(), 0);
  markers.forEach((m) => m.remove()); markers.clear();
  radiusCircle?.remove();
  radiusCircle = L.circle([SUBJECT.lat, SUBJECT.lng], { radius: r.radius * 1609, color: '#8fa98a', weight: 1, fillOpacity: 0.04, dashArray: '4 4', interactive: false }).addTo(map);
  for (const c of visible) {
    const hl = r.hoverComp === c.id;
    const m = L.circleMarker([c.lat, c.lng], { radius: hl ? 10 : 7, color: '#fff', weight: 2, fillColor: c.source === 'user' ? '#36587a' : c.status === 'sold' ? '#8fa98a' : '#c4a05a', fillOpacity: 1 })
      .addTo(map).bindTooltip(`${esc(c.address)} · ${money(c.price)}`, { permanent: hl, direction: 'top' });
    m.on('click', () => { const row = document.querySelector(`tr[data-comp="${c.id}"]`); row?.scrollIntoView({ block: 'center', behavior: 'smooth' }); row?.classList.remove('flash'); void row?.offsetWidth; row?.classList.add('flash'); });
    m.on('mouseover', () => document.querySelector(`tr[data-comp="${c.id}"]`)?.classList.add('hl'));
    m.on('mouseout', () => document.querySelector(`tr[data-comp="${c.id}"]`)?.classList.remove('hl'));
    markers.set(c.id, m);
  }
}

// ---------------- staging ----------------
const snapCache = new Map();
async function snap(room, furnished) {
  const key = JSON.stringify([room.items, room.room, furnished]);
  if (snapCache.has(key)) return snapCache.get(key);
  const v3 = await api.getView3d();
  const url = v3.snapshot(room, { furnished }); snapCache.set(key, url); return url;
}
const photoCache = new Map();
async function photoFor(id) { if (!id) return null; if (!photoCache.has(id)) photoCache.set(id, await getImage(id)); return photoCache.get(id); }

async function renderStaging(r) {
  const k = r.stagingRoom; const room = r.stagingRooms[k]; const st = r.staging[k];
  document.querySelectorAll('#stage-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.room === k));
  renderRenos(r); renderChecklist(r); renderReadiness(r);
  const before = $('#ba-before'), after = $('#ba-after');
  $('#ba-before-tag').textContent = st.photo ? 'Before · your listing photo' : 'Before · empty-room render';
  $('#stage-note').innerHTML = `${st.photo ? SRC.user() : '<span class="src src-synthetic" title="No listing photo uploaded yet; showing an empty-room render of the plan">Demo fallback</span>'} Staging concept is a 3D render of the ${esc(room.name.toLowerCase())} plan: ${room.items.length} pieces, ${money(planTotal(room.items))} in new furniture. ${st.staged ? '' : '<button class="btn small primary" id="stage-it">Add to staging plan</button>'}`;
  try {
    const [b, a] = await Promise.all([st.photo ? photoFor(st.photo) : snap(room, false), snap(room, true)]);
    if (getState().realty.stagingRoom !== k) return;
    before.style.backgroundImage = `url("${b}")`; after.style.backgroundImage = `url("${a}")`;
  } catch (e) { console.error(e); before.innerHTML = '<div class="ba-empty">3D renders need an internet connection the first time.</div>'; }
}
function renderRenos(r) {
  $('#renos').innerHTML = `<div class="card-h"><h3>Renovation priorities</h3><b>${money(renoTotal(r))}</b></div>
    ${r.renos.map((x) => `<div class="reno ${x.on ? '' : 'off'}" data-reno="${esc(x.id)}">
      <input type="checkbox" data-k="on" ${x.on ? 'checked' : ''} aria-label="Include ${esc(x.name)}">
      <div><input type="text" class="nm" data-k="name" value="${esc(x.name)}" aria-label="Name"><input type="text" class="note" data-k="note" value="${esc(x.note)}" aria-label="Note"></div>
      <input type="number" data-k="cost" value="${x.cost}" step="10" aria-label="Cost">
      <select data-k="impact" aria-label="Impact">${['high', 'med', 'low'].map((i) => `<option ${i === x.impact ? 'selected' : ''} value="${i}">${i === 'med' ? 'Medium' : i[0].toUpperCase() + i.slice(1)}</option>`).join('')}</select>
      <button class="x-btn" data-del-reno aria-label="Delete">×</button></div>`).join('')}
    <details class="add-comp" style="margin-top:8px"><summary class="btn small">Add improvement</summary>
      <form id="reno-form" class="row wrap"><label class="field">Name<input name="name" required></label><label class="field">Cost<input name="cost" type="number" required min="0"></label>
      <label class="field">Impact<select name="impact"><option value="high">High</option><option value="med" selected>Medium</option><option value="low">Low</option></select></label><button class="btn primary small">Add</button></form></details>`;
}
function renderChecklist(r) {
  const n = r.checklist.filter(Boolean).length;
  $('#checklist').innerHTML = `<div class="card-h"><h3>Seller checklist</h3><span class="pill">${n} of ${CHECKLIST.length}</span></div>
    ${CHECKLIST.map((c, i) => `<label class="check-row"><input type="checkbox" data-check="${i}" ${r.checklist[i] ? 'checked' : ''}>${esc(c)}</label>`).join('')}`;
}
function renderReadiness(r) {
  const R = readiness(r);
  $('#readiness').innerHTML = `<div class="ring" style="--v:${R.score}"><b>${R.score}</b></div><div><h3>Listing readiness</h3>
    <div class="muted small" title="Score = 40% checklist + 20% renovation coverage (impact-weighted) + 20% rooms with listing photos + 20% rooms with a staging plan">Checklist ${Math.round(R.check * 100)}% · Renos ${Math.round(R.reno * 100)}% · Photos ${Math.round(R.photo * 100)}% · Staging ${Math.round(R.staged * 100)}% <u style="cursor:help">formula</u></div></div>`;
}

// ---------------- report ----------------
async function renderReport(r) {
  if (document.activeElement !== $('#prepared-for')) $('#prepared-for').value = r.preparedFor;
  if (document.activeElement !== $('#list-price')) $('#list-price').value = r.listPrice;
  const st = compStats(r); const R = readiness(r); const v = visibleComps(r).slice(0, 5);
  const top = [...r.renos].filter((x) => x.on).sort((a, b) => ({ high: 0, med: 1, low: 2 }[a.impact] - { high: 0, med: 1, low: 2 }[b.impact]) || b.cost - a.cost).slice(0, 3);
  const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const prep = renoTotal(r) + stagingTotal(r);
  const d = MARKET, last = d[d.length - 1];
  const W = 640, H = 140, P = { l: 44, r: 10, t: 10, b: 22 };
  const vals = d.map((x) => x.value); const lo = Math.min(...vals) * 0.99, hi = Math.max(...vals) * 1.01;
  const X = (i) => P.l + i / (d.length - 1) * (W - P.l - P.r), Y = (val) => P.t + (1 - (val - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = d.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.value).toFixed(1)}`).join('');
  const fmtM = (m) => m.toLocaleString('en-US', { month: 'short', year: '2-digit' });
  const priceVsAvm = r.listPrice < SUBJECT.avm.low ? 'below' : r.listPrice > SUBJECT.avm.high ? 'above' : 'within';
  const sources = [
    `Property facts and value estimate for ${SUBJECT.address}: synthetic demo fixture in RentCast AVM response format, dated ${FIXTURE_DATE}. Not real data about any property.`,
    `Comparable sales: ${v.filter((c) => c.source !== 'user').length} synthetic fixture rows${st.hasUser ? ` and ${v.filter((c) => c.source === 'user').length} user-supplied comp(s), not verified` : ''}. Stats are computed from the comps shown with the current filters (${r.filter}, ${r.radius} mi).`,
    'Market trend: synthetic series in Zillow ZHVI ZIP-level format. Live mode uses Zillow Research data, with attribution.',
    'Renovation costs and checklist: entered by the seller/agent in Habitat. Costs are estimates, not contractor quotes.',
    'Staging images: 3D concept renders generated from Habitat room plans and labeled “Virtually staged.” They show a proposal, not the current condition of the home.',
    'Map: © OpenStreetMap contributors.',
    'Limitations: an automated value estimate is not an appraisal. Staging and renovations do not guarantee a sale price or return.',
  ];
  $('#report').innerHTML = `<div class="rep-head"><div><div class="eyebrow">Seller readiness report</div><h2>${esc(SUBJECT.address)}</h2><div class="muted small">${esc(SUBJECT.cityLine)} · ${SUBJECT.beds} bd · ${SUBJECT.baths} ba · ${SUBJECT.sqft.toLocaleString()} sq ft</div></div>
    <div style="text-align:right" class="small"><b>Prepared for ${esc(r.preparedFor || '—')}</b><div class="muted">${today}</div><div class="muted">Habitat Realty · demo build</div></div></div>
    <h4>Summary</h4>
    <div class="kpis">
      <div><span>Proposed list price</span><b>${money(r.listPrice)}</b><span>${priceVsAvm} the estimate range ${money(SUBJECT.avm.low)}–${money(SUBJECT.avm.high)} ${SRC.synthetic('Synthetic AVM')}</span></div>
      <div><span>Prep budget</span><b>${money(prep)}</b><span>${money(renoTotal(r))} renovations + ${money(stagingTotal(r))} staging furniture</span></div>
      <div><span>Listing readiness</span><b>${R.score}/100</b><span>${r.checklist.filter(Boolean).length} of 5 checklist items done</span></div>
    </div>
    <h4>Top actions before listing</h4>
    <ol>${top.map((x) => `<li><b>${esc(x.name)}</b> — ${money(+x.cost)} · ${x.impact === 'med' ? 'medium' : x.impact} impact${x.note ? `. ${esc(x.note)}` : ''}</li>`).join('') || '<li class="muted">No renovations selected.</li>'}</ol>
    <h4>Staging concept · living room</h4>
    <div class="rep-ba"><figure><img id="rep-before" alt="Living room before"><figcaption id="rep-before-cap">Before</figcaption></figure><figure><img id="rep-after" alt="Living room staging concept"><figcaption>Virtually staged concept (3D render of the plan)</figcaption></figure></div>
    <h4 class="page-break">Comparable sales</h4>
    <table class="comps"><thead><tr><th>Address</th><th>Status</th><th>Price</th><th>$/sq ft</th><th>Sq ft</th><th>Dist.</th><th>Source</th></tr></thead><tbody>
    ${v.map((c) => `<tr><td>${esc(c.address)}</td><td>${c.status === 'sold' ? 'Sold' : 'Active'}</td><td>${money(c.price)}</td><td>${money(c.ppsf)}</td><td>${c.sqft.toLocaleString()}</td><td>${c.dist.toFixed(2)} mi</td><td>${c.source === 'user' ? 'User-supplied' : 'Synthetic'}</td></tr>`).join('')}</tbody></table>
    ${st.n ? `<p class="small">Median of shown comps <b>${money(st.median)}</b> · implied range for the subject <b>${money(st.impliedLo)}–${money(st.impliedHi)}</b> (computed).</p>` : ''}
    <h4>Market · demo ZIP</h4>
    <p class="small">Typical home value ${money(last.value)} (${fmtM(last.month)}), ${((last.value / d[d.length - 13].value - 1) * 100).toFixed(1)}% year over year. Synthetic, ZHVI format.</p>
    ${chartSVG(W, H, P, [lo, (lo + hi) / 2, hi], Y, path, X, d, fmtM)}
    <h4>Sources &amp; limitations</h4>
    <ul class="sources">${sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`;
  const living = r.stagingRooms.living; const photo = r.staging.living.photo;
  try {
    const [b, a] = await Promise.all([photo ? photoFor(photo) : snap(living, false), snap(living, true)]);
    $('#rep-before') && ($('#rep-before').src = b); $('#rep-after') && ($('#rep-after').src = a);
    $('#rep-before-cap') && ($('#rep-before-cap').textContent = photo ? 'Before · listing photo (user-supplied)' : 'Before · empty-room render (demo fallback)');
  } catch { /* offline */ }
}

// ---------------- events (delegated, registered once) ----------------
export function initRealty(homeApi) {
  api = homeApi;
  $('#status-filter').addEventListener('click', (e) => { const f = e.target.dataset.f; if (f) updateRealty((r) => (r.filter = f)); });
  $('#radius').addEventListener('change', (e) => updateRealty((r) => (r.radius = +e.target.value)));
  ['#sq-min', '#sq-max'].forEach((s) => $(s).addEventListener('input', () => renderComps(getState().realty)));
  $('#comps-table').addEventListener('mouseover', (e) => { const id = e.target.closest('tr')?.dataset.comp; if (id) highlightPin(id, true); });
  $('#comps-table').addEventListener('mouseout', (e) => { const id = e.target.closest('tr')?.dataset.comp; if (id) highlightPin(id, false); });
  $('#comps-table').addEventListener('click', (e) => { const id = e.target.dataset.delComp; if (id) updateRealty((r) => (r.manual = r.manual.filter((c) => c.id !== id))); });
  $('#comp-form').addEventListener('submit', (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    const ang = Math.random() * Math.PI * 2, rad = 0.002 + Math.random() * 0.004;
    const c = { id: uid('mc'), source: 'user', address: String(f.get('address')).slice(0, 80), status: f.get('status'), price: +f.get('price'), sqft: +f.get('sqft'), beds: +f.get('beds'), baths: +f.get('baths'), date: '2026-12-01', lat: SUBJECT.lat + Math.sin(ang) * rad, lng: SUBJECT.lng + Math.cos(ang) * rad };
    updateRealty((r) => { r.manual.push(c); if (r.filter !== 'all' && r.filter !== c.status) r.filter = 'all'; });
    e.target.reset(); e.target.closest('details').open = false;
    api.toast('Added your comp (approximate pin location). It is included in the stats.');
  });
  $('#addr-form').addEventListener('submit', (e) => {
    e.preventDefault(); const q = $('#addr').value.trim();
    const known = /1842\s+linden/i.test(q);
    $('#search-note').textContent = known
      ? `Loaded ${SUBJECT.address} from the cached fixture (demo mode).`
      : `Demo mode: live lookups need a RentCast key on the server. Showing the cached synthetic subject instead of “${q}”.`;
    updateRealty((r) => (r.searched = q));
  });
  // staging
  $('#stage-tabs').addEventListener('click', (e) => { const k = e.target.dataset.room; if (k) updateRealty((r) => (r.stagingRoom = k)); });
  $('#ba-range').addEventListener('input', (e) => $('#ba').style.setProperty('--pos', e.target.value + '%'));
  $('#stage-photo').addEventListener('change', async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const url = URL.createObjectURL(f); const data = await downscale(url); const id = uid('photo');
    await putImage(id, data); photoCache.set(id, data);
    updateRealty((r) => (r.staging[r.stagingRoom].photo = id)); e.target.value = '';
    api.toast('Listing photo added. Photo coverage counts toward readiness.');
  });
  $('#stage-note').addEventListener('click', (e) => { if (e.target.id === 'stage-it') updateRealty((r) => (r.staging[r.stagingRoom].staged = true)); });
  $('#open-home').onclick = () => {
    const r = getState().realty; const src = r.stagingRooms[r.stagingRoom];
    const p = { ...structuredClone(src), id: uid('proj'), name: `Staged ${src.name.toLowerCase()} · ${SUBJECT.address}`, seeded: false };
    setState({ project: p, selectedId: null, pendingPlan: null, readOnly: false, view: '2d' });
    api.go('home', 'studio'); api.saveProject(true);
    api.toast('Opened the staged room in Habitat Home. Same room model, now editable.');
  };
  $('#renos').addEventListener('change', (e) => {
    const row = e.target.closest('[data-reno]'); const k = e.target.dataset.k; if (!row || !k) return;
    updateRealty((r) => { const x = r.renos.find((y) => y.id === row.dataset.reno); x[k] = k === 'on' ? e.target.checked : k === 'cost' ? Math.max(0, +e.target.value || 0) : e.target.value; });
  });
  $('#renos').addEventListener('click', (e) => { if (e.target.dataset.delReno !== undefined) { const id = e.target.closest('[data-reno]').dataset.reno; updateRealty((r) => (r.renos = r.renos.filter((x) => x.id !== id))); } });
  $('#renos').addEventListener('submit', (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    updateRealty((r) => r.renos.push({ id: uid('r'), name: String(f.get('name')).slice(0, 60), note: '', cost: +f.get('cost'), impact: f.get('impact'), on: true }));
  });
  $('#checklist').addEventListener('change', (e) => { const i = e.target.dataset.check; if (i != null) updateRealty((r) => (r.checklist[i] = e.target.checked)); });
  // report
  $('#prepared-for').addEventListener('input', (e) => updateRealty((r) => (r.preparedFor = e.target.value.slice(0, 60))));
  $('#list-price').addEventListener('change', (e) => updateRealty((r) => (r.listPrice = Math.max(0, +e.target.value || 0))));
  $('#export-pdf').onclick = () => window.print();
  $('#copy-report-link').onclick = async () => {
    const url = `${location.origin}${location.pathname}#/realty/report`;
    try { await navigator.clipboard.writeText(url); api.toast('Report link copied'); } catch { api.toast(url); }
  };
}
function highlightPin(id, on) {
  const m = markers.get(id); if (!m) return;
  m.setStyle({ radius: on ? 11 : 7, weight: on ? 3 : 2 }); m.setRadius(on ? 11 : 7);
  if (on) { m.openTooltip(); m.bringToFront(); } else m.closeTooltip();
  document.querySelector(`tr[data-comp="${id}"]`)?.classList.toggle('hl', on);
}
