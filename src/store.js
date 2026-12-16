// Room in the phone's storage. The data caches (projects, plans, plots…) can fill it — iPhone allows ~5 MB — and then
// nothing else can be written: not even the sign-in, which made signing in return to the form. These free room by
// dropping the largest caches (they are simply fetched again).
const isCache = (v) => typeof v === 'string' && v.startsWith('{"t":');
export function freeRoom(need = 0, keep = '') {
  const items = [];
  try {
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || k === keep) continue; const v = localStorage.getItem(k); if (isCache(v)) items.push([k, v.length]); }
  } catch { return; }
  items.sort((a, b) => b[1] - a[1]);
  let freed = 0;
  for (const [k, n] of items) { try { localStorage.removeItem(k); } catch { /* ignore */ } freed += n; if (need && freed > need * 2 + 200000) break; }
}
/** setItem that makes room once when the storage is full */
export function lsPut(k, v) {
  try { localStorage.setItem(k, v); return true; } catch { /* full */ }
  freeRoom(v.length, k);
  try { localStorage.setItem(k, v); return true; } catch { return false; }
}
