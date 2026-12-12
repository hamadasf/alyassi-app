// The projects-map plan pictures as large PNG files, one per plan (مزيرعة A / B apart), for download:
// node scripts/plans-png.mjs web/data.json out-dir [longest side, default 7000]
import { chromium } from 'playwright-core';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

const [dataFile = 'web/data.json', outDir = 'plans-png', maxArg = '7000'] = process.argv.slice(2);
const MAX = +maxArg || 7000, ORIGIN = 'https://hamadasf.github.io/alyassi-app/';
mkdirSync(outDir, { recursive: true });
const { projects } = JSON.parse(readFileSync(dataFile, 'utf8'));
const OFF = new Set(['basateen-al-belaida']);   // kept out of the app for now
const exe = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].map((c) => { try { return execSync(`which ${c}`).toString().trim(); } catch { return ''; } }).find(Boolean);
await build({ stdin: { contents: "import { planPicture, mapItems } from './src/projmap.js'; window.MP = { planPicture, mapItems };", resolveDir: process.cwd() },
  bundle: true, format: 'iife', outfile: '.plpng/bundle.js', logLevel: 'error', define: { __VERSION__: '"ci"', __SNAPSHOT__: 'false' } });
const page = '<!doctype html><meta charset="utf-8"><style>@font-face { font-family: Tajawal; font-weight: 700; src: url(fonts/tajawal-arabic-700.woff2); }</style><body><script src="mp-bundle.js"></script></body>';
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const pg = await browser.newPage({ viewport: { width: 400, height: 300 } });
pg.on('pageerror', (e) => console.log(`page error: ${String(e.message).slice(0, 200)}`));
await pg.route(ORIGIN + '**', (r) => {
  const path = r.request().url().slice(ORIGIN.length).split('?')[0];
  if (path === 'mp-render.html') return r.fulfill({ contentType: 'text/html', body: page });
  if (path === 'mp-bundle.js') return r.fulfill({ contentType: 'application/javascript', body: readFileSync('.plpng/bundle.js') });
  if ((path.startsWith('fonts/') || path.startsWith('outlines/')) && existsSync('web/' + path)) return r.fulfill({ body: readFileSync('web/' + path) });
  return r.fulfill({ status: 404, body: '' });
});
await pg.goto(ORIGIN + 'mp-render.html');
await pg.evaluate(() => document.fonts.load('700 20px Tajawal', 'قطعة 0123')).catch(() => {});
const names = [];
for (const p of projects) {
  if (!p.map || OFF.has(p.slug)) continue;
  try {
    const out = await pg.evaluate(async ([p, max]) => {
      const res = [];
      for (const it of window.MP.mapItems([p])) {
        const r = await window.MP.planPicture(it, max);
        const im = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = r.src; });
        const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0);
        res.push({ key: it.key, name: it.name || p.name, b64: cv.toDataURL('image/png').split(',')[1], w: cv.width, h: cv.height });
      }
      return res;
    }, [p, MAX]);
    for (const x of out) {
      const file = `${x.key}.png`; writeFileSync(`${outDir}/${file}`, Buffer.from(x.b64, 'base64'));
      names.push(`${file}\t${x.name}\t${x.w}x${x.h}`); console.log(`${x.name} → ${file} ${x.w}×${x.h}`);
    }
  } catch (e) { console.log(`::warning::${p.slug}: ${String(e.message).slice(0, 300)}`); }
}
await browser.close();
writeFileSync(`${outDir}/names.txt`, names.join('\n') + '\n');
