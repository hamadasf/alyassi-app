// The projects list's plan pictures (made by the website's build, web/mapimg) put inside the phone app, so the cards show
// them at once — without waiting for the network, nor for GitHub's copies around the world to catch up after a change.
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
const P = 'https://hamadasf.github.io/alyassi-app/mapimg/', dir = 'www/covers';
const get = async (u) => { for (let i = 0; ; i++) { try { const r = await fetch(u); if (!r.ok) throw new Error(r.status + ' ' + u); return r; } catch (e) { if (i > 3) throw e; await new Promise((k) => setTimeout(k, 3000 * (i + 1))); } } };
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
try {
  const j = await (await get(P + 'index.json?t=' + Date.now())).json(), out = {}; let kb = 0;
  for (const [k, v] of Object.entries(j)) {
    if (!v || !v.cut || !v.plan) continue;
    const b = Buffer.from(await (await get(P + v.plan.file)).arrayBuffer()); writeFileSync(`${dir}/${v.plan.file}`, b); kb += b.length / 1024;
    out[k] = { file: v.file, mpp: v.mpp || 0, plan: v.plan };
  }
  writeFileSync(`${dir}/index.json`, JSON.stringify(out)); console.log(`project pictures in the app: ${Object.keys(out).length}, ${Math.round(kb)} KB`);
} catch (e) { console.log(`::warning::project pictures not bundled (${e.message}) — the app will fetch them`); rmSync(dir, { recursive: true, force: true }); }
