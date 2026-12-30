// «عروض الأراضي من الزوار»: a visitor's «بيع أرضك» form, for the management and the managers (مدير) only — a closed row in
// «المحادثات», a tile in «لوحة العمل», in «آخر التحديثات» (and its bell), and on its own page, each with call and WhatsApp.
import { api, session } from './owner.js';

let H = null;
export function initOffers(h) { H = h; }
export const isBoss = () => { const u = session.user(); return !!(u && (u.admin || u.role === 'mgr')); };
let C = { items: [], done: [] };
const subs = new Set();
export const onOffers = (f) => subs.add(f);
export async function loadOffers(extra = {}) {
  if (!isBoss()) { C = { items: [], done: [] }; return C; }
  try { const j = await api('offers', extra); C = { items: (j.items || []).filter((x) => !x.done), done: j.done || [] }; subs.forEach((f) => { try { f(); } catch { /* a view gone */ } }); } catch { /* offline */ }
  return C;
}
export const offers = () => C.items;
export const offersOpen = () => C.items.filter((x) => !x.done).length;
/** not opened yet by this member — the number on «المحادثات» and on the bell */
export const offersUnread = () => C.items.filter((x) => !x.read).length;
export const offersUnseen = offersUnread;
export const readOffer = (t) => { const x = C.items.find((i) => String(i.t) === String(t)); if (x && !x.read) { x.read = true; subs.forEach((f) => { try { f(); } catch { /* */ } }); loadOffers({ read: String(t) }); } };

const waUrl = (ph) => { let d = String(ph).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '971' + d.slice(1); if (/^5\d{8}$/.test(d)) d = '971' + d; return 'https://wa.me/' + d + '?text=' + encodeURIComponent('مرحباً، معك عمر الياسي للعقارات بخصوص الأرض التي عرضتها علينا في التطبيق.'); };
const num = (v) => Number(v || 0).toLocaleString('en-US');
const local = (ph) => { let d = String(ph || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('971')) d = '0' + d.slice(3); return d.replace(/^(\d{3})(\d{3})(\d+)$/, '$1 $2 $3'); };
export const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'الآن' : m < 60 ? `قبل ${m} د` : m < 1440 ? `قبل ${Math.round(m / 60)} س` : new Date(t).toLocaleDateString('ar-AE', { day: 'numeric', month: 'short' }); };
const what = (x) => [x.ptype, x.use].filter(Boolean).join(' · ') || 'أرض';
const where = (x) => [x.region, x.city].filter((v, i, a) => v && a.indexOf(v) === i && !(i && a[0] && String(a[0]).includes(v))).join('، ');
const initial = (n) => String(n || '؟').trim().charAt(0).toUpperCase();

/** one offer, full: who, what, where, size, price, note, photos — and call / WhatsApp / handled */
export function offerCard(x) {
  const { esc, I } = H;
  const facts = [['النوع', what(x)], ['المكان', where(x)], ['المساحة', x.ft ? num(x.ft) + ' قدم²' : ''], ['السعر المطلوب', x.price ? num(x.price) + ' د.إ' : '']].filter((f) => f[1]);
  return `<div class="vofr${x.done ? ' done' : ''}${x.read ? '' : ' unread'}" id="vo-${x.t}" data-voread="${x.t}">
    <div class="vo-h"><span class="vo-av">${esc(initial(x.who))}</span>
      <div class="vo-who"><b class="notr">${esc(x.who || '')}</b><span dir="ltr">${esc(local(x.phone))}</span></div>
      <div class="vo-tm">${x.read ? '' : '<i class="vo-dot"></i>'}<time>${ago(x.t)}</time></div></div>
    ${facts.length ? `<div class="vo-f">${facts.map((f) => `<div><span>${f[0]}</span><b class="notr">${esc(f[1])}</b></div>`).join('')}</div>` : ''}
    ${x.msg ? `<p class="vo-m notr">${esc(x.msg)}</p>` : ''}
    ${(x.photos || []).length ? `<div class="vo-ph">${x.photos.map((u) => `<a href="${esc(u)}" data-ext><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
    <div class="vo-a"><a class="btn call" href="tel:${esc(x.phone)}">${I.phone} اتصال</a><a class="btn wa" href="${esc(waUrl(x.phone))}" data-ext>${I.wa} واتساب</a></div>
    ${x.done ? `<div class="vo-done">✓ تم التواصل${x.doneBy ? ' · ' + esc(x.doneBy) : ''}</div>` : `<button class="vo-mark" data-vodone="${x.t}">✓ تحديد «تم التواصل»</button>`}
  </div>`;
}
/** a short line (chats): initial, name, what · where, time and an unread dot */
export function offerLine(x) {
  const { esc } = H;
  return `<button class="vo-line${x.read ? '' : ' unread'}" data-voffers="${x.t}"><span class="vo-av">${esc(initial(x.who))}</span>
    <div class="vo-lt"><div class="vo-l1"><b class="notr">${esc(x.who || '')}</b><time>${ago(x.t)}</time></div>
      <div class="vo-l2"><span class="notr">${esc([what(x), where(x), x.price ? num(x.price) + ' د.إ' : ''].filter(Boolean).join(' · '))}</span>${x.read ? '' : '<i class="vo-dot"></i>'}</div></div></button>`;
}
/** «المحادثات»: one closed row (how many, how many unread); «إظهار» opens the newest offers under it, the unread first */
let shown = false;
const count = (n) => (n === 1 ? 'عرض واحد' : n === 2 ? 'عرضان' : n <= 10 ? `${n} عروض` : `${n} عرضاً`);
export function offersBlock(n = 3) {
  if (!isBoss() || !C.items.length) return '';
  const un = offersUnread(), list = [...C.items].sort((a, b) => (a.read - b.read) || (b.t - a.t)).slice(0, n);
  return `<section class="vo-blk${shown ? ' open' : ''}">
    <button class="vo-bh" data-votoggle aria-expanded="${shown}"><span class="vo-bic">${H.I.tag || ''}</span>
      <span class="vo-bt"><b>عروض الزوار</b><small>${count(C.items.length)}${un ? ` · ${un} غير مقروء` : ''}</small></span>
      ${un ? `<em>${un}</em>` : ''}<span class="vo-tg"><i class="vo-s">إظهار</i><i class="vo-h2">إخفاء</i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></button>
    <div class="vo-more"><div class="vo-list">${list.map(offerLine).join('')}</div>
      <button class="vo-all" data-voffers>عرض الكل (${C.items.length})</button></div></section>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-votoggle]'); if (!b) return;
  shown = !shown; const s = b.closest('.vo-blk'); s.classList.toggle('open', shown); b.setAttribute('aria-expanded', String(shown));
});
export function offersPage() {
  return `<div class="pad vofrs"><div class="vo-top" id="voTop"></div><div id="vofrs" class="vo-cards"></div></div>`;
}
export function initOffersPage(pg, focus) {
  const box = pg.querySelector('#vofrs'), top = pg.querySelector('#voTop');
  let old = false;   // «تم التواصل معهم»: closed until asked for
  const draw = () => {
    const un = offersUnread();
    top.innerHTML = C.items.length ? `<span>${C.items.length} عرض${un ? ` · <b>${un} غير مقروء</b>` : ''}</span>${un ? '<button class="vo-rall" data-voall>تحديد الكل كمقروء</button>' : ''}` : '';
    box.innerHTML = C.items.length ? C.items.map(offerCard).join('') : '<div class="cempty">لا توجد عروض جديدة من الزوار</div>';
    if (C.done.length) box.innerHTML += `<button class="vo-all vo-old" data-voold>${old ? 'إخفاء' : 'عرض'} ما تم التواصل معه (${C.done.length})</button>${old ? C.done.map(offerCard).join('') : ''}`;
  };
  draw();
  loadOffers(focus ? { read: String(focus) } : {}).then(() => { draw(); if (focus) { const el = pg.querySelector('#vo-' + focus); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('focus'); } } });
  pg.addEventListener('click', async (e) => {
    if (e.target.closest('[data-voall]')) { e.stopPropagation(); C.items.forEach((x) => { x.read = true; }); draw(); await loadOffers({ readall: '1' }); draw(); H.toast('تم تحديد الكل كمقروء ✓'); return; }
    if (e.target.closest('[data-voold]')) { e.stopPropagation(); old = !old; draw(); return; }
    const b = e.target.closest('[data-vodone]');
    if (b) { e.stopPropagation(); b.disabled = true; await loadOffers({ done: b.dataset.vodone, read: b.dataset.vodone }); draw(); H.toast('تم التواصل ✓ — أُزيل من القائمة'); return; }
    const c = e.target.closest('[data-voread]');
    if (c && c.classList.contains('unread')) { readOffer(c.dataset.voread); c.classList.remove('unread'); const d = c.querySelector('.vo-dot'); if (d) d.remove(); }
  });
  subs.add(() => { if (pg.isConnected) { /* the list changed elsewhere */ } });
}
