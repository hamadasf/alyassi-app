// The projects' cards, as in the approved design: the plan with white streets and a white edge, on a dark navy street map
// whose main roads are thin gold lines. planCut() is run once by the build (scripts/map-images.mjs) for each project;
// drawRoads() paints the map on the phone, exactly under the plan (same middle, turn and scale as «خريطة المشاريع»).

/** squared distance to the nearest set pixel (Felzenszwalb) */
function edt(set, w, h) {
  const INF = 1e12, f = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n);
  for (let i = 0; i < f.length; i++) f[i] = set[i] ? 0 : INF;
  const line = (at, step, len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      const fq = f[at + q * step]; let s;
      do { const p = v[k]; s = ((fq + q * q) - (f[at + p * step] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[at + v[k] * step]; }
    for (let q = 0; q < len; q++) f[at + q * step] = d[q];
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  return f;
}

/** a plan known by its picture alone (طرح المروان: plots painted on a satellite photo): its painted plots, everything else see-through */
export function paintedPlots(img) {
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth || img.width; cv.height = img.naturalHeight || img.height;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const I = c.getImageData(0, 0, cv.width, cv.height), d = I.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0;
    const paint = hi > 135 && sat > 0.42 && (r === hi || b > g * 1.2);   // yellow, orange, red, purple — not sand, nor trees
    d[i + 3] = paint ? 255 : 0;
  }
  c.putImageData(I, 0, 0); return cv;
}

/** parts: [{ img, x, y, w, h }] in plan units → { cv, box } : the plan alone, its streets filled white, a white edge, nothing stray around it.
 *  mpu: metres per plan unit; box: what the picture covers, in plan units */
export function planCut(parts, mpu, side = 900) {
  const X0 = Math.min(...parts.map((p) => p.x)), Y0 = Math.min(...parts.map((p) => p.y)), X1 = Math.max(...parts.map((p) => p.x + p.w)), Y1 = Math.max(...parts.map((p) => p.y + p.h));
  const s = side / Math.max(X1 - X0, Y1 - Y0), r = Math.max(7, Math.min(40, 52 * s / mpu)), M = Math.ceil(r) + 6, W = Math.ceil((X1 - X0) * s) + 2 * M, H = Math.ceil((Y1 - Y0) * s) + 2 * M;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const a = mk(), ax = a.getContext('2d', { willReadFrequently: true }); ax.imageSmoothingQuality = 'high';
  for (const p of parts) {   // halved step by step: thin lines and plots stay clean when made this small
    let im = p.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; const tw = p.w * s, th = p.h * s;
    while (iw > tw * 2) { const c = document.createElement('canvas'); c.width = iw >> 1; c.height = ih >> 1; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); im = c; iw = c.width; ih = c.height; }
    ax.drawImage(im, M + (p.x - X0) * s, M + (p.y - Y0) * s, tw, th);
  }
  const px = ax.getImageData(0, 0, W, H), D = px.data, N = W * H;
  // the plots: solid and coloured — not the thin drawing lines and the road names around them
  const solid = new Uint8Array(N); for (let i = 0; i < N; i++) solid[i] = D[i * 4 + 3] > 200 && Math.max(D[i * 4], D[i * 4 + 1], D[i * 4 + 2]) > 70 ? 1 : 0;
  const hole = new Uint8Array(N); for (let i = 0; i < N; i++) hole[i] = solid[i] ? 0 : 1;
  const e1 = edt(hole, W, H), core = new Uint8Array(N); for (let i = 0; i < N; i++) core[i] = e1[i] > 4 ? 1 : 0;   // at least ~4 px across
  const d0 = edt(core, W, H);
  const r2 = (r + 2) * (r + 2);   // r: streets up to ~100 m between plots are the project's own
  const out = new Uint8Array(N); for (let i = 0; i < N; i++) out[i] = d0[i] <= r2 ? 0 : 1;
  const d1 = edt(out, W, H);
  // closed = farther than r from the outside; the edge is softened over one pixel
  const wx = mk(), wc = wx.getContext('2d'), wi = wc.createImageData(W, H), w = wi.data, edge = r - 3;
  const K = new Float32Array(N), seen = new Uint8Array(N), st = [];
  for (let i = 0; i < N; i++) K[i] = Math.max(0, Math.min(1, Math.sqrt(d1[i]) - edge));   // 0 outside … 1 inside
  const push = (i) => { if (!seen[i] && K[i] < 1) { seen[i] = 1; st.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); } for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (st.length) { const i = st.pop(), x = i % W; if (x) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < N - W) push(i + W); }
  for (let i = 0; i < N; i++) {
    const k = seen[i] ? K[i] : 1;   // a gap closed in by the project (a garden drawn by its outline only) is part of it
    w[i * 4] = 246; w[i * 4 + 1] = 250; w[i * 4 + 2] = 252; w[i * 4 + 3] = Math.round(k * 255);
    if (k < 1) D[i * 4 + 3] = Math.round(D[i * 4 + 3] * k);
  }
  wc.putImageData(wi, 0, 0); ax.putImageData(px, 0, 0); wc.drawImage(a, 0, 0);
  // cut to what is left
  let l = W, t = H, rr = 0, b = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (w[(y * W + x) * 4 + 3] > 8) { if (x < l) l = x; if (x > rr) rr = x; if (y < t) t = y; if (y > b) b = y; }
  if (rr <= l || b <= t) return null;
  const cv = document.createElement('canvas'); cv.width = rr - l + 1; cv.height = b - t + 1; cv.getContext('2d').drawImage(wx, -l, -t);
  return { cv, box: [X0 + (l - M) / s, Y0 + (t - M) / s, X0 + (rr + 1 - M) / s, Y0 + (b + 1 - M) / s] };
}

const TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/';
const tile = (z, x, y) => new Promise((ok) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = `${TILE}${z}/${y}/${x}`; });
/** cv: the canvas; g: [lat, lng, rot, k, sx, sy] of the plan's middle; mPerPx: metres per canvas pixel; (X, Y): where that middle falls */
export async function drawRoads(cv, g, mPerPx, X, Y) {
  const W = cv.width, H = cv.height, [lat, lng] = g, rot = (+g[2] || 0) * Math.PI / 180, sx = +g[4] || 1, sy = +g[5] || 1;
  const eq = 40075016.686 * Math.cos(lat * Math.PI / 180) / 256;
  const z = Math.max(9, Math.min(14, Math.round(Math.log2(eq / mPerPx)))), S = eq / 2 ** z / mPerPx;   // this map has no street names up to 14
  const n = 2 ** z, sn = Math.sin(lat * Math.PI / 180), fx = (lng + 180) / 360 * n, fy = (0.5 - Math.log((1 + sn) / (1 - sn)) / (4 * Math.PI)) * n;
  const R = Math.hypot(Math.max(X, W - X), Math.max(Y, H - Y)) / (256 * S) / Math.min(Math.abs(sx), Math.abs(sy), 1);
  const jobs = [];
  for (let y = Math.floor(fy - R); y <= Math.floor(fy + R); y++) for (let x = Math.floor(fx - R); x <= Math.floor(fx + R); x++) jobs.push(tile(z, x, y).then((im) => im && [im, x, y]));
  const T = (await Promise.all(jobs)).filter(Boolean); if (!T.length) return false;
  // the tiles side by side first (no seams once turned), then turned under the plan
  const x0 = Math.min(...T.map((t) => t[1])), y0 = Math.min(...T.map((t) => t[2])), x1 = Math.max(...T.map((t) => t[1])), y1 = Math.max(...T.map((t) => t[2]));
  const m = document.createElement('canvas'); m.width = (x1 - x0 + 1) * 256; m.height = (y1 - y0 + 1) * 256; const mx = m.getContext('2d'); for (const [im, x, y] of T) mx.drawImage(im, (x - x0) * 256, (y - y0) * 256);
  const c = cv.getContext('2d', { willReadFrequently: true }); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgb(71,71,73)'; c.fillRect(0, 0, W, H);
  c.imageSmoothingQuality = 'high'; c.translate(X, Y); c.scale(1 / sx, 1 / sy); c.rotate(-rot); c.scale(S, S); c.drawImage(m, -(fx - x0) * 256, -(fy - y0) * 256); c.setTransform(1, 0, 0, 1, 0, 0);
  const I = c.getImageData(0, 0, W, H), d = I.data;
  // the border between two emirates (a black line) and the names written along it: left out with all that is beside it
  { const dark = new Uint8Array(W * H); let k = 0; for (let i = 0; i < dark.length; i++) if (d[i * 4] < 58) { dark[i] = 1; k++; }
    if (k > 60) { const D = edt(dark, W, H), lim = (26 * S) ** 2; for (let i = 0; i < dark.length; i++) if (D[i] < lim) d[i * 4] = 71; } }
  // other names are small separate marks; roads run on: small marks are left out
  const big = new Uint8Array(W * H), min = Math.max(24, W * 0.13), stack = [];
  for (let i = 0; i < big.length; i++) {
    if (big[i] || d[i * 4] < 80) continue;
    const list = [i]; big[i] = 1; stack.push(i); let l = W, r = 0, t = H, b = 0;
    while (stack.length) {
      const q = stack.pop(), x = q % W, y = q / W | 0; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
      for (const o of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, y ? q - W : -1, y < H - 1 ? q + W : -1]) if (o >= 0 && !big[o] && d[o * 4] >= 80) { big[o] = 1; stack.push(o); list.push(o); }
    }
    if (Math.hypot(r - l, b - t) < min) for (const q of list) big[q] = 2;
  }
  // the map's greys → navy ground, faint blue streets, gold main roads (a wide road: two gold lines)
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const v = big[p] === 2 ? 0 : d[i] - 71, y = (p / W | 0) / H, x = (p % W) / W, glow = 1 - Math.min(1, Math.hypot(x - 0.55, y - 0.4) * 1.25);
    let r = 5 + 8 * glow, q = 22 + 24 * glow, b = 42 + 32 * glow;
    const minor = Math.max(0, Math.min(1, (v - 3) / 7)) * 0.32, major = Math.max(0, Math.min(1, (v - 11) / 7)), core = Math.max(0, Math.min(1, (v - 22) / 6));
    r += (120 - r) * minor; q += (160 - q) * minor; b += (195 - b) * minor;
    const gold = major * (1 - 0.82 * core); r += (222 - r) * gold; q += (168 - q) * gold; b += (74 - b) * gold;
    d[i] = r; d[i + 1] = q; d[i + 2] = b; d[i + 3] = 255;
  }
  c.putImageData(I, 0, 0); return true;
}
