process.on('uncaughtException', (e) => { console.log(`::warning::map pictures crashed: ${String(e && e.stack || e).slice(0, 500).replace(/\n/g, ' | ')}`); process.exit(1); });
process.on('unhandledRejection', (e) => { console.log(`::warning::map pictures crashed: ${String(e && e.stack || e).slice(0, 500).replace(/\n/g, ' | ')}`); process.exit(1); });
// «خريطة المشاريع»: each project's plan picture (its drawing, plots coloured, cut to the project — or one per part, مزيرعة A / B)
// drawn here once with the app's own code and published as web/mapimg/<key>.<hash>.webp + web/mapimg/index.json, so phones
// show the pictures at once instead of drawing every plan themselves. A project is redrawn only when its plan or a plot's status changes.
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';

const [dataFile = 'web/data.json', outDir = 'web/mapimg', cacheDir = '.mapcache'] = process.argv.slice(2);
const ORIGIN = 'https://hamadasf.github.io/alyassi-app/';
mkdirSync(outDir, { recursive: true }); mkdirSync(cacheDir, { recursive: true });
const { projects } = JSON.parse(readFileSync(dataFile, 'utf8'));
const exe = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].map((c) => { try { return execSync(`which ${c}`).toString().trim(); } catch { return ''; } }).find(Boolean);
const sha = (x) => createHash('sha1').update(x).digest('hex').slice(0, 12);
// the drawing code itself is part of the key: a change to it redraws every picture
const code = sha(readFileSync('src/projmap.js') + readFileSync('src/planloc.js') + readFileSync('src/data.js'));

const cutCode = sha(readFileSync('src/cover.js', 'utf8').split('const TILE')[0]);   // the projects list's plan (white streets): its own drawing code

await build({ stdin: { contents: "import { planPicture, mapItems, planMpp } from './src/projmap.js'; import { planCut, paintedPlots } from './src/cover.js'; import { loadPlan } from './src/planloc.js'; window.MP = { planPicture, mapItems, planMpp, planCut, paintedPlots, loadPlan };", resolveDir: process.cwd() },
  bundle: true, format: 'iife', outfile: '.mapimg/bundle.js', logLevel: 'error', define: { __VERSION__: '"ci"', __SNAPSHOT__: 'false' } });
const page = '<!doctype html><meta charset="utf-8"><style>@font-face { font-family: Tajawal; font-weight: 700; src: url(fonts/tajawal-arabic-700.woff2); }</style><body><script src="mp-bundle.js"></script></body>';

let browser = null, pg = null, made = 0; const index = {};
const PAINTED = new Set(['houshi-marwan']);   // a plan kept as a picture only: its painted plots are taken from it
const mine = (slug) => (f) => f.startsWith(slug + '-') && /^[0-9a-f]{12}$/.test(f.slice(slug.length + 1));   // al-sajaa's folder, not al-sajaa-a's
async function openPage() {
  if (browser) return;
  browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  pg = await browser.newPage({ viewport: { width: 400, height: 300 } });
  pg.on('pageerror', (e) => console.log(`page error: ${String(e.message).slice(0, 200)}`));
  await pg.route(ORIGIN + '**', (r) => {
    const path = r.request().url().slice(ORIGIN.length).split('?')[0];
    if (path === 'mp-render.html') return r.fulfill({ contentType: 'text/html', body: page });
    if (path === 'mp-bundle.js') return r.fulfill({ contentType: 'application/javascript', body: readFileSync('.mapimg/bundle.js') });
    if ((path.startsWith('fonts/') || path.startsWith('outlines/')) && existsSync('web/' + path)) return r.fulfill({ body: readFileSync('web/' + path) });
    return r.fulfill({ status: 404, body: '' });
  });
  await pg.goto(ORIGIN + 'mp-render.html');
  await pg.evaluate(() => document.fonts.load('700 20px Tajawal', 'قطعة 0123')).catch(() => {});
}
const items = projects.flatMap((p) => {
  if (!p.map) return [];
  const o = existsSync(`web/outlines/${p.slug}.json`) ? readFileSync(`web/outlines/${p.slug}.json`) : '';
  return [{ p, base: sha(JSON.stringify([code, p.map.vec, p.map.bgRaw, p.map.vs, p.map.w, p.map.h, p.types, o.length ? sha(o) : '', p.lands.length, sha(p.lands.map((l) => `${l.n}:${l.status}`).join('|'))])) }];
});
for (const { p, base } of items) {
  const cached = `${cacheDir}/${p.slug}-${base}`;
  // no plot outlines this run (the website did not answer): never redraw then — the picture would be the whole raw plan; keep the last one
  const noOutl = !existsSync(`web/outlines/${p.slug}.json`) && readdirSync(cacheDir).some(mine(p.slug));
  if (!noOutl && !existsSync(`${cached}/index.json`)) {
    await openPage();
    try {
      const out = await pg.evaluate(async (p) => {
        const res = {};
        for (const it of window.MP.mapItems([p])) {
          const r = await window.MP.planPicture(it);
          const c = await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = r.src; });
          const cv = document.createElement('canvas'); cv.width = c.naturalWidth; cv.height = c.naturalHeight; cv.getContext('2d').drawImage(c, 0, 0);
          const transparent = r.src.startsWith('data:image/png');
          const bx = r.box || [0, 0, it.map.w, it.map.h], ppu = cv.width / Math.max(1, bx[2] - bx[0]);   // the plan's middle on the picture, and its scale: the cover lays the real street map under it
          const mpp = window.MP.planMpp(it) || 0, r4 = (v) => Math.round(v * 1e4) / 1e4;
          res[it.key] = { b64: cv.toDataURL(transparent ? 'image/webp' : 'image/jpeg', 0.86).split(',')[1], ext: transparent ? 'webp' : 'jpg', cut: r.cut, box: r.box || null, w: cv.width, h: cv.height,
            mpp: r4(mpp), ppu: r4(ppu), ctr: [Math.round((it.map.w / 2 - bx[0]) * ppu), Math.round((it.map.h / 2 - bx[1]) * ppu)] };
        }
        return res;
      }, p);
      rmSync(cached, { recursive: true, force: true }); mkdirSync(cached, { recursive: true });
      const meta = {};
      for (const [key, x] of Object.entries(out)) {
        const buf = Buffer.from(x.b64, 'base64'), file = `${key}.${sha(buf)}.${x.ext}`;
        writeFileSync(`${cached}/${file}`, buf); meta[key] = { file, cut: x.cut, box: x.box, w: x.w, h: x.h, mpp: x.mpp, ppu: x.ppu, ctr: x.ctr };
        console.log(`${key}: ${x.w}×${x.h} ${Math.round(buf.length / 1024)} KB`);
      }
      writeFileSync(`${cached}/index.json`, JSON.stringify(meta));
      readdirSync(cacheDir).filter((f) => mine(p.slug)(f) && `${cacheDir}/${f}` !== cached).forEach((f) => rmSync(`${cacheDir}/${f}`, { recursive: true, force: true }));
      made++;
    } catch (e) { console.log(`::warning::map pictures ${p.slug}: ${String(e.message).slice(0, 300)}`); }
  }
  // publish this project's pictures: the fresh ones, else the last good ones (a failed draw keeps yesterday's)
  const src = existsSync(`${cached}/index.json`) ? cached : readdirSync(cacheDir).filter(mine(p.slug)).map((f) => `${cacheDir}/${f}`).find((f) => existsSync(`${f}/index.json`));
  if (!src) continue;
  const meta = JSON.parse(readFileSync(`${src}/index.json`, 'utf8'));
  for (const [key, m] of Object.entries(meta)) { copyFileSync(`${src}/${m.file}`, `${outDir}/${m.file}`); index[key] = m; }
  // the projects list's picture: the plan alone with white streets (both parts of a project sold in parts), from the picture above
  const parts = Object.values(meta).filter((m) => m.cut && m.ppu), first = meta[p.slug]; if (!parts.length || !first || !first.mpp) continue;
  const cdir = `${cacheDir}/cut-${p.slug}-${sha(cutCode + (PAINTED.has(p.slug) ? p.map.bgRaw || p.map.bg : parts.map((m) => m.file).join('|')) + first.mpp)}`;
  if (!existsSync(`${cdir}/plan.json`)) {
    try {
      await openPage();
      const got = await pg.evaluate(async ([ps, mpp, raw]) => {
        if (raw) { const P = await window.MP.loadPlan(raw.slug, raw.map); if (!P || !P.img) throw new Error('no picture'); const c = window.MP.planCut([{ img: window.MP.paintedPlots(P.img), x: 0, y: 0, w: raw.map.w, h: raw.map.h }], mpp, 800); return c && { b64: c.cv.toDataURL('image/webp', 0.9).split(',')[1], box: c.box, w: c.cv.width, h: c.cv.height }; }
        const im = []; for (const x of ps) { const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error('picture')); i.src = x.src; }); im.push({ img: i, x: x.box[0], y: x.box[1], w: x.box[2] - x.box[0], h: x.box[3] - x.box[1] }); }
        const c = window.MP.planCut(im, mpp, 800); return c && { b64: c.cv.toDataURL('image/webp', 0.9).split(',')[1], box: c.box, w: c.cv.width, h: c.cv.height };
      }, [parts.map((m) => ({ src: `data:image/webp;base64,${readFileSync(`${src}/${m.file}`).toString('base64')}`, box: m.box || [0, 0, m.w / m.ppu, m.h / m.ppu] })), first.mpp, PAINTED.has(p.slug) ? { slug: p.slug, map: p.map } : null]);
      readdirSync(cacheDir).filter(mine('cut-' + p.slug)).forEach((f) => rmSync(`${cacheDir}/${f}`, { recursive: true, force: true }));
      mkdirSync(cdir, { recursive: true });
      let plan = null;   // null: too little is drawn — the website's picture is shown
      if (got && Math.max(got.w, got.h) > 200) { const buf = Buffer.from(got.b64, 'base64'), file = `${p.slug}-plan.${sha(buf)}.webp`; writeFileSync(`${cdir}/${file}`, buf); plan = { file, box: got.box.map((v) => Math.round(v * 10) / 10), mid: [p.map.w / 2, p.map.h / 2] }; console.log(`${p.slug} plan: ${got.w}×${got.h} ${Math.round(buf.length / 1024)} KB`); }
      writeFileSync(`${cdir}/plan.json`, JSON.stringify(plan)); made++;
    } catch (e) { console.log(`::warning::plan picture ${p.slug}: ${String(e.message).slice(0, 300)}`); }
  }
  const cd = existsSync(`${cdir}/plan.json`) ? cdir : readdirSync(cacheDir).filter(mine('cut-' + p.slug)).map((f) => `${cacheDir}/${f}`).find((f) => existsSync(`${f}/plan.json`));   // could not be drawn this time: the last one
  if (cd) { const plan = JSON.parse(readFileSync(`${cd}/plan.json`, 'utf8')); if (plan) { copyFileSync(`${cd}/${plan.file}`, `${outDir}/${plan.file}`); index[p.slug] = { ...first, plan }; } }
}
if (browser) await browser.close();
writeFileSync(`${outDir}/index.json`, JSON.stringify(index));
writeFileSync(`${cacheDir}/.changed`, made ? '1' : '0');
console.log(`map pictures: ${Object.keys(index).length} published, ${made} project(s) redrawn`);
