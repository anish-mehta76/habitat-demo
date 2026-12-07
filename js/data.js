// Catalog, seed projects and synthetic Realty fixtures.
// Every product has real dimensions in inches (w = width, d = depth, h = height).

export const PRODUCTS = [
  { id: 'sofa-existing', name: 'Your sofa (existing)', cat: 'sofa', price: 0, w: 84, d: 36, h: 32, color: '#8b8f7c', existing: true },
  { id: 'p-coffee-oak', name: 'Oak oval coffee table', cat: 'coffee', price: 349, w: 44, d: 22, h: 16, color: '#b88a5a', tags: ['oak', 'warm'] },
  { id: 'p-coffee-pine', name: 'Pine slab coffee table', cat: 'coffee', price: 179, w: 42, d: 22, h: 16, color: '#cda677', tags: ['pine'] },
  { id: 'p-chair-boucle', name: 'Bouclé lounge chair', cat: 'chair', price: 399, w: 32, d: 32, h: 30, color: '#e6ddcc', tags: ['soft'] },
  { id: 'p-chair-cane', name: 'Cane accent chair', cat: 'chair', price: 279, w: 28, d: 30, h: 31, color: '#a8794c', tags: ['cane', 'warm'] },
  { id: 'p-chair-linen', name: 'Linen reading chair', cat: 'chair', price: 549, w: 33, d: 34, h: 36, color: '#6f7f5f', tags: ['linen', 'green'] },
  { id: 'p-rug-jute', name: 'Jute weave rug 8×6', cat: 'rug', price: 389, w: 96, d: 72, h: 0.5, color: '#d6c4a0', floor: true },
  { id: 'p-rug-cotton', name: 'Flatweave cotton rug 8×6', cat: 'rug', price: 149, w: 96, d: 72, h: 0.5, color: '#cdd5c3', floor: true },
  { id: 'p-console-walnut', name: 'Walnut media console', cat: 'console', price: 308, w: 60, d: 18, h: 22, color: '#6b4a33' },
  { id: 'p-console-white', name: 'Matte white console', cat: 'console', price: 159, w: 60, d: 16, h: 22, color: '#e9e5dc' },
  { id: 'p-lamp-arc', name: 'Brass arc floor lamp', cat: 'lamp', price: 149, w: 14, d: 14, h: 62, color: '#c4a05a' },
  { id: 'p-lamp-paper', name: 'Paper floor lamp', cat: 'lamp', price: 89, w: 14, d: 14, h: 58, color: '#efe7d4' },
  { id: 'p-side-oak', name: 'Oak drum side table', cat: 'side', price: 129, w: 18, d: 18, h: 22, color: '#b88a5a' },
  { id: 'p-side-metal', name: 'Powder-coat side table', cat: 'side', price: 59, w: 16, d: 16, h: 22, color: '#3f4a3c' },
  { id: 'p-plant', name: 'Fiddle-leaf fig, 5 ft', cat: 'plant', price: 69, w: 18, d: 18, h: 60, color: '#4f7a46' },
  { id: 'p-shelf', name: 'Oak open bookshelf', cat: 'shelf', price: 259, w: 32, d: 12, h: 72, color: '#b88a5a' },
  { id: 'p-bed', name: 'Linen queen bed', cat: 'bed', price: 899, w: 64, d: 84, h: 40, color: '#d9d2c3' },
  { id: 'p-night', name: 'Oak nightstand', cat: 'side', price: 119, w: 22, d: 16, h: 24, color: '#b88a5a' },
  { id: 'p-dining', name: 'Round dining table', cat: 'dining', price: 499, w: 42, d: 42, h: 30, color: '#b88a5a' },
  { id: 'p-stool', name: 'Counter stool', cat: 'stool', price: 89, w: 16, d: 16, h: 26, color: '#3f4a3c' },
  { id: 'island-existing', name: 'Kitchen island (existing)', cat: 'island', price: 0, w: 72, d: 36, h: 36, color: '#e8e4da', existing: true },
  { id: 'counter-existing', name: 'Counter run (existing)', cat: 'counter', price: 0, w: 132, d: 25, h: 36, color: '#d8d4ca', existing: true },
];

export const productById = (id) => PRODUCTS.find((p) => p.id === id);

// Category → human word, used by the planner and voice commands.
export const CAT_WORDS = {
  sofa: ['sofa', 'couch'], coffee: ['coffee table'], chair: ['chair', 'armchair', 'lounge chair'],
  rug: ['rug', 'carpet'], console: ['console', 'tv stand', 'media console'], lamp: ['lamp', 'floor lamp', 'light'],
  side: ['side table', 'end table', 'nightstand'], plant: ['plant', 'fig'], shelf: ['shelf', 'bookshelf', 'bookcase'],
  bed: ['bed'], dining: ['dining table', 'table'], stool: ['stool'],
};

let idn = 0;
export const uid = (p = 'i') => `${p}-${Date.now().toString(36)}${(idn++).toString(36)}`;

function item(id, productId, x, y, rot = 0, extra = {}) {
  const p = productById(productId);
  return { id, productId, name: p.name, cat: p.cat, x, y, w: p.w, d: p.d, h: p.h, rot, color: p.color, ...extra };
}

export function seedLivingRoom() {
  return {
    id: 'demo-living',
    name: 'Living room refresh',
    room: { w: 186, d: 144, h: 96, wallColor: '#efe9dd' },
    openings: [
      { id: 'win1', type: 'window', wall: 'top', at: 104, w: 60 },
      { id: 'door1', type: 'door', wall: 'bottom', at: 140, w: 32, hinge: 'right' },
    ],
    items: [
      item('i-rug', 'p-rug-jute', 10, 34),
      item('i-sofa', 'sofa-existing', 16, 92, 180),
      item('i-coffee', 'p-coffee-oak', 36, 54),
      item('i-chair', 'p-chair-boucle', 106, 56, 90),
      item('i-console', 'p-console-walnut', 20, 0),
    ],
    measures: [],
    budget: 2400,
    prompt: 'Keep the sofa, make room for reading, stay under $2,400',
    board: [],
    palette: [],
    seeded: true,
  };
}

export function seedKitchen() {
  return {
    id: 'stage-kitchen', name: 'Kitchen', room: { w: 156, d: 132, h: 96, wallColor: '#f1ede4' },
    openings: [{ id: 'kw', type: 'window', wall: 'top', at: 30, w: 48 }, { id: 'kd', type: 'door', wall: 'bottom', at: 112, w: 32, hinge: 'right' }],
    items: [
      item('k-counter', 'counter-existing', 0, 0),
      item('k-island', 'island-existing', 30, 52),
      item('k-s1', 'p-stool', 38, 92, 180), item('k-s2', 'p-stool', 58, 92, 180), item('k-s3', 'p-stool', 78, 92, 180),
      item('k-plant', 'p-plant', 132, 4),
    ],
    measures: [], budget: 800, prompt: '', board: [], palette: [],
  };
}

export function seedBedroom() {
  return {
    id: 'stage-bed', name: 'Primary bedroom', room: { w: 168, d: 150, h: 96, wallColor: '#ece6dc' },
    openings: [{ id: 'bw', type: 'window', wall: 'top', at: 112, w: 44 }, { id: 'bd', type: 'door', wall: 'bottom', at: 14, w: 32, hinge: 'left' }],
    items: [
      item('b-rug', 'p-rug-cotton', 36, 50),
      item('b-bed', 'p-bed', 52, 0),
      item('b-n1', 'p-night', 26, 2), item('b-n2', 'p-night', 120, 2),
      item('b-lamp', 'p-lamp-paper', 146, 120),
    ],
    measures: [], budget: 1800, prompt: '', board: [], palette: [],
  };
}

// ---------- Realty fixtures (SYNTHETIC — clearly labeled in the UI) ----------
export const FIXTURE_DATE = 'Dec 6, 2026';

export const SUBJECT = {
  address: '1842 Linden Ave', cityLine: 'Synthetic subject · demo ZIP 21217',
  lat: 39.3108, lng: -76.6337, beds: 3, baths: 2, sqft: 1680, year: 1915, lot: '0.04 ac',
  avm: { value: 412000, low: 389000, high: 436000 },
};

// Street names are invented; coordinates are jittered around the synthetic subject.
export const COMPS = [
  { id: 'c1', address: '1907 Maple Row', status: 'sold', price: 398000, sqft: 1610, beds: 3, baths: 2, date: '2026-10-14', lat: 39.3121, lng: -76.6311 },
  { id: 'c2', address: '1760 Garden Ct', status: 'sold', price: 425000, sqft: 1745, beds: 3, baths: 2.5, date: '2026-09-02', lat: 39.3089, lng: -76.6371 },
  { id: 'c3', address: '214 Juniper Way', status: 'active', price: 439000, sqft: 1800, beds: 4, baths: 2, date: '2026-11-20', lat: 39.3142, lng: -76.6355 },
  { id: 'c4', address: '1822 Hollow Ln', status: 'sold', price: 372000, sqft: 1520, beds: 3, baths: 1.5, date: '2026-08-11', lat: 39.3096, lng: -76.6302 },
  { id: 'c5', address: '58 Orchard Pl', status: 'active', price: 415000, sqft: 1690, beds: 3, baths: 2, date: '2026-11-28', lat: 39.3070, lng: -76.6349 },
  { id: 'c6', address: '2011 Cedar Row', status: 'sold', price: 455000, sqft: 1910, beds: 4, baths: 3, date: '2026-07-19', lat: 39.3160, lng: -76.6290 },
  { id: 'c7', address: '1715 Linden Ter', status: 'sold', price: 389000, sqft: 1655, beds: 3, baths: 2, date: '2026-11-03', lat: 39.3115, lng: -76.6382 },
  { id: 'c8', address: '330 Birch St', status: 'active', price: 449000, sqft: 2050, beds: 4, baths: 2.5, date: '2026-11-15', lat: 39.3048, lng: -76.6318 },
];

// 24 months of a ZHVI-style index for the demo ZIP (synthetic, same shape as Zillow's ZIP CSV).
export const MARKET = (() => {
  const out = []; let v = 361000;
  const start = new Date(2024, 10, 1);
  for (let i = 0; i < 24; i++) {
    v += 1500 + Math.sin(i / 2.3) * 1800 + (i % 5 === 0 ? -900 : 300);
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    out.push({ month: d, value: Math.round(v / 100) * 100 });
  }
  return out;
})();

export const SEED_RENOS = [
  { id: 'r1', name: 'Refinish floors', note: 'Main level oak, satin finish', cost: 1850, impact: 'high', on: true },
  { id: 'r2', name: 'Paint living room + hall', note: 'Warm white, ceilings included', cost: 680, impact: 'med', on: true },
  { id: 'r3', name: 'Replace kitchen hardware', note: '22 pulls, brushed brass', cost: 250, impact: 'low', on: true },
  { id: 'r4', name: 'Update light fixtures', note: 'Entry, hall, dining', cost: 420, impact: 'med', on: false },
];

export const CHECKLIST = ['Declutter and depersonalize', 'Deep clean, including windows', 'Fix minor repairs (drips, doors)', 'Curb appeal: door, plants, lighting', 'Pre-listing inspection'];
