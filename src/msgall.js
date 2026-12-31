// «رسالة للمشتركين» (admin): one message with a picture to every member, by e-mail and as an app notification —
// a try on my own e-mail and phone first, then everybody after a confirmation.
import { api, resizePhoto } from './owner.js';
import { uiConfirm } from './dialog.js';
import { ei } from './icons.js';

let H = null;
export function initMsgAll(h) { H = h; }
const nf = new Intl.NumberFormat('en-US');
const GREET = { title: 'تهنئة بالعام | Happy New Year 2027', body: 'نتمنى لكم عاماً حافلاً بالنجاح والإنجازات.\nكل عام وأنتم بخير 🎉\n\nWishing you a year filled with success and achievements.\nHappy New Year!', img: 'greet-2027' };

export const msgAllPage = () => '<div class="pad acc" id="maBox"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div>';
export function initMsgAllPage(pg) {
  const box = pg.querySelector('#maBox'); let img = GREET.img, S = null;
  const src = () => (img === GREET.img ? 'assets/greet-2027-city.jpg' : img);
  const stat = () => {
    const el = box.querySelector('#maStat'); if (!el || !S) return; const l = S.last;
    el.innerHTML = `<p class="muted">يصل الإيميل إلى <b>${nf.format(S.mail)}</b> مشترك، والإشعار إلى <b>${nf.format(S.push)}</b> عضو (من فعّل الإشعارات على هاتفه).</p>
      ${l ? `<p class="muted">آخر رسالة: <b>${H.esc(l.title)}</b> · ${new Date(l.t).toLocaleString('ar-AE')}<br>أُرسل ${nf.format(l.sent)} إيميل${l.fail ? ` · تعذّر ${nf.format(l.fail)}` : ''}${S.queue ? ` · بالانتظار ${nf.format(S.queue)} (نحو ${nf.format(Math.ceil(S.queue / S.batch) * 5)} دقيقة)` : ''}</p>` : ''}
      ${S.queue ? '<button type="button" class="btn ghost block" data-mastop>إيقاف باقي الإيميلات</button>' : ''}`;
    box.querySelector('[data-masend]').disabled = !!S.queue;
  };
  const pic = () => { box.querySelector('#maPic').innerHTML = img ? `<img src="${H.esc(src())}" alt="صورة الرسالة">` : '<span class="muted">بدون صورة</span>'; };
  box.innerHTML = `<form class="ccard cform" id="maForm"><b>${ei('mail')} رسالة للمشتركين</b><p class="muted">رسالة واحدة بالصورة لكل المشتركين، على الإيميل وكإشعار في التطبيق. جرّبها على نفسك أولاً.</p>
      <div class="mapic" id="maPic"></div>
      <div class="two"><label class="btn ghost sm">تغيير الصورة<input type="file" accept="image/*" hidden id="maFile"></label><button type="button" class="btn ghost sm" data-manopic>بدون صورة</button></div>
      <label>عنوان الرسالة<input name="title" maxlength="160" value="${H.esc(GREET.title)}"></label>
      <label>النص<textarea name="body" rows="7" maxlength="1200">${H.esc(GREET.body)}</textarea></label>
      <label class="nrow"><span><b>على الإيميل</b></span><input type="checkbox" class="nchk" name="mail" checked></label>
      <label class="nrow"><span><b>على التطبيق (إشعار)</b></span><input type="checkbox" class="nchk" name="push" checked></label>
      <div id="maStat"></div>
      <button type="button" class="btn block" data-matest>إرسال تجربة لي فقط</button>
      <button type="button" class="btn gold block" data-masend disabled>إرسال لكل المشتركين</button></form>`;
  pic();
  api('adm_msg_get').then((j) => { S = j.state; stat(); }).catch((e) => H.toast(e.message));
  box.querySelector('#maFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { img = await resizePhoto(f, 1600, 0.85); pic(); } catch (x) { H.toast(x.message); } };
  box.querySelector('#maForm').onsubmit = (e) => e.preventDefault();
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return; const f = box.querySelector('#maForm').elements;
    const v = () => ({ title: f.title.value.trim(), body: f.body.value.trim(), img, mail: f.mail.checked ? 1 : 0, push: f.push.checked ? 1 : 0 });
    if (b.dataset.manopic !== undefined) { img = ''; pic(); return; }
    const d = v();
    if (b.dataset.masend !== undefined) {
      if (!d.mail && !d.push) { H.toast('اختر الإيميل أو التطبيق'); return; }
      const to = [d.mail ? `${nf.format(S.mail)} مشترك على الإيميل` : '', d.push ? `${nf.format(S.push)} عضو في التطبيق` : ''].filter(Boolean).join(' و');
      if (!(await uiConfirm(`ستصل «${d.title}» إلى ${to}. لا يمكن التراجع عن الإشعار بعد إرساله.`, { title: 'إرسال للجميع؟', ok: 'إرسال' }))) return;
    }
    b.disabled = true;
    try {
      if (b.dataset.matest !== undefined) { const r = await api('adm_msg_send', { ...d, test: 1 }); H.toast([r.mail === null ? '' : r.mail ? `الإيميل أُرسل إلى ${r.to} ✓` : 'تعذّر إرسال الإيميل', r.push === null ? '' : r.push ? 'الإشعار أُرسل ✓' : 'تعذّر إرسال الإشعار'].filter(Boolean).join(' · ')); }
      else if (b.dataset.masend !== undefined) { S = (await api('adm_msg_send', d)).state; H.toast('بدأ الإرسال ✓'); stat(); return; }
      else if (b.dataset.mastop !== undefined) { S = (await api('adm_msg_stop')).state; H.toast('تم الإيقاف'); stat(); return; }
    } catch (x) { H.toast(x.message); }
    b.disabled = false;
  });
}
/** the picture of a message, opened from its notification */
export function showGreet(url, title = '') {
  if (!/^https:\/\/(hamadasf\.github\.io|omaralyassirealestate\.com|www\.omaralyassirealestate\.com)\//.test(String(url))) return;
  const w = document.createElement('div'); w.className = 'greet'; w.innerHTML = `<img src="${H.esc(url)}" alt="${H.esc(title)}"><button type="button" class="btn gold">إغلاق</button>`;
  w.onclick = () => w.remove(); document.body.appendChild(w);
}
