// «طلب حساب»: companies, offices and brokers apply (name, phone, e-mail, trade licence, terms); the team contacts them, and the
// management or a manager approves — the account is made then, and its sign-in details go to the applicant on WhatsApp.
import { api, session, can, resizePhoto } from './owner.js';
import { phoneField } from './phone.js';
import { uiConfirm, uiPrompt } from './dialog.js';
import { isBoss, ago } from './offers.js';
import { APP_URL } from './config.js';

let H = null;
export function initApply(h) { H = h; }
export const seesApps = () => isBoss() || can('leads');
const KINDS = [['company', 'شركة عقارية'], ['office', 'مكتب عقاري'], ['broker', 'وسيط عقاري']];
const ST = { new: ['جديد', 'res'], called: ['تم التواصل', 'plan'], ok: ['مقبول', 'av'], no: ['مرفوض', 'sold'] };
const digits = (ph) => { let d = String(ph || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '971' + d.slice(1); if (/^5\d{8}$/.test(d)) d = '971' + d; return d; };
const wa = (ph, text) => `https://wa.me/${digits(ph)}?text=${encodeURIComponent(text)}`;
const asData = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });

/* ---------- the form ---------- */
export function applyPage() {
  return `<div class="pad acc" id="applyBox">
    <div class="acc-ttl"><h2>طلب حساب</h2><p>للشركات والمكاتب العقارية والوسطاء</p></div>
    <form class="accf" id="applyForm" novalidate>
      <div class="seg apk">${KINDS.map(([k, v], i) => `<button type="button" data-apk="${k}" class="${i ? '' : 'on'}">${v}</button>`).join('')}</div>
      <label>اسم الشركة *<input name="company" autocomplete="organization" maxlength="120"></label>
      <label>رقم الهاتف (واتساب) *${phoneField('phone', '', 'maxlength="16"')}</label>
      <label>البريد الإلكتروني *<input name="email" type="email" dir="ltr" autocomplete="email" inputmode="email" maxlength="120"></label>
      <label class="licpick">${H.I.doc || ''}<span><b>الرخصة التجارية *</b><small id="licName">صورة أو ملف PDF — حتى 8 ميجابايت</small></span><input type="file" id="licFile" accept="image/*,application/pdf" hidden></label>
      <div class="nrow apterms"><input type="checkbox" class="nchk" id="apTerms" aria-label="الموافقة على الشروط والأحكام"><span>قرأت وأوافق على <button type="button" class="linkbtn" data-legal="terms">الشروط والأحكام</button> و<button type="button" class="linkbtn" data-legal="privacy">سياسة الخصوصية</button></span></div>
      <p class="ferr" id="apErr" hidden></p>
      <button class="btn primary block" type="submit" id="apGo">تقديم الطلب</button>
      <p class="muted">بعد تقديم الطلب يتواصل معك مندوب من عمر الياسي للعقارات لمراجعة البيانات، وعند الموافقة تصلك بيانات الدخول على الواتساب.</p>
    </form></div>`;
}
export function initApplyPage(pg) {
  const form = pg.querySelector('#applyForm'), err = pg.querySelector('#apErr'), go = pg.querySelector('#apGo'), fi = pg.querySelector('#licFile'), nm = pg.querySelector('#licName');
  let kind = KINDS[0][0], lic = '';
  const bad = (m) => { err.textContent = m; err.hidden = false; };
  pg.querySelectorAll('[data-apk]').forEach((b) => { b.onclick = () => { kind = b.dataset.apk; pg.querySelectorAll('[data-apk]').forEach((x) => x.classList.toggle('on', x === b)); }; });
  fi.onchange = async () => {
    const f = fi.files[0]; if (!f) return; lic = ''; err.hidden = true;
    try {
      const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      if (pdf) { if (f.size > 8 * 1048576) throw new Error('حجم الملف كبير — الحد الأقصى 8 ميجابايت'); lic = (await asData(f)).replace(/^data:[^;,]*/, 'data:application/pdf'); }
      else lic = await resizePhoto(f, 2000, 0.85);
      nm.textContent = '✓ ' + f.name; nm.className = 'ok notr';
    } catch (ex) { nm.textContent = 'صورة أو ملف PDF — حتى 8 ميجابايت'; nm.className = ''; bad(/حجم/.test(ex.message) ? ex.message : 'تعذّر قراءة الملف — اختر صورة أو ملف PDF'); }
  };
  form.onsubmit = async (e) => {
    e.preventDefault(); err.hidden = true; const f = Object.fromEntries(new FormData(form));
    if (String(f.company || '').trim().length < 2) return bad('اكتب اسم الشركة');
    if (String(f.phone || '').replace(/\D/g, '').length < 9) return bad('رقم الهاتف غير صحيح');
    if (!/^\S+@\S+\.\S+$/.test(String(f.email || '').trim())) return bad('البريد الإلكتروني غير صحيح');
    if (!lic) return bad('أرفق الرخصة التجارية (صورة أو PDF)');
    if (!pg.querySelector('#apTerms').checked) return bad('يجب الموافقة على الشروط والأحكام');
    go.disabled = true; go.textContent = 'جارِ الإرسال…';
    let ref = ''; try { ref = localStorage.getItem('oay:ref') || ''; } catch { /* none */ }
    try {
      const j = await api('apply', { kind, company: f.company.trim(), phone: f.phone, email: f.email.trim(), terms: '1', licence: lic, ref });
      pg.querySelector('#applyBox').innerHTML = `<div class="cempty big apdone">${H.I.verified}<h3>تم استلام طلبك ✓</h3><p>رقم الطلب <b dir="ltr">${+j.id}</b></p><p>سيتواصل معك مندوب من عمر الياسي للعقارات لمراجعة البيانات. عند الموافقة تصلك بيانات الدخول على الواتساب.</p></div>`;
    } catch (ex) { bad(ex.message); go.disabled = false; go.textContent = 'تقديم الطلب'; }
    return undefined;
  };
}

/* ---------- the team's list ---------- */
export const appsPage = () => '<div class="pad apps"><div id="apps"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div></div>';
const welcome = (x, pass) => `مرحباً ${x.company} 🌟\n\nشكراً لانضمامكم إلى *عمر الياسي للعقارات*. تمت الموافقة على طلبكم وأصبح حسابكم جاهزاً.\n\nبيانات الدخول:\nاسم المستخدم: ${x.email}\nكلمة المرور: ${pass}\n\nرابط التطبيق:\n${APP_URL}\n\nننصحكم بتغيير كلمة المرور بعد أول دخول من: المزيد ← تعديل الملف ← كلمة المرور.\n\nمع تحيات عمر الياسي للعقارات`;
export async function initAppsPage(pg) {
  const { esc, I, toast } = H; const box = pg.querySelector('#apps'); let J = { items: [] }, tab = 'open'; const creds = {};
  const card = (x) => {
    const open = x.st === 'new' || x.st === 'called', c = creds[x.id];
    return `<div class="vofr apc" data-id="${x.id}">
      <div class="vo-h"><span class="vo-av">${esc((x.company || '؟').charAt(0))}</span><div class="vo-who"><b class="notr">${esc(x.company)}</b><span>${esc(x.kind)}</span></div>
        <div class="vo-tm"><i class="pill ${ST[x.st][1]}">${ST[x.st][0]}</i><time>${ago(x.t)}</time></div></div>
      <div class="vo-f"><div><span>الهاتف</span><b dir="ltr">${esc(x.phone)}</b></div><div><span>البريد الإلكتروني</span><b class="notr" dir="ltr">${esc(x.email)}</b></div></div>
      ${x.note ? `<p class="vo-m notr">${esc(x.note)}</p>` : ''}
      ${x.by ? `<p class="muted">${ST[x.st][0]} · <span class="notr">${esc(x.by)}</span> · ${ago(x.byT)}</p>` : ''}
      ${x.ext ? `<button class="btn ghost block" data-aplic>${I.doc || ''} عرض الرخصة التجارية</button><div class="aplic" hidden></div>` : ''}
      ${open ? `<div class="vo-a"><a class="btn call" href="tel:+${esc(digits(x.phone))}">${I.phone} اتصال</a><a class="btn wa" href="${esc(wa(x.phone, `مرحباً ${x.company}، معكم عمر الياسي للعقارات بخصوص طلب إنشاء حساب في التطبيق.`))}" data-ext>${I.wa} واتساب</a></div>
        <button class="btn ghost block" data-apnote>${x.st === 'new' ? '✓ تم التواصل — مراجعة البيانات' : 'تعديل البيانات والملاحظة'}</button>
        <div class="apedit" hidden><label>اسم الشركة<input class="srch" data-f="company" value="${esc(x.company)}" maxlength="120"></label><label>رقم الهاتف<input class="srch" data-f="phone" dir="ltr" inputmode="tel" value="${esc(x.phone)}" maxlength="20"></label>
          <label>البريد الإلكتروني<input class="srch" data-f="email" dir="ltr" type="email" value="${esc(x.email)}" maxlength="120"></label><label>ملاحظة المندوب<textarea class="srch" data-f="note" rows="3" maxlength="600">${esc(x.note)}</textarea></label><button class="btn primary block" data-apsave>حفظ</button></div>
        ${J.boss ? '<div class="admact"><button class="btn primary" data-apok>✓ موافقة وإنشاء الحساب</button><button class="btn ghost danger" data-apno>✕ رفض</button></div>' : '<p class="muted">الموافقة النهائية من الإدارة أو المدير.</p>'}` : ''}
      ${c ? `<div class="apcred"><b>الحساب جاهز ✓</b><span>اسم المستخدم<i class="notr" dir="ltr">${esc(c.email)}</i></span><span>كلمة المرور<i class="notr" dir="ltr">${esc(c.pass)}</i></span>
        <a class="btn wa block" href="${esc(wa(x.phone, welcome(c, c.pass)))}" data-ext>${I.wa} إرسال البيانات على واتساب</a><small>كلمة المرور تظهر الآن فقط — أرسلها قبل مغادرة الصفحة.</small></div>`
        : x.st === 'ok' && J.boss ? '<button class="linkbtn" data-apre>لم تصل البيانات؟ إنشاء كلمة مرور جديدة وإرسالها</button>' : ''}
    </div>`;
  };
  const draw = () => {
    const L = J.items.filter((x) => (tab === 'open' ? x.st === 'new' || x.st === 'called' || creds[x.id] : x.st === tab));
    const n = (f) => J.items.filter(f).length;
    box.innerHTML = `<div class="seg">${[['open', 'قيد المراجعة', n((x) => x.st === 'new' || x.st === 'called')], ['ok', 'مقبولة', n((x) => x.st === 'ok')], ['no', 'مرفوضة', n((x) => x.st === 'no')]].map(([k, l, c]) => `<button data-aptab="${k}" class="${tab === k ? 'on' : ''}">${l} (${c})</button>`).join('')}</div>
      <div class="vo-cards">${L.length ? L.map(card).join('') : '<div class="cempty">لا توجد طلبات هنا</div>'}</div>`;
  };
  const put = (it) => { J.items = J.items.map((x) => (x.id === it.id ? it : x)); };
  const load = async () => { try { J = await api('apps'); draw(); } catch (ex) { box.innerHTML = `<p class="muted">${esc(ex.message)}</p>`; } };
  box.onclick = async (e) => {
    const t = e.target.closest('[data-aptab]'); if (t) { tab = t.dataset.aptab; draw(); return; }
    const el = e.target.closest('.apc'), b = e.target.closest('button'); if (!el || !b) return;
    const id = +el.dataset.id, x = J.items.find((i) => i.id === id), d = b.dataset;
    const run = async (f) => { b.disabled = true; try { await f(); } catch (ex) { toast(ex.message); } b.disabled = false; };
    if (d.aplic !== undefined) await run(async () => {
      const v = el.querySelector('.aplic'); if (!v.hidden) { v.hidden = true; return; }
      const j = await api('app_file', { id });
      if (j.ext === 'pdf') { await H.openPdf({ name: `licence-${id}.pdf`, bytes: Uint8Array.from(atob(j.data), (c) => c.charCodeAt(0)), type: 'application/pdf' }); return; }
      v.innerHTML = `<img src="data:${j.mime};base64,${j.data}" alt="الرخصة التجارية">`; v.hidden = false;
    });
    else if (d.apnote !== undefined) { const v = el.querySelector('.apedit'); v.hidden = !v.hidden; }
    else if (d.apsave !== undefined) await run(async () => { const f = { id }; el.querySelectorAll('[data-f]').forEach((i) => { f[i.dataset.f] = i.value.trim(); }); put((await api('app_note', f)).item); draw(); toast('تم الحفظ ✓'); });
    else if (d.apok !== undefined) {
      if (!(await uiConfirm(`سيُنشأ حساب موثّق لـ «${x.company}» بالبريد ${x.email}، ثم ترسل لهم بيانات الدخول على واتساب.`, { title: 'الموافقة على الطلب؟', ok: 'موافقة' }))) return;
      await run(async () => { const j = await api('app_decide', { id, approve: '1' }); put(j.item); creds[id] = { ...j.item, pass: j.pass }; draw(); toast('تم إنشاء الحساب ✓'); });
    } else if (d.apno !== undefined) {
      const note = await uiPrompt('اكتب السبب — اختياري', '', { title: 'رفض الطلب', ok: 'رفض', multiline: true }); if (note === null) return;
      await run(async () => { put((await api('app_decide', { id, approve: '0', note })).item); draw(); toast('تم رفض الطلب'); });
    } else if (d.apre !== undefined) {
      if (!(await uiConfirm('ستتوقف كلمة المرور الحالية، ويُسجَّل خروج الحساب من كل الأجهزة.', { title: 'كلمة مرور جديدة؟', ok: 'إنشاء' }))) return;
      await run(async () => { const j = await api('app_resend', { id }); creds[id] = { ...j.item, pass: j.pass }; draw(); });
    }
  };
  await load();
}

/* ---------- the companies, offices and brokers that have an account ---------- */
export const officesPage = () => '<div class="pad offs"><div id="offs"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div></div>';
export async function initOfficesPage(pg) {
  const { esc, I } = H, box = pg.querySelector('#offs'); let L = [], kind = '', q = '';
  const row = (x) => `<div class="vofr offc" data-auser="${x.id}"><div class="vo-h">${x.avatar ? `<img class="vo-av" src="${esc(x.avatar)}" alt="">` : `<span class="vo-av">${esc((x.name || '؟').trim().charAt(0))}</span>`}
      <div class="vo-who"><b class="notr">${esc(x.name)}${x.verified ? ` <i class="offv">${I.verified}</i>` : ''}</b><span>${esc(x.kind)}${x.person ? ` · <i class="notr">${esc(x.person)}</i>` : ''}</span></div>${x.banned ? '<i class="pill sold">موقوف</i>' : ''}</div>
    <div class="vo-f"><div><span>أراضٍ معروضة</span><b>${x.ads}${x.pending ? ` <small>+ ${x.pending} للمراجعة</small>` : ''}</b></div><div><span>آخر ظهور</span><b>${x.seen ? ago(x.seen) : 'لم يدخل بعد'}</b></div>
      <div><span>الهاتف</span><b dir="ltr">${esc(x.phone || '—')}</b></div><div><span>البريد الإلكتروني</span><b class="notr" dir="ltr">${esc(x.email)}</b></div></div>
    ${x.phone ? `<div class="vo-a"><a class="btn call" href="tel:+${esc(digits(x.phone))}">${I.phone} اتصال</a><a class="btn wa" href="${esc(wa(x.phone, `مرحباً ${x.name}، معكم عمر الياسي للعقارات.`))}" data-ext>${I.wa} واتساب</a></div>` : ''}</div>`;
  const list = () => {
    const f = L.filter((x) => (!kind || x.kind === kind) && (!q || [x.name, x.person, x.email, x.phone].join(' ').toLowerCase().includes(q)));
    box.querySelector('.vo-cards').innerHTML = f.length ? f.map(row).join('') : '<div class="cempty">لا توجد حسابات هنا</div>';
    box.querySelectorAll('[data-ofk]').forEach((b) => b.classList.toggle('on', b.dataset.ofk === kind));
  };
  try {
    L = (await api('offices')).items || []; const n = (k) => L.filter((x) => x.kind === k).length;
    box.innerHTML = `<div class="seg">${[['', 'الكل', L.length], ['شركة عقارية', 'شركات', n('شركة عقارية')], ['مكتب عقاري', 'مكاتب', n('مكتب عقاري')], ['وسيط عقاري', 'وسطاء', n('وسيط عقاري')]].map(([k, l, c]) => `<button data-ofk="${k}">${l} (${c})</button>`).join('')}</div>
      <input class="srch" id="offq" placeholder="ابحث بالاسم أو الهاتف أو البريد…"><div class="vo-cards"></div>`;
    list();
    box.querySelector('#offq').oninput = (e) => { q = e.target.value.trim().toLowerCase(); list(); };
    box.querySelector('.seg').onclick = (e) => { const b = e.target.closest('[data-ofk]'); if (b) { kind = b.dataset.ofk; list(); } };
  } catch (ex) { box.innerHTML = `<p class="muted">${esc(ex.message)}</p>`; }
}

/* ---------- «كلمة المرور» in the profile's edit page ---------- */
export const passForm = () => `<form class="accf emchg" id="pwForm" novalidate><h4 class="lh">كلمة المرور</h4>
  <label>كلمة المرور الحالية<input name="current" type="password" dir="ltr" autocomplete="current-password" maxlength="200"></label>
  <label>كلمة المرور الجديدة<input name="new" type="password" dir="ltr" autocomplete="new-password" maxlength="200"></label>
  <p class="ferr" id="pwErr" hidden></p><button class="btn primary block" type="submit" id="pwGo">تغيير كلمة المرور</button></form>`;
export function initPassForm(pg) {
  const f = pg.querySelector('#pwForm'); if (!f) return; const err = f.querySelector('#pwErr'), go = f.querySelector('#pwGo');
  f.onsubmit = async (e) => {
    e.preventDefault(); err.hidden = true; const v = Object.fromEntries(new FormData(f));
    if (v.new.length < 8) { err.textContent = 'كلمة المرور 8 أحرف على الأقل'; err.hidden = false; return; }
    go.disabled = true;
    try { const j = await api('pass_change', v); session.set(session.token(), j.user); f.reset(); H.toast('تم تغيير كلمة المرور ✓'); H.closeTop(); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
    go.disabled = false;
  };
}
