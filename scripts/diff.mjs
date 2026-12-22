// Compares the new website snapshot with the previous one and records price / status changes.
// usage: node scripts/diff.mjs <prev data.json> <new data.json> <prev changes.json> <out changes.json> <out new-changes.json>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const [prevPath, nextPath, prevChangesPath, outPath, newOutPath] = process.argv.slice(2);
const read = (p, d) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d; } catch { return d; } };
const prev = read(prevPath, null);
const next = read(nextPath, null);
const history = read(prevChangesPath, { items: [] });
const now = Date.now();
const fresh = [];

if (prev && next && prev.projects?.length && next.projects?.length) {
  const map = (d) => new Map(d.projects.flatMap((p) => p.lands).map((l) => [l.id, l]));
  const before = map(prev);
  const prevProjects = new Set(prev.projects.filter((p) => p.lands.length).map((p) => p.slug));   // one that had no lands before: its whole list coming in is not news
  for (const l of map(next).values()) {
    const o = before.get(l.id);
    const base = { t: now, id: l.id, n: l.n, project: l.project, projectName: l.projectName };
    if (!o) {
      // a plot newly offered in a project we already knew (not a whole new project on first run)
      if (prevProjects.has(l.project) && l.status === 'av') fresh.push({ ...base, kind: 'new', to: l.total || 0 });
      continue;
    }
    if (o.status !== l.status) fresh.push({ ...base, kind: 'status', from: o.status, to: l.status });
    if ((o.total || 0) !== (l.total || 0) && l.status !== 'sold') fresh.push({ ...base, kind: 'price', from: o.total || 0, to: l.total || 0 });
  }
}

// a project's whole list recorded as «new» at once (it had dropped out of the data for a few minutes): not new lands, taken out of the history
const batch = {}; for (const x of history.items || []) if (x.kind === 'new') { const k = x.t + x.project; batch[k] = (batch[k] || 0) + 1; }
const avail = Object.fromEntries(((next && next.projects) || []).map((p) => [p.slug, p.available || 0]));
const false_ = (x) => x.kind === 'new' && batch[x.t + x.project] >= 5 && batch[x.t + x.project] >= 0.8 * (avail[x.project] || 0);
const items = [...fresh, ...(history.items || []).filter((x) => !false_(x))].filter((x) => now - x.t < 30 * 24 * 3600e3).slice(0, 300);
writeFileSync(outPath, JSON.stringify({ at: now, items }));
writeFileSync(newOutPath, JSON.stringify(fresh));
console.log(`changes: ${fresh.length} new, ${items.length} kept`);
