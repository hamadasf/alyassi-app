// «عروض الأراضي من الزوار»: a visitor's «بيع أرضك» form, for the management and the managers (مدير) only — at the top of
// «المزيد», in «المحادثات», in «آخر التحديثات» (and its bell), and on its own page, each with call and WhatsApp.
import { api, session } from './owner.js';

let H = null;
export function initOffers(h) { H = h; }
export const isBoss = () => { const u = session.user(); return !!(u && (u.admin || u.role === 'mgr')); };
let C = { items: [], seen: 0 };
const subs = new Set();
export const onOffers = (f) => subs.add(f);
export async function loadOffers(extra = {}) {
  if (!isBoss()) { C = { items: [], seen: 0 }; return C; }
  try { const j = await api('offers', extra); C = { items: j.items || [], seen: j.seen || 0 }; subs.forEach((f) => { try { f(); } catch { /* a view gone */ } }); } catch { /* offline */ }
  return C;
}
export const offers = () => C.items;
export const offersOpen = () => C.items.filter((x) => !x.done).length;
export const offersUnseen = () => C.items.filter((x) => x.t > C.seen).length;

const waUrl = (ph) => { let d = String(ph).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '971' + d.slice(1); if (/^5\d{8}$/.test(d)) d = '971' + d; return 'https://wa.me/' + d + '?text=' + encodeURIComponent('مرحباً، معك عمر الياسي للعقارات بخصوص الأرض التي عرضتها علينا في التطبيق.'); };
const num = (v) => Number(v || 0).toLocaleString('en-US');
export const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'الآن' : m < 60 ? `قبل ${m} د` : m < 1440 ? `قبل ${Math.round(m / 60)} س` : new Date(t).toLocaleDateString('ar-AE', { day: 'numeric', month: 'short' }); };
const what = (x) => [x.ptype, x.use].filter(Boolean).join(' · ') || 'أرض';
const where = (x) => [x.region, x.city].filter(Boolean).join('، ');

/** one offer, full: who, what, where, size, price, note, photos — and call / WhatsApp / handled */
export function offerCard(x) {
  const { esc, I } = H;
  const facts = [['النوع', what(x)], ['المكان', where(x)], ['المساحة', x.ft ? num(x.ft) + ' قدم²' : ''], ['السعر المطلوب', x.price ? num(x.price) + ' د.إ' : '']].filter((f) => f[1]);
  return `<div class="vofr${x.done ? ' done' : ''}">
    <div class="vo-h"><span class="vo-tag">${I.tag || ''} أرض معروضة من زائر</span><time>${ago(x.t)}</time></div>
    <div class="vo-who"><b class="notr">${esc(x.who || '')}</b><a href="tel:${esc(x.phone)}" dir="ltr">${esc(x.phone)}</a></div>
    ${facts.length ? `<div class="vo-f">${facts.map((f) => `<div><span>${f[0]}</span><b class="notr">${esc(f[1])}</b></div>`).join('')}</div>` : ''}
    ${x.msg ? `<p class="vo-m notr">${esc(x.msg)}</p>` : ''}
    ${(x.photos || []).length ? `<div class="vo-ph">${x.photos.map((u) => `<a href="${esc(u)}" data-ext><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
    <div class="vo-a"><a class="btn call" href="tel:${esc(x.phone)}">${I.phone} اتصال</a><a class="btn wa" href="${esc(waUrl(x.phone))}" data-ext>${I.wa} واتساب</a>
      ${x.done ? `<i class="pill ok">✓ تم التواصل${x.doneBy ? ' · ' + esc(x.doneBy) : ''}</i>` : `<button class="btn ghost" data-vodone="${x.t}">✓ تم التواصل</button>`}</div>
  </div>`;
}
/** a short line (chats / home): name, what, where, time */
export function offerLine(x) {
  const { esc, I } = H;
  return `<button class="vo-line${x.done ? '' : ' new'}" data-voffers><span class="vo-ic">${I.tag || '🏷️'}</span>
    <div><b class="notr">${esc(x.who || '')} <small dir="ltr">${esc(x.phone)}</small></b><span class="notr">${esc([what(x), where(x), x.price ? num(x.price) + ' د.إ' : ''].filter(Boolean).join(' · '))}</span></div>
    <time>${ago(x.t)}</time></button>`;
}
/** the block for «المزيد» and «المحادثات»: the newest open offers */
export function offersBlock(n = 3) {
  if (!isBoss() || !C.items.length) return '';
  const open = C.items.filter((x) => !x.done), list = (open.length ? open : C.items).slice(0, n);
  return `<div class="vo-blk"><div class="vo-bh"><b>${H.I.tag || ''} عروض أراضٍ من الزوار</b>${open.length ? `<em>${open.length} بانتظار التواصل</em>` : ''}<button data-voffers>عرض الكل ‹</button></div>
    ${list.map(offerLine).join('')}</div>`;
}
export function offersPage() {
  return `<div class="pad vofrs" id="vofrs">${C.items.length ? C.items.map(offerCard).join('') : '<div class="cempty">لا توجد عروض من الزوار بعد</div>'}</div>`;
}
export function initOffersPage(pg) {
  const box = pg.querySelector('#vofrs');
  const draw = () => { box.innerHTML = C.items.length ? C.items.map(offerCard).join('') : '<div class="cempty">لا توجد عروض من الزوار بعد</div>'; };
  loadOffers({ seen: '1' }).then(draw);
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-vodone]'); if (!b) return;
    e.stopPropagation(); b.disabled = true;
    await loadOffers({ done: b.dataset.vodone }); draw(); H.toast('تم ✓');
  });
}
