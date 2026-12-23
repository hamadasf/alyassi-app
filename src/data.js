// Data layer: reads projects, plot sizes/types and live availability straight from the website.
import { SITE, TTL, DEFAULT_TYPES, CHANGES_URL } from './config.js';
import { addSides } from './side.js';
import { lsPut } from './store.js';

const NS = 'oay:';
const now = () => Date.now();

function cacheGet(key) {
  try { const v = localStorage.getItem(NS + key); return v ? JSON.parse(v) : null; } catch { return null; }
}
function cacheSet(key, data) {
  try { const v = JSON.stringify({ t: now(), d: data }); if (v.length < 1500000) lsPut(NS + key, v); } catch { /* storage full — ignore */ }
}
const fresh = (c, ttl) => c && now() - c.t < ttl;

async function getText(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
const parseHTML = (t) => new DOMParser().parseFromString(t, 'text/html');
const abs = (u) => { try { return new URL(u, SITE + '/').href; } catch { return ''; } };
const SKIP = /\/(projects|lands|about-us|contact-us|add-property|login|wp-|feed|category|tag)\b/;

/* ---------- 1. project index (from /projects/ and each project page) ---------- */
async function fetchIndex() {
  const doc = parseHTML(await getText(SITE + '/projects/'));
  const pages = [];
  doc.querySelectorAll('a[href*="/projects/"]').forEach((a) => {
    const u = abs(a.getAttribute('href')).split('#')[0];
    if (/\/projects\/[^/]+\/?$/.test(u) && !pages.includes(u)) pages.push(u);
  });
  const projects = await Promise.all(pages.map(async (page, order) => {
    try {
      const d = parseHTML(await getText(page));
      const title = (d.querySelector('h1')?.textContent || '').trim();
      let plan = '', pdf = '';
      d.querySelectorAll('a[href]').forEach((a) => {
        const u = abs(a.getAttribute('href'));
        if (!u.startsWith(SITE)) return;
        if (/\?pdf=1/.test(u)) { pdf = pdf || u; return; }
        const path = u.slice(SITE.length).split(/[?#]/)[0];
        if (/^\/[a-z0-9-]+\/$/.test(path) && !SKIP.test(path) && !plan) plan = SITE + path;
      });
      const imgs = [...d.querySelectorAll('img')].map((i) => i.getAttribute('src') || '');
      // the project's own picture (cover.jpg) when the office gave one, else the plan picture
      const poster = imgs.find((s) => /\/p\/[^/]+\/cover\.jpg/.test(s)) || imgs.find((s) => /poster\.jpg/.test(s)) || '';
      if (!plan) return null;
      const slug = plan.slice(SITE.length).replace(/\//g, '');
      return { slug, page, plan, pdf, poster: abs(poster), title: title.replace(/^مشروع\s+/, ''), order };
    } catch { return null; }
  }));
  return projects.filter(Boolean);
}

export async function getIndex(force = false) {
  const c = cacheGet('index');
  if (!force && fresh(c, TTL.index)) return c.d;
  try { const d = await fetchIndex(); if (d.length) cacheSet('index', d); return d.length ? d : (c?.d || []); }
  catch (e) { if (c) return c.d; throw e; }
}

// location line for projects whose plan page has none yet (the plan's own «sub» wins once it's filled on the website)
const DABDABA_SUB = 'الدبدبة شمال، ضاحية الرحمانية، الشارقة';
const SUB_FALLBACK = { 'dabdaba-north': DABDABA_SUB, 'الدبدبة شمال': DABDABA_SUB };

/* ---------- 2. plan meta: plot numbers, types, sizes (from the plan page) ---------- */
async function fetchPlan(p) {
  const d = parseHTML(await getText(p.plan));
  const plan = JSON.parse(d.getElementById('plan')?.textContent || '{}');
  const assets = JSON.parse(d.getElementById('assets')?.textContent || '{}');
  const cfg = plan.cfg || {};
  const types = cfg.types || DEFAULT_TYPES;
  const r1 = (v) => Math.round(v * 10) / 10;
  const plots = (plan.plots || []).map((q) => [q.n, q.t, q.ft || 0, q.m2 || 0, q.d ? 1 : 0, q.d ? [q.d[0], q.d[1], q.ir ? 1 : 0] : null, Array.isArray(q.p) ? q.p.map((pt) => [r1(pt[0]), r1(pt[1])]) : null, q.c ? [r1(q.c[0]), r1(q.c[1])] : null, r1(q.r || 0)]);
  const bldImg = {};
  Object.keys(assets).forEach((k) => { if (/\.(jpe?g|png|webp)/.test(assets[k]) && k !== 'bg') bldImg[k] = assets[k]; });
  return {
    name: cfg.name || p.title, sub: cfg.sub || '', note: cfg.note || '',
    types, order: cfg.order || Object.keys(types), plots, bldImg,
    poster: p.poster || assets.reg || '',
    // the project plan as the website draws it: aerial photo + line drawing (vector) in plan units
    map: plan.w && plan.h && assets.bg ? { w: plan.w, h: plan.h, bg: assets.bg, bgRaw: assets.bgRaw || '', vec: assets.vec || assets.vecz || '', vs: plan.vs || [], vq: plan.vq || 50 } : null,
  };
}

async function getPlan(p, force) {
  const key = 'plan5:' + p.slug;   // 5: the plans' added plots and road names (website 2.76)
  const c = cacheGet(key);
  if (!force && fresh(c, TTL.plan)) return c.d;
  try { const d = await fetchPlan(p); cacheSet(key, d); return d; }
  catch (e) { if (c) return c.d; throw e; }
}

/* ---------- 3. live state: availability, prices, instalments (light ajax call) ---------- */
async function getState(p) {
  const key = 'state:' + p.slug;
  const ask = async () => {
    const r = await fetch(`${SITE}/wp-admin/admin-ajax.php?action=dn_state&project=${encodeURIComponent(p.slug)}&_=${Math.floor(now() / 5000)}`, { cache: 'no-store' });
    const j = await r.json();
    if (j && j.success) { cacheSet(key, j.data.state); return j.data.state; }
    throw new Error('state');
  };
  try { return await ask(); } catch { /* the website was busy: once more */ }
  await new Promise((ok) => setTimeout(ok, 1500));
  try { return await ask(); } catch (e) { const c = cacheGet(key); if (c) return c.d; throw e; }
}

/* ---------- assemble ---------- */
export const STATUS = {
  av: { label: 'متاحة', cls: 'av' },
  res: { label: 'محجوزة', cls: 'res' },
  sold: { label: 'مباعة', cls: 'sold' },
  na: { label: 'غير معروضة', cls: 'na' },
};

export function category(use = '') {
  if (/صناع/.test(use)) return 'صناعي';
  if (/محل/.test(use)) return 'محلات';
  if (/فلل|فيلا/.test(use)) return 'فلل';
  if (/مكاتب/.test(use)) return 'تجاري';
  if (/تجاري/.test(use)) return 'تجاري';
  if (/سكن/.test(use)) return 'سكني';
  return 'أخرى';
}

/** a plan's floors line, tidied: «H + 2» (a slip in a plan for «G + 2») → «G + 2» */
const fixFloors = (f) => String(f || '').replace(/(^|[^A-Za-z])H(\s*\+)/g, '$1G$2');
/* Investment residential villas (ground + 2 floors) use the company's own photo in the app. */
const VILLA_INVEST = './assets/villa-invest.jpg';
function typeImage(l) {
  if (!l.ownImg && /استثمار/.test(l.use || '') && /سكن|فلل|فيلا/.test(l.use || '') && !/تجاري|صناع|محل/.test(l.use || '') &&
      /اثنين|طابقين|\+\s*2/.test(l.floors || '')) l.img = VILLA_INVEST;
  return l;
}

/** a project the website keeps as one plan but sells in parts (مزيرعة A / مزيرعة B): its plot kinds' tags end in the
 *  part's letter. → [{ letter, name, key, kinds }] (the first part keeps the project's own slug on the map), or null */
export function projectParts(p) {
  const by = {};
  for (const [k, v] of Object.entries((p && p.types) || {})) {
    const m = /^(.+?)\s+([A-Z])$/.exec(String(v.tag || '').trim()); if (!m) continue;
    (by[m[2]] = by[m[2]] || { letter: m[2], name: m[1] + ' ' + m[2], kinds: [] }).kinds.push(k);
  }
  const L = Object.values(by).sort((a, b) => (a.letter < b.letter ? -1 : 1)); if (L.length < 2) return null;
  L.forEach((x, i) => { x.key = i ? p.slug + '-' + x.letter.toLowerCase() : p.slug; }); return L;
}
/** the name a plot goes by: its part's («مزيرعة B») in a project sold in parts, else the project's */
export function nameFor(p, t, base) {
  const P = projectParts(p), x = P && P.find((q) => q.kinds.includes(t));
  return x ? x.name : base || p.name;
}

const RAW = new Map();   // slug → every plot of the plan (with outlines), kept for the ad designer's «زاوية / سكة» reading
export const rawPlots = (slug) => RAW.get(slug) || null;
/** the whole plan's plots for one project, fetched now when the app started from saved data (the designer needs them for «زاوية / سكة») */
export async function ensureRaw(p) {
  if (!p || !p.slug) return null; if (RAW.has(p.slug)) return RAW.get(p.slug); if (!p.plan) return null;
  const d = await getPlan({ slug: p.slug, plan: p.plan, title: p.title || p.name, poster: p.poster || '' });
  if (d && Array.isArray(d.plots)) RAW.set(p.slug, d.plots);
  return RAW.get(p.slug) || null;
}
function buildProject(p, plan, state) {
  if (plan && Array.isArray(plan.plots)) RAW.set(p.slug, plan.plots);
  const sp = (state && state.plots) || {};
  const bld = (state && state.bld) || {};
  // Only plots the company lists (present in the live state with a status) are shown — same as the website's «الأراضي» page.
  const lands = plan.plots.filter(([n]) => sp[n] && sp[n].s).map(([n, t, ft, m2, exact, dims, poly, pc, pr]) => {
    const s = sp[n];
    const ty = plan.types[t] || DEFAULT_TYPES[t] || { use: 'أرض' };
    const area = s.ft || ft;
    const total = s.total || (s.ppf && area ? Math.round(s.ppf * area) : 0);
    const inst = Array.isArray(s.inst) ? s.inst : [];
    const instSum = inst.reduce((a, x) => a + (+x[1] || 0), 0);
    const sketch = (s.plan && s.plan.sk && s.plan.sk.u) || '';
    const img = (s.img && s.img.u) || (ty.b && bld[ty.b] && bld[ty.b].u) || (ty.b && plan.bldImg[ty.b]) || sketch || plan.bldImg.reg || plan.poster;
    return {
      id: p.slug + ':' + n, n: String(n), t, project: p.slug, projectName: nameFor({ slug: p.slug, types: plan.types }, t, plan.name || p.title),
      status: s.s, featured: !!s.fe, use: ty.use || '', tag: ty.tag || '', loc: ty.loc || '',
      floors: fixFloors(ty.floors), color: ty.c || [200, 200, 200], cat: category(ty.use),
      ft: Math.round(area || 0), m2: Math.round((s.ft ? s.ft / 10.7639 : m2) || 0), approx: !exact && !s.ft,
      ppf: s.ppf || 0, total, inst, first: inst.length && total ? Math.max(0, total - instSum) : 0, img, sketch,
      ownImg: !!(s.img && s.img.u), doc: (s.doc && s.doc.u) || '', docId: (s.doc && s.doc.id) || 0, docTitle: (s.doc && s.doc.t) || '', dims: dims || null, poly: poly || null, pc: pc || null, pr: pr || 0,
      lo: /^https:\/\//.test(s.lo || '') ? s.lo : '', projectLoc: (state && state.loc) || '',
    };
  }).map(typeImage);
  addSides(lands, plan.plots, plan.types || {});   // زاوية / سكة / عادية, read from the plan (used by the market comparison)
  const count = (st) => lands.filter((l) => l.status === st).length;
  // plots on the plan that the company does not list (shown only when searching): [n, type, ft, centre]
  const na = plan.plots.filter(([n]) => !(sp[n] && sp[n].s)).map(([n, t, ft, , , , poly, pc]) => {
    const c = pc || (poly && poly.length ? [Math.round(poly.reduce((a, q) => a + q[0], 0) / poly.length * 10) / 10, Math.round(poly.reduce((a, q) => a + q[1], 0) / poly.length * 10) / 10] : null);
    return [String(n), t, Math.round(ft || 0), c];
  });
  return {
    na, types: Object.fromEntries(Object.entries(plan.types || {}).map(([k, v]) => [k, { use: v.use || '', tag: v.tag || '', floors: fixFloors(v.floors), c: v.c || null }])),
    ...p, name: plan.name || p.title, sub: plan.sub || SUB_FALLBACK[p.slug] || SUB_FALLBACK[(plan.name || p.title || '').trim()] || '', note: plan.note, poster: plan.poster || p.poster,
    loc: (state && state.loc) || '', updated: (state && state.updated) || '', map: plan.map || null,
    lands, available: count('av'), reserved: count('res'), sold: count('sold'),
  };
}

let memo = null;
export function cached() { return memo; }

/* ---------- a plot just listed / changed, shown at once (before the website's data catches up) ---------- */
function landFromPlot(p, n, st) {   // a listed plot that this data does not have yet: from the plan row, or the «not listed» entry
  const row = (RAW.get(p.slug) || []).find((r) => String(r[0]) === String(n));
  const na = (p.na || []).find((x) => String(x[0]) === String(n));
  if (!row && !na) return null;
  const t = row ? row[1] : na[1], ft0 = row ? row[2] : na[2];
  const ty = (p.types && p.types[t]) || DEFAULT_TYPES[t] || { use: 'أرض' };
  const like = p.lands.find((x) => x.t === t && !x.ownImg && x.img && x.img !== p.poster);
  const pc = row ? (row[7] || null) : na[3];
  return typeImage({
    id: p.slug + ':' + n, n: String(n), t, project: p.slug, projectName: nameFor(p, t), status: st.s, featured: !!st.fe, use: ty.use || '', tag: ty.tag || '', loc: ty.loc || '',
    floors: fixFloors(ty.floors), color: ty.c || [200, 200, 200], cat: category(ty.use), ft: Math.round(st.ft || ft0 || 0), m2: Math.round((st.ft || ft0 || 0) / 10.7639), approx: !st.ft,
    ppf: 0, total: 0, inst: [], first: 0, img: like ? like.img : p.poster, sketch: '', ownImg: false, doc: '', docId: 0, docTitle: '',
    dims: row ? row[5] || null : null, poly: row ? row[6] || null : null, pc, pr: row ? row[8] || 0 : 0, lo: '', projectLoc: p.loc || '',
  });
}
function applyState(p, n, st) {   // st: { s, total, ppf, ft, inst, fe, lo } — '' status takes the plot off the lists
  n = String(n); let l = p.lands.find((x) => x.n === n);
  if (!st.s) {
    if (l) { p.lands = p.lands.filter((x) => x !== l); p.na = [...(p.na || []), [n, l.t, l.ft, l.pc]]; }
    return;
  }
  if (!l) { l = landFromPlot(p, n, st); if (!l) return; p.lands = [...p.lands, l]; p.na = (p.na || []).filter((x) => String(x[0]) !== n); l._new = Date.now(); if (!l.poly) ensurePoly(l); }
  l.status = st.s; l.featured = !!st.fe;
  if (st.ft) { l.ft = Math.round(st.ft); l.m2 = Math.round(st.ft / 10.7639); l.approx = false; }
  l.ppf = st.ppf || 0; l.total = st.total || (st.ppf && l.ft ? Math.round(st.ppf * l.ft) : 0);
  l.inst = Array.isArray(st.inst) ? st.inst : [];
  const sum = l.inst.reduce((a, x) => a + (+x[1] || 0), 0); l.first = l.inst.length && l.total ? Math.max(0, l.total - sum) : 0;
  if (st.lo !== undefined) l.lo = /^https:\/\//.test(st.lo || '') ? st.lo : '';
}
const recount = (p) => { const c = (k) => p.lands.filter((l) => l.status === k).length; p.available = c('av'); p.reserved = c('res'); p.sold = c('sold'); };
const LOCAL = new Map();   // id → { slug, n, st, t } saved on this phone — kept over reloads until the website's data shows it (≤ 30 min)
function relocal(m) {
  if (!m) return m;
  for (const [id, x] of LOCAL) {
    if (Date.now() - x.t > 12 * 60e3) { LOCAL.delete(id); continue; }
    const p = m.projects.find((q) => q.slug === x.slug); if (!p) continue;
    const l = p.lands.find((q) => q.n === String(x.n));
    if (l && l.status === x.st.s && (l.total || 0) === (x.st.total || l.total || 0) && Date.now() - x.t > 60e3) { LOCAL.delete(id); continue; }   // the website has it now
    applyState(p, x.n, x.st); recount(p);
  }
  return { ...m, lands: m.projects.flatMap((p) => p.lands) };
}
const OUTL = new Map();
/** a plot without its outline (listed after the web data was collected): its corners from the plan, or the web's outlines file */
export async function ensurePoly(l) {
  if (!l || (l.poly && l.poly.length > 2)) return l;
  try {
    const row = (RAW.get(l.project) || []).find((r) => String(r[0]) === String(l.n));
    let pts = row && row[6];
    if (!pts) {
      if (!OUTL.has(l.project)) OUTL.set(l.project, fetch(`outlines/${encodeURIComponent(l.project)}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []));
      const o = (await OUTL.get(l.project)).find((x) => String(x[0]) === String(l.n));
      if (o) { pts = []; for (let i = 0; i < o[2].length; i += 2) pts.push([o[2][i], o[2][i + 1]]); }
    }
    if (pts && pts.length > 2) { l.poly = pts; if (!l.pc) l.pc = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length]; }
  } catch { /* the card is made without the plan */ }
  return l;
}
/** after «حفظ القطعة»: the plot appears / changes everywhere in the app straight away */
export function patchPlot(slug, plot) {
  if (!memo || !plot) return null;
  LOCAL.set(slug + ':' + plot.n, { slug, n: plot.n, st: { s: plot.s, total: plot.total, ppf: plot.ppf, ft: plot.ft, inst: plot.inst, fe: plot.fe, lo: plot.lo }, t: Date.now() });
  memo = relocal(memo); return memo;
}

/** Loads everything. onPartial is called with each finished project so the UI can paint early. */
/* Web (iPhone) version: the website data is collected every few minutes into data.json next to the app. */
const SNAPSHOT = typeof __SNAPSHOT__ !== 'undefined' ? __SNAPSHOT__ : '';
function fromSnapshot(j) {
  j.projects = shown(j.projects);
  j.projects.forEach((p) => p.lands.forEach((l) => { typeImage(l); l.projectName = nameFor(p, l.t, l.projectName); }));
  return { projects: j.projects, lands: j.projects.flatMap((p) => p.lands), at: j.at };
}
async function loadSnapshot() {
  const r = await fetch(SNAPSHOT + '?t=' + Math.floor(now() / 60e3), { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  // the snapshot can be a few minutes old: overlay the live availability & prices straight from the website
  await Promise.all(j.projects.map(async (p) => {
    try {
      const st = await getState(p);
      const sp = (st && st.plots) || {};
      const have = new Set(p.lands.map((l) => l.n));
      for (const n of Object.keys(sp)) if (sp[n] && sp[n].s && !have.has(String(n))) { const l = landFromPlot(p, n, sp[n]); if (l) { if (!l.poly) ensurePoly(l); p.lands.push(l); p.na = (p.na || []).filter((x) => String(x[0]) !== String(n)); } }
      if (Object.keys(sp).length) p.lands = p.lands.filter((l) => sp[l.n] && sp[l.n].s);   // taken off the lists since the snapshot
      p.lands.forEach((l) => {
        const s = sp[l.n]; if (!s || !s.s) return;
        l.status = s.s; l.featured = !!s.fe;
        if (s.ft) { l.ft = Math.round(s.ft); l.m2 = Math.round(s.ft / 10.7639); l.approx = false; }
        l.lo = /^https:\/\//.test(s.lo || '') ? s.lo : l.lo;
        if (s.doc && s.doc.u) { l.doc = s.doc.u; l.docId = s.doc.id || 0; }
        const total = s.total || (s.ppf && l.ft ? Math.round(s.ppf * l.ft) : 0);
        l.total = total; l.ppf = s.ppf || 0;
        l.inst = Array.isArray(s.inst) ? s.inst : [];
        const sum = l.inst.reduce((a, x) => a + (+x[1] || 0), 0);
        l.first = l.inst.length && total ? Math.max(0, total - sum) : 0;
      });
      const c = (k) => p.lands.filter((l) => l.status === k).length;
      p.available = c('av'); p.reserved = c('res'); p.sold = c('sold');
    } catch { /* keep snapshot values */ }
  }));
  cacheSet('snap', j);
  memo = relocal(fromSnapshot(j));
  return memo;
}

export async function loadAll({ force = false, onPartial } = {}) {
  if (SNAPSHOT) return loadSnapshot();
  const index = await getIndex(force);
  const out = [];
  await Promise.all(index.map(async (p) => {
    try {
      const [plan, state] = await Promise.all([getPlan(p, force), getState(p).catch(() => null)]);
      const proj = buildProject(p, plan, state); if (!state) proj.noState = true;   // its prices and availability did not come (scripts/snapshot.mjs)
      out.push(proj);
      if (onPartial) { memo = { projects: sorted(out), lands: sorted(out).flatMap((x) => x.lands), at: now(), partial: true }; onPartial(); }
    } catch { /* skip a project that failed */ }
  }));
  memo = relocal({ projects: sorted(out), lands: sorted(out).flatMap((p) => p.lands), at: now() });
  return memo;
}
/* projects kept out of the app for now (still on the website): بساتين البليدة */
export const OFF = new Set(['basateen-al-belaida']);
const shown = (a) => a.filter((p) => p && !OFF.has(p.slug));
const sorted = (a) => shown([...a]).sort((x, y) => x.order - y.order);

/** Instant start: build from cache only (no network). */
export function loadFromCache() {
  if (SNAPSHOT) { const c = cacheGet('snap'); if (!c) return null; memo = { ...fromSnapshot(c.d), fromCache: true }; return memo; }
  const ic = cacheGet('index'); if (!ic) return null;
  const projects = [];
  for (const p of ic.d) {
    const pc = cacheGet('plan5:' + p.slug); if (!pc) continue;
    const sc = cacheGet('state:' + p.slug);
    projects.push(buildProject(p, pc.d, sc && sc.d));
  }
  if (!projects.length) return null;
  memo = { projects: sorted(projects), lands: sorted(projects).flatMap((p) => p.lands), at: ic.t, fromCache: true };
  return memo;
}

/* ---------- favourites ---------- */
export const favs = {
  all() { try { return JSON.parse(localStorage.getItem(NS + 'favs') || '[]'); } catch { return []; } },
  has(id) { return this.all().includes(id); },
  toggle(id) {
    const a = this.all(); const i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.unshift(id);
    try { localStorage.setItem(NS + 'favs', JSON.stringify(a)); } catch { /* ignore */ }
    return i < 0;
  },
};

/* ---------- recent price / status changes ---------- */
let changes = (cacheGet('changes') || {}).d || [];
let offers = (cacheGet('offers') || {}).d || [];
let was = (cacheGet('pwas') || {}).d || {};
/** «سعر مخفّض»: the price before it was lowered (only while the plot still has the lowered price), else 0 */
export function wasPrice(l) { const w = l && was[l.id]; return w && l.status === 'av' && +w[1] === +l.total && +w[0] > +l.total ? +w[0] : 0; }
export function getChanges() { return changes; }
/** a land whose price went up: shown to the company's team only */
export const isUp = (c) => !!c && c.kind === 'price' && c.from > 0 && c.to > c.from;
/** the raised prices, which the public list leaves out (the team gets them with its account) */
export function addChanges(items) {
  const k = (c) => c.t + '|' + c.id + '|' + c.kind, has = new Set(changes.map(k));
  changes = changes.concat((items || []).filter((c) => !has.has(k(c)))).sort((a, b) => b.t - a.t);
}
/** Active limited-time offer for a plot (only while it is still available). */
export function offerFor(l) {
  const o = offers.find((x) => x.id === l.id);
  return o && o.until > now() && l.status === 'av' ? o : null;
}
export async function loadChanges() {
  try {
    const r = await fetch(CHANGES_URL + '&t=' + Math.floor(now() / 15e3), { cache: 'no-store' });
    if (!r.ok) return changes;
    const j = await r.json();
    changes = (Array.isArray(j.items) ? j.items : []).filter((c) => !isUp(c));
    cacheSet('changes', changes);
    if (Array.isArray(j.offers)) { offers = j.offers; cacheSet('offers', offers); }
    if (j.was && typeof j.was === 'object') { was = j.was; cacheSet('pwas', was); }
  } catch { /* keep the cached list */ }
  return changes;
}
export const seen = {
  get() {   // a first launch counts from now; after that, never older than 3 days (no «99+» for someone new or back after a long time)
    const floor = Date.now() - 3 * 864e5;
    try { const v = +localStorage.getItem(NS + 'seenChanges'); if (!v) { localStorage.setItem(NS + 'seenChanges', String(Date.now())); return Date.now(); } return Math.max(v, floor); } catch { return Date.now(); }
  },
  set(t) { try { localStorage.setItem(NS + 'seenChanges', String(t)); } catch { /* ignore */ } },
};
