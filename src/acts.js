// A line of the activity («نشاطاته», «نشاط الفريق», «سجل العمليات») opens what it is about: the plot, the member's ad,
// the design that was made, or the account.
import { api, can } from './owner.js';

let H = null;
export function initActs(h) { H = h; }
const isDesign = (r) => /^[a-z0-9-]+:[\w-]+\|/.test(r || '');
export const refAttr = (e, esc) => (e.r && e.r.includes(':') ? ` data-ref="${esc(e.r)}" data-ru="${+e.u || 0}" data-rt="${+e.t || 0}" role="button" tabindex="0"` : '');
const seen = new Map();   // ads opened from the activity that are not in the public list
export const seenAd = (id) => seen.get(String(id));

export async function openRef(ds) {
  const r = ds.ref;
  if (isDesign(r)) { H.pushPage('dsgn', [ds.ru, ds.rt, r].join('~')); return; }
  if (r.startsWith('user:')) { H.pushPage('auser', r.slice(5)); return; }
  if (r.startsWith('land:')) {
    const id = r.slice(5); if (H.isPublicAd(id)) { H.pushPage('oland', id); return; }
    try { seen.set(id, (await api('act_land', { id })).item); H.pushPage('oland', id); } catch (e) { H.toast(e.message); }
    return;
  }
  if (H.findLand(r)) { H.pushPage('land', r); return; }
  const slug = r.split(':')[0];
  if (H.hasProject(slug)) { H.toast(`القطعة ${r.split(':')[1]} لم تعد معروضة — هذا مشروعها`); H.pushPage('project', slug); } else H.toast('هذه الأرض لم تعد موجودة في التطبيق');
}

/* ---------- the design ---------- */
export const designPage = () => '<div class="pad dsv"><div class="ss-state"><i class="spin"></i><span>جارِ فتح التصميم…</span></div></div>';
export async function initDesignPage(pg, key) {
  const { esc } = H, box = pg.querySelector('.dsv'), [user, t, r] = key.split('~'), [id, theme] = r.split('|'), l = H.findLand(id);
  const show = (src, note) => {
    box.innerHTML = `${src ? `<img class="dsv-i" src="${esc(src)}" alt="التصميم">` : ''}${note ? `<p class="muted">${note}</p>` : ''}
      <div class="dsv-b">${l ? `<button class="btn primary" data-land="${esc(id)}">عرض الأرض</button>` : ''}${l && can('design') ? '<button class="btn ghost" data-dsopen>فتح في أداة التصميم</button>' : ''}</div>`;
    const b = box.querySelector('[data-dsopen]'); if (b) b.onclick = () => H.openDesign(id, theme);
  };
  try {
    const j = await api('act_design', { user, t, r });
    if (j.img) { show(j.img, ''); return; }
    const url = l ? await H.renderDesign(l, theme, j.v) : ''; if (!pg.isConnected) return;
    show(url, !url ? 'تعذّر عرض هذا التصميم.' : j.v ? 'هذه آخر نسخة محفوظة من التصميم لهذه القطعة.' : 'لم تُحفظ صورة هذا التصميم — هذا شكل القالب بالبيانات الحالية للأرض، وقد يختلف عمّا نُشر.');
  } catch (e) { show('', esc(e.message)); }
}
