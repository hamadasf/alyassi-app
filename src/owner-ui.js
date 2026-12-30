import { ei } from './icons.js';
import { refAttr } from './acts.js';
import { phoneField } from './phone.js';
// Screens for accounts and user-submitted lands. Plugged into main.js's page stack.
import { advStrip } from './adv.js';
import { advMissing, renderAdvReqs, advReqClick } from './advui.js';
import { Capacitor } from '@capacitor/core';
import { api, signIn, session, refreshMe, logout, meta, googleNative, appleNative, googleWebButton, resizePhoto, ownerLands, loadOwnerLands, can, isBroker, shownName } from './owner.js';
import { contactBar, refLine } from './contact.js';
import { APP_URL } from './config.js';
import { renderDealReqs, dealReqClick } from './wallet.js';
import { uiConfirm, uiPrompt } from './dialog.js';

const native = Capacitor.isNativePlatform();
/** how often the instalments are paid: every 1 … 12 months */
export const everyTxt = (m) => (m === 1 ? 'كل شهر' : m === 2 ? 'كل شهرين' : m === 12 ? 'كل سنة' : m <= 10 ? `كل ${m} أشهر` : `كل ${m} شهراً`);
const EVERY_OPTS = Array.from({ length: 12 }, (_, i) => [i + 1, everyTxt(i + 1)]);
const instTxt = (n) => (n === 1 ? 'قسط واحد' : n === 2 ? 'قسطان' : n <= 10 ? `${n} أقساط` : `${n} قسطاً`);
let H = null;   // helpers from main.js: { esc, toast, I, money, pushPage, closeTop, waLink, CONTACT }
export function initOwnerUI(helpers) { H = helpers; }

const REVIEW = { pending: ['بانتظار الموافقة', 'res'], approved: ['معروضة', 'av'], rejected: ['مرفوضة', 'sold'] };
/* an approved ad from a member ages: 10 days available → 10 days «معلقة» (orange) → «محذوف» (purple) unless its owner updates it */
const AGE = { stale: ['معلقة', 'stale'], gone: ['محذوف', 'gone'] };
const agePill = (x) => (x.review === 'approved' || !x.review) && AGE[x.age] ? `<i class="pill ${AGE[x.age][1]}">${AGE[x.age][0]}</i>` : '';
const ageLeft = (x) => { if (!x.goneAt || x.age === 'gone') return ''; const d = Math.ceil((x.goneAt - Date.now()) / 864e5); return d > 0 ? `تُحذف بعد ${d} ${d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? 'أيام' : 'يوماً'} إن لم تُحدَّث` : ''; };


/* ---------- the profile header (own account and the admin's view of a member) ---------- */
const ROLE_LB = { admin: 'الإدارة', mgr: 'مدير', mkt: 'مدير تسويق', staff: 'موظف' };
export function profileHead(u, o = {}) {
  const { esc, I } = H; const adv = u.adv || {};
  const pic = (u.role ? u.avatar || adv.photo : adv.photo || u.avatar) || (o.pending && adv.pending && adv.pending.photo) || '';
  const logo = adv.logo || '';
  const ini = esc((u.name || u.email || '?').trim().charAt(0).toUpperCase());
  const role = u.admin ? 'admin' : (u.staff || []).length ? (u.role && u.role !== 'admin' ? u.role : 'staff') : '';
  const tel = String(u.phone || '').replace(/[^\d+]/g, ''), wa = tel.replace(/^\+/, '').replace(/^0/, '971');
  const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  const stats = [
    o.status || o.points ? stat(u.admin ? '∞' : esc(String(u.points || 0)), 'نقطة') : '',
    u.ads != null ? stat(esc(String(u.ads)), 'إعلان') : '',
    u.joined ? stat(new Date(u.joined).toLocaleDateString('ar-AE', { month: 'short', year: 'numeric' }), 'عضو منذ') : '',
  ].filter(Boolean).join('');
  return `<section class="prof">
    <div class="prof-cover"></div>
    <div class="prof-av${pic ? ' img' : ''}">${pic ? `<img src="${esc(pic)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('img');this.replaceWith(document.createTextNode('${ini}'))">` : ini}
      ${u.verified ? '<i class="prof-vf" title="موثّق"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg></i>' : ''}${logo ? `<img class="prof-logo" src="${esc(logo)}" alt="">` : ''}</div>
    ${o.canPic ? `<label class="prof-pick">${ei('image')}<span>تغيير الصورة</span><input type="file" accept="image/*" hidden data-upic></label>` : ''}
    <h2 class="prof-name"><span class="notr">${esc(shownName(u) || '—')}</span></h2>
    ${u.verified && u.company && u.name ? `<div class="prof-co"><span class="notr">${esc(u.name)}</span></div>` : ''}
    <div class="prof-tags">${role ? `<i class="pt r-${role}">${ROLE_LB[role]}</i>` : ''}${u.verified ? '<i class="pt vf">حساب موثّق</i>' : ''}${o.status ? (u.banned ? '<i class="pt bad">موقوف</i>' : '<i class="pt ok">نشط</i>') : ''}${u.google ? '<i class="pt">دخول بجوجل</i>' : ''}</div>
    ${o.pending && adv.pending && adv.pending.photo && adv.pending.photo !== pic ? '<p class="prof-note">صورة جديدة بانتظار موافقتك</p>' : ''}
    <div class="prof-stats">${stats}</div>
    <div class="prof-contact">
      ${u.email ? `<a class="pc" href="mailto:${esc(u.email)}"><span class="pci">${I.mail || '@'}</span><span class="pcv" dir="ltr">${esc(u.email)}</span></a>` : ''}
      ${tel ? `<div class="pc"><span class="pci">${I.phone || ''}</span><span class="pcv" dir="ltr">${esc(u.phone)}</span>${o.actions ? `<a class="pcb" href="tel:${esc(tel)}" aria-label="اتصال">${I.phone || 'اتصال'}</a><a class="pcb wa" href="https://wa.me/${esc(wa)}" data-ext aria-label="واتساب">${I.wa || I.chat || 'واتساب'}</a>` : ''}</div>` : ''}
    </div>
  </section>`;
}

/* ================= account ================= */
export function accountPage() {
  const { esc, I } = H; const u = session.user();
  if (session.token() && u) {
    return `<div class="pad acc">
      ${profileHead(u)}
      ${u.newPass ? `<button class="advnote" data-editprofile><b>غيّر كلمة المرور</b><span>أنت تستخدم كلمة المرور المؤقتة — اختر كلمة مرور خاصة بك</span></button>` : ''}
      ${u.admin ? `<button class="btn primary block share-big" data-tools>${I.shield} لوحة الإدارة</button>` : ''}
      <div class="pts"><b>${u.admin ? '∞' : u.points || 0}</b><span>${u.admin ? 'نقاط غير محدودة للإدارة · تمييز الإعلان يجعله يظهر أولاً في الصفحة الرئيسية' : u.verified ? 'نقطة في رصيدك · تمييز الإعلان بـ 70 نقطة يجعله يظهر أولاً في الصفحة الرئيسية' : 'تمييز الإعلانات متاح للمكاتب الموثّقة — وثّق حسابك واحصل على 500 نقطة'}</span></div>
      ${advMissing(u) ? `<button class="advnote" data-advmine><b>${I.user} أضف صورتك الشخصية</b><span>تظهر على إعلاناتك (والشركات تضيف شعارها) — تعتمدها الإدارة</span></button>` : u.adv && u.adv.status === 'rejected' ? `<button class="advnote bad" data-advmine><b>لم تُعتمد صورتك</b><span>${esc(u.adv.note || 'اضغط لإرسال صورة أخرى')}</span></button>` : u.adv && u.adv.status === 'pending' ? `<button class="advnote wait" data-advmine><b>⏳ صورتك بانتظار اعتماد الإدارة</b></button>` : ''}
      ${!u.admin && !u.verified ? `<button class="btn ghost block" data-verify>${I.verified} توثيق حساب المكتب العقاري</button>` : ''}
      ${isBroker(u) ? `<button class="btn block wbtn" data-wallet="">${I.brief} محفظتي — صفقاتي وأقساطي وأرباحي</button>` : ''}
      <button class="btn gold block share-big" data-addfull>${I.plusc} أضف أرضاً للبيع</button>
      ${!u.admin ? `<button class="btn ghost block stbtn" data-mystats>${I.chart} إحصائيات إعلاناتي</button>` : ''}
      <h2 class="h2">طلباتي</h2>
      <div id="myList"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div>
      ${!u.admin ? '<button class="linkbtn invlink" data-redeem>لديك كود دعوة موظف؟</button>' : ''}
      <button class="btn ghost block" data-logout>تسجيل الخروج</button>
    </div>`;
  }
  return `<div class="pad acc">
    <div class="acc-hero2"><img src="assets/mark.png" alt="" onerror="this.remove()"><b>عمر الياسي للعقارات</b><small>OMAR AL YASSI REAL ESTATE</small></div>
    <div class="acc-ttl"><h2 id="accT">تسجيل الدخول</h2><p id="accS">أهلاً بعودتك — تابع أراضيك ومفضلتك وإعلاناتك</p></div>
    <div id="gwrap" class="gwrap" hidden><div id="abtn"></div><div id="gbtn"></div><div class="or"><span>أو بالبريد الإلكتروني</span></div></div>
    <form class="accf" id="accForm" novalidate>
      <label data-only="register">الاسم<input name="name" autocomplete="name" maxlength="80"></label>
      <label>البريد الإلكتروني<input name="email" type="email" dir="ltr" autocomplete="email" inputmode="email" maxlength="120"></label>
      <label data-only="register">رقم الجوال${phoneField('phone', '', 'maxlength="16"')}</label>
      <label>كلمة المرور<input name="password" type="password" dir="ltr" autocomplete="current-password" maxlength="200"></label>
      <label data-only="register" class="invfld">كود دعوة الموظف *<input name="invite" dir="ltr" maxlength="12" autocapitalize="characters" placeholder="مثال: M7K2QXA"><small id="invOk"></small></label>
      <div class="codebox" id="codeBox" hidden>
        <b>${I.mail} أرسلنا كود تفعيل من 6 أرقام إلى بريدك</b><span id="codeTo" dir="ltr"></span>
        <input name="code" id="regCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" placeholder="••••••">
        <small>لم يصلك؟ تحقق من مجلد الرسائل غير المرغوبة (Spam)، أو <button type="button" class="linkbtn" id="resend">أعد الإرسال</button></small>
      </div>
      <p class="ferr" id="accErr" hidden></p>
      <p class="muted terms-ok" data-only="register">بإنشاء الحساب فأنت توافق على <button type="button" class="linkbtn" data-legal="terms">شروط الاستخدام</button> و<button type="button" class="linkbtn" data-legal="privacy">سياسة الخصوصية</button>. لا تسامح مع المحتوى المسيء أو الأعضاء المسيئين.</p>
      <button class="btn primary block" type="submit" id="accGo">دخول</button>
      <button class="linkbtn" type="button" id="forgot" data-only="login">نسيت كلمة المرور؟</button>
    </form>
    <div class="apcta"><b>شركة أو مكتب عقاري أو وسيط؟</b><p>قدّم طلبك وسيتواصل معك فريقنا لإنشاء حسابك</p><button class="btn gold block" type="button" data-applyacc>تقديم طلب حساب</button></div>
    <button class="linkbtn invlink" type="button" id="staffInv">لديك كود دعوة موظف؟</button>
  </div>`;
}
export async function initAccount(pg, next) {
  const { esc, toast, money } = H;
  const done = (u) => {
    toast(`أهلاً ${u && u.name ? u.name : ''} ✓`);
    H.closeTop();
    setTimeout(() => H.pushPage(next === 'add' ? 'addland' : 'account'), 280);
  };
  if (session.token() && session.user()) {
    pg.querySelector('[data-logout]').onclick = async () => { await logout(); toast('تم تسجيل الخروج'); H.closeTop(); };
    const rd = pg.querySelector('[data-redeem]');
    if (rd) rd.onclick = async () => {
      const code = (await uiPrompt('الكود الذي وصلك من المكتب أو من صديق', '', { title: 'كود الدعوة', ok: 'تأكيد', placeholder: 'مثال: M4K2P9' }) || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!code) return;
      try { const j = await api('invite_redeem', { code }); session.set(session.token(), j.user); toast('تمت إضافتك لفريق عمر الياسي للعقارات ✓'); H.closeTop(); setTimeout(() => H.pushPage('account'), 280); }
      catch (ex) { toast(ex.message); }
    };
    const box = pg.querySelector('#myList');
    try {
      const j = await api('mine');
      box.innerHTML = j.items.length ? j.items.map((x) => `<div class="mine">
        ${x.photos[0] ? `<img src="${esc(x.photos[0])}" alt="" loading="lazy">` : '<div class="noimg"></div>'}
        <div><b class="notr">${esc(x.title)}</b><span>${x.area ? money(x.area) + ' قدم²' : ''}${x.price ? ' · ' + money(x.price) + ' د.إ' : ''}</span>
          <span class="pills"><i class="pill ${REVIEW[x.review][1]}">${REVIEW[x.review][0]}</i>${agePill(x)}${featPills(x)}${x.onPlan ? '<i class="pill plan">على المخطط</i>' : ''}</span>
          ${x.note ? `<small>السبب: ${esc(x.note)}</small>` : ''}
          ${x.review === 'approved' && x.goneAt ? `<small class="agel ${x.age}">${x.age === 'gone' ? 'حُذف الإعلان لعدم تحديثه — حدّث حالته ليعود متاحاً' : esc(ageLeft(x))}</small><button class="btn ${x.age === 'av' ? 'ghost' : 'gold'} feat" data-fresh="${x.id}">🔄 تحديث حالة الأرض</button>` : ''}
          ${x.review !== 'rejected' ? `<button class="btn ghost feat" data-feat="${x.id}">${x.featured ? 'تمديد / ترقية التمييز' : 'باقات التمييز'}</button>` : ''}</div>
        ${x.review === 'approved' ? `<button class="back" data-oland="${x.id}" aria-label="عرض">‹</button>` : ''}</div>`).join('')
        : '<p class="muted">لم تضف أي أرض بعد.</p>';
      box._items = j.items;
    } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    box.onclick = async (e) => {
      const fr = e.target.closest('[data-fresh]');
      if (fr) {
        const x = (box._items || []).find((i) => String(i.id) === fr.dataset.fresh) || {};
        let sold = !(await uiConfirm(`«${x.title || ''}» — هل ما زالت الأرض متاحة للبيع؟`, { title: 'تحديث حالة الأرض', ok: 'نعم، ما زالت متاحة', cancel: 'لا، بيعت' }));
        if (sold && !(await uiConfirm('سيُحذف الإعلان من التطبيق لأن الأرض بيعت.', { title: 'حذف الإعلان؟', danger: true }))) return;
        sold = !sold;   // true: still available
        fr.disabled = true;
        try { await api('refresh', { id: fr.dataset.fresh, status: sold ? 'av' : 'sold' }); toast(sold ? 'تم — الأرض متاحة 10 أيام أخرى ✓' : 'تم حذف الإعلان'); H.closeTop(); setTimeout(() => H.pushPage('account'), 280); }
        catch (ex) { toast(ex.message); fr.disabled = false; }
        return;
      }
      const b = e.target.closest('[data-feat]'); if (!b) return;
      const u = session.user() || {};
      if (!u.admin && !u.verified) { toast('تمييز الإعلانات متاح للمكاتب الموثّقة'); H.pushPage('verify'); return; }
      const x = (box._items || []).find((i) => String(i.id) === b.dataset.feat);
      const pkg = await pickPackage(x); if (!pkg) return;
      b.disabled = true;
      try { await api('feature', { id: b.dataset.feat, pkg }); await refreshMe(); toast(pkg === 'slider' ? 'تم — إعلانك في السلايدر الرئيسي 🎞️' : 'تم تمييز الإعلان ⭐'); H.closeTop(); setTimeout(() => H.pushPage('account'), 280); }
      catch (ex) { toast(ex.message); b.disabled = false; }
    };
    return;
  }
  // login / register
  let mode = 'login';
  const form = pg.querySelector('#accForm'), err = pg.querySelector('#accErr'), go = pg.querySelector('#accGo');
  const codeBox = pg.querySelector('#codeBox'); let codeFor = '';   // the e-mail the code was sent to
  const resetCode = () => { codeFor = ''; codeBox.hidden = true; form.code.value = ''; };
  const setMode = (m) => {
    mode = m; resetCode();
    pg.querySelector('#staffInv').textContent = m === 'login' ? 'لديك كود دعوة موظف؟' : 'العودة إلى تسجيل الدخول'; pg.querySelector('.apcta').hidden = m !== 'login';
    form.querySelectorAll('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== m; });
    form.password.autocomplete = m === 'login' ? 'current-password' : 'new-password';
    go.textContent = m === 'login' ? 'دخول' : 'إنشاء الحساب'; err.hidden = true;
    { const T = pg.querySelector('#accT'), S = pg.querySelector('#accS'); if (T) T.textContent = m === 'login' ? 'تسجيل الدخول' : 'إنشاء حساب'; if (S) S.textContent = m === 'login' ? 'أهلاً بعودتك — تابع أراضيك ومفضلتك وإعلاناتك' : 'لموظفي عمر الياسي للعقارات بدعوة من الإدارة'; }
  };
  pg.querySelector('#staffInv').onclick = () => setMode(mode === 'login' ? 'register' : 'login');
  pg.querySelector('#forgot').onclick = async () => {
    const email = form.email.value.trim() || await uiPrompt('اكتب بريدك المسجّل وسنرسل لك رابطاً لتعيين كلمة مرور جديدة', '', { title: 'نسيت كلمة المرور؟', icon: 'mail', type: 'email', ok: 'إرسال الرابط', placeholder: 'name@gmail.com', required: true }) || '';
    if (!email) return;
    try { const j = await api('forgot', { email }); H.toast(j.message); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  };
  setMode('login');
  form.email.addEventListener('input', () => { if (codeFor && form.email.value.trim().toLowerCase() !== codeFor) { resetCode(); go.textContent = 'إنشاء الحساب'; } });
  let resendAt = 0;
  const askCode = async (f) => {
    await api('reg_code', { name: f.name, email: f.email, phone: f.phone, password: f.password, invite: String(f.invite || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') });
    codeFor = f.email.trim().toLowerCase(); codeBox.hidden = false; pg.querySelector('#codeTo').textContent = f.email.trim();
    resendAt = Date.now() + 60000; form.code.focus(); go.textContent = 'تأكيد وإنشاء الحساب';
  };
  pg.querySelector('#resend').onclick = async () => {
    const left = Math.ceil((resendAt - Date.now()) / 1000); if (left > 0) { toast(`أعد المحاولة بعد ${left} ثانية`); return; }
    try { await askCode(Object.fromEntries(new FormData(form))); toast('تم إرسال كود جديد'); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  };
  // a staff invitation (from the link, or typed): checked as soon as it is there
  let invOk = false;
  const invEl = form.invite, invMsg = pg.querySelector('#invOk');
  const checkInv = async () => {
    const code = invEl.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); invOk = false; invMsg.textContent = ''; invMsg.className = '';
    if (code.length < 6) return;
    try { const r = await api('invite_check', { code }); invOk = true; invMsg.textContent = '✓ دعوة موظف صالحة — الصلاحيات: ' + r.perms.join('، '); invMsg.className = 'ok'; }
    catch (ex) { invMsg.textContent = ex.message; invMsg.className = 'bad'; }
  };
  invEl.addEventListener('change', checkInv); invEl.addEventListener('input', () => { if (invEl.value.replace(/\W/g, '').length >= 8) checkInv(); });
  { let saved = ''; try { saved = localStorage.getItem('oay:inv') || ''; } catch { /* none */ } if (saved) { invEl.value = saved; setMode('register'); checkInv(); } }
  form.onsubmit = async (e) => {
    e.preventDefault(); err.hidden = true;
    const f = Object.fromEntries(new FormData(form));
    f.invite = String(f.invite || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!f.invite) delete f.invite;
    if (mode === 'register' && !invOk) await checkInv();
    const bad = mode === 'register' && !invOk ? 'كود دعوة الموظف مطلوب' : '';
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    go.disabled = true; go.textContent = '…';
    if (mode === 'register' && !codeFor) {   // step 1: the code to the e-mail
      try { await askCode(f); } catch (ex) { err.textContent = ex.message; err.hidden = false; go.textContent = 'إنشاء الحساب'; }
      go.disabled = false; return;
    }
    if (mode === 'register' && !/^\d{6}$/.test(String(f.code || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) { err.textContent = 'اكتب كود التفعيل (6 أرقام)'; err.hidden = false; go.disabled = false; go.textContent = 'تأكيد وإنشاء الحساب'; return; }
    if (mode === 'register') f.code = String(f.code).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    try {
      const j = mode === 'login' ? await signIn('login', { email: f.email, password: f.password }) : await api(mode, f);
      session.set(j.token, j.user);
      if (mode === 'register' && f.invite) { try { localStorage.removeItem('oay:inv'); localStorage.removeItem('oay:ref'); } catch { /* none */ } if (invOk) toast('أهلاً بك في فريق عمر الياسي للعقارات ✓'); }
      done(session.user() || j.user);
    } catch (ex) { err.textContent = ex.message; err.hidden = false; if (/انتهت|اطلب كود/.test(ex.message)) resetCode(); }
    go.disabled = false; go.textContent = mode === 'login' ? 'دخول' : codeFor ? 'تأكيد وإنشاء الحساب' : 'إنشاء الحساب';
  };
  // Google (shown once the office has switched it on)
  try {
    // iPhone app: «Sign in with Apple» first (the App Store asks for it next to any other account sign-in)
    if (Capacitor.getPlatform() === 'ios') {
      pg.querySelector('#gwrap').hidden = false;
      pg.querySelector('#abtn').innerHTML = '<button class="btn abtn block" type="button"><svg viewBox="0 0 814 1000" width="18" height="20" fill="currentColor"><path d="M788 341c-6 4-108 62-108 190 0 148 130 200 134 201-1 3-21 72-69 142-43 62-88 123-156 123s-85-39-163-39c-76 0-103 41-165 41s-106-58-156-128C47 790 0 663 0 543c0-194 126-297 250-297 66 0 121 43 162 43 39 0 101-46 176-46 28 0 131 3 200 98zM554 159c31-37 53-88 53-139 0-7-1-14-2-20-50 2-110 34-146 76-28 32-55 83-55 135 0 8 1 16 2 18 3 1 9 2 14 2 45 0 102-30 134-72z"/></svg> المتابعة باستخدام Apple</button>';
      pg.querySelector('#abtn button').onclick = async (e) => {
        const b = e.currentTarget; b.disabled = true; err.hidden = true;
        try { const u = await appleNative(); if (u) done(u); } catch (ex) { err.textContent = ex.message; err.hidden = false; }
        b.disabled = false;
      };
    }
    const m = await meta(); if (!m.google) return;
    const wrap = pg.querySelector('#gwrap'); wrap.hidden = false;
    if (native) {
      pg.querySelector('#gbtn').innerHTML = '<button class="btn gbtn block" type="button"><svg viewBox="0 0 48 48" width="22" height="22"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z"/></svg> المتابعة بحساب جوجل</button>';
      pg.querySelector('#gbtn button').onclick = async () => { const u = await googleNative(); if (u) done(u); };
    } else {
      await googleWebButton(pg.querySelector('#gbtn'), m.google, done, (ex) => { err.textContent = ex.message; err.hidden = false; });
    }
  } catch { /* no Google */ }
}

/* ================= add a land ================= */
function landFormHTML(v = {}, admin = false) {
  const e = H.esc; const val = (k) => e(v[k] == null ? '' : v[k]);
  return `<form class="accf" id="landForm" novalidate>
      <label>عنوان الإعلان *<input name="title" maxlength="120" value="${val('title')}" placeholder="مثال: أرض سكنية زاوية في الرحمانية"></label>
      <label>المشروع<select name="plan"><option value="">— خارج مخططات المشاريع —</option></select></label>
      <label class="ifother" ${v.plan ? 'hidden' : ''}>المنطقة / المشروع (تصنيف)<select name="project"><option value="">— اختر —</option></select></label>
      <div class="two"><label>رقم الأرض<input name="land_number" dir="ltr" maxlength="30" value="${val('number')}"></label>
        <label>نوع الأرض<select name="land_type"><option value="">— اختر —</option></select></label></div>
      <p class="plotchk" id="plotChk" hidden></p>
      <div class="two"><label>المساحة (قدم²) *<input name="area" inputmode="decimal" dir="ltr" value="${v.area || ''}"></label>
        <label>السعر (درهم) *<input name="price" inputmode="numeric" dir="ltr" value="${v.price || ''}"></label></div>
      <div class="two"><label>الدفعة المقدمة<input name="down_payment" inputmode="numeric" dir="ltr" value="${v.down || ''}"></label>
        <label>عدد الأقساط<input name="installments" inputmode="numeric" dir="ltr" value="${v.installments || ''}"></label></div>
      <label>تُدفع الأقساط<select name="pay_every"><option value="">— اختر —</option>${EVERY_OPTS.map(([m, t]) => `<option value="${m}"${+v.every === m ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>نوع التصريح<input name="permit" maxlength="60" value="${val('permit')}" placeholder="مثال: أرضي + اثنين"></label>
      <label>الموقع / الوصف المختصر للمكان<input name="location" maxlength="160" value="${val('location')}" placeholder="مثال: الشارقة، شارع مليحة"></label>
      <label>رابط الموقع على خرائط جوجل<input name="maps_url" dir="ltr" inputmode="url" value="${val('maps')}" placeholder="https://maps.app.goo.gl/…"></label>
      <label>تفاصيل إضافية<textarea name="description" rows="4" maxlength="3000">${val('description')}</textarea></label>
      <label>${admin ? 'جوال صاحب الأرض' : 'رقم جوالك للتواصل'}${phoneField('phone', v.phone || '')}</label>
      ${admin ? '' : `<div class="photos"><b>صور الأرض (حتى 10) — الأولى صورة الغلاف</b>
        <div class="pgrid" id="pgrid"><label class="padd"><input type="file" accept="image/*" multiple hidden id="pfile"><span>＋<br>إضافة صور</span></label></div></div>`}
      <p class="ferr" id="landErr" hidden></p>
      <button class="btn gold block share-big" type="submit" id="landGo">${admin ? 'حفظ التعديلات' : 'إرسال للمراجعة'}</button>
    </form>`;
}
function bindLandForm(pg, v = {}) {
  const { esc } = H; const form = pg.querySelector('#landForm'), chk = pg.querySelector('#plotChk');
  meta().then((m) => {
    form.plan.insertAdjacentHTML('beforeend', (m.plans || []).map((p) => `<option value="${esc(p.slug)}">مشروع ${esc(p.name)}</option>`).join(''));
    form.project.insertAdjacentHTML('beforeend', m.projects.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join(''));
    form.land_type.insertAdjacentHTML('beforeend', m.types.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join(''));
    if (v.plan) form.plan.value = v.plan; if (v.projectId) form.project.value = v.projectId; if (v.typeId) form.land_type.value = v.typeId;
    check();
  }).catch(() => {});
  // the plot number is checked against the project's interactive plan while typing
  let t = 0, seq = 0;
  const check = () => {
    clearTimeout(t);
    pg.querySelector('.ifother').hidden = !!form.plan.value;
    const plan = form.plan.value, n = form.land_number.value.trim();
    if (!plan || !n) { chk.hidden = true; return; }
    t = setTimeout(async () => {
      const my = ++seq;
      try {
        const r = await api('plotcheck', { plan, n }); if (my !== seq) return;
        chk.hidden = false;
        chk.className = 'plotchk ' + (!r.exists ? 'bad' : r.listed && !v.onPlan ? 'warn' : 'ok');
        chk.textContent = !r.exists ? '⚠ هذا الرقم غير موجود في مخطط المشروع — تأكد من رقم القطعة'
          : r.listed && !v.onPlan ? 'ℹ️ هذه القطعة معروضة على المخطط مسبقاً' : `✓ القطعة موجودة في المخطط${r.ft ? ' (' + Math.round(r.ft).toLocaleString('en-US') + ' قدم²)' : ''} — تظهر عليه بعد الموافقة`;
        if (r.exists && r.ft && !form.area.value) form.area.value = Math.round(r.ft);
      } catch { chk.hidden = true; }
    }, 350);
  };
  form.plan.addEventListener('change', check); form.land_number.addEventListener('input', check);
  return form;
}
function readForm(form) {
  const f = Object.fromEntries(new FormData(form)); delete f.pfile;
  if (f.plan) delete f.project;
  return f;
}
function formError(form, f) {
  if ((f.title || '').trim().length < 3) return 'اكتب عنواناً للإعلان';
  if (!f.area) return 'اكتب مساحة الأرض';
  if (!f.price) return 'اكتب السعر';
  return '';
}

export function addLandPage(pre = '') {
  const u = session.user() || {}, n = String(pre || '').split('|')[1] || '';
  return `<div class="pad acc">
    <div class="acc-hero"><h2>أضف أرضك للبيع</h2><p>تُراجع الإدارة طلبك، وتظهر الأرض في التطبيق بعد الموافقة. إذا اخترت المشروع ورقم القطعة تظهر أيضاً على المخطط التفاعلي.</p></div>
    <button class="btn ghost block" type="button" data-pmap>${H.I.map || ''} اختر القطعة من مخططات المشاريع</button>
    ${landFormHTML({ phone: u.phone || '', number: n })}
  </div>`;
}
export async function initAddLand(pg, pre = '') {
  const { toast } = H; const [plan, pn] = String(pre || '').split('|');
  const form = bindLandForm(pg, { plan }), err = pg.querySelector('#landErr'), go = pg.querySelector('#landGo');
  const grid = pg.querySelector('#pgrid'), file = pg.querySelector('#pfile');
  if (pn) form.title.value = `قطعة رقم ${pn} · ${(H.projName && H.projName(plan)) || ''}`.replace(/ · $/, '');
  const photos = [];   // { data (jpeg data url), id (after upload) }
  const draw = () => {
    grid.querySelectorAll('.pth').forEach((x) => x.remove());
    grid.insertAdjacentHTML('afterbegin', photos.map((p, i) => `<div class="pth"><img src="${p.data}" alt="">${i === 0 ? '<i>الغلاف</i>' : ''}<button type="button" data-rm="${i}" aria-label="حذف">✕</button></div>`).join(''));
    grid.querySelector('.padd').hidden = photos.length >= 10;
  };
  grid.onclick = (e) => { const b = e.target.closest('[data-rm]'); if (b) { photos.splice(+b.dataset.rm, 1); draw(); } };
  file.onchange = async () => {
    for (const f of [...file.files].slice(0, 10 - photos.length)) { try { photos.push({ data: await resizePhoto(f) }); draw(); } catch { toast('تعذّر قراءة إحدى الصور'); } }
    file.value = '';
  };
  form.onsubmit = async (e) => {
    e.preventDefault(); err.hidden = true;
    const f = readForm(form); const bad = formError(form, f);
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    go.disabled = true;
    try {
      for (let i = 0; i < photos.length; i++) {
        if (photos[i].id) continue;
        go.textContent = `رفع الصور ${i + 1}/${photos.length}…`;
        photos[i].id = (await api('upload', { data: photos[i].data })).id;
      }
      go.textContent = 'جارِ الإرسال…';
      await api('submit', { ...f, photos: photos.map((p) => p.id) });
      toast('تم إرسال الطلب ✓ سيظهر بعد موافقة الإدارة');
      H.closeTop(); setTimeout(() => H.pushPage('account'), 280);
    } catch (ex) { err.textContent = ex.message; err.hidden = false; go.disabled = false; go.textContent = 'إرسال للمراجعة'; }
  };
}

/* ================= admin ================= */
const ADM = { tab: 'pending' };
export function admTab(t) { ADM.tab = t; }
const admCache = new Map();   // id → card, for the detail page
function admCard(x) {
  const { esc, money } = H; admCache.set(String(x.id), x);
  return `<div class="mine adm" data-aad="${x.id}">
    ${x.photos[0] ? `<img src="${esc(x.photos[0])}" alt="" loading="lazy">` : '<div class="noimg"></div>'}
    <div><b class="notr">${esc(x.title)}</b><span>${x.area ? money(x.area) + ' قدم²' : ''}${x.price ? ' · ' + money(x.price) + ' د.إ' : ''}</span>
      <span class="notr">${x.owner ? esc(x.owner.name) : ''}${x.project ? ' · ' + esc(x.project) : ''}${x.number ? ' · قطعة ' + esc(x.number) : ''}</span>
      <span class="pills"><i class="pill ${REVIEW[x.review][1]}">${REVIEW[x.review][0]}</i>${agePill(x)}${x.featured ? '<i class="pill star">⭐ مميز</i>' : ''}${x.onPlan ? '<i class="pill plan">على المخطط</i>' : ''}</span></div>
    <i class="chev">‹</i></div>`;
}
export function adminPage() {
  return `<div class="pad acc">
    <div class="seg four"><button data-atab="pending">الطلبات <em id="cPending"></em></button><button data-atab="publish">المعروضة</button><button data-atab="draft">المرفوضة</button>${(session.user() || {}).admin ? '<button data-atab="verify">التوثيق <em id="cVerify"></em></button>' : ''}<button data-atab="advs">الصور <em id="cAdv"></em></button><button data-atab="deals">الصفقات <em id="cDeal"></em></button><button data-atab="users">المستخدمون</button>${(session.user() || {}).admin ? '<button data-atab="reports">البلاغات <em id="cRep"></em></button>' : ''}</div>
    <div id="admSearch" hidden><input class="srch" id="admQ" placeholder="ابحث بالاسم أو البريد أو رقم الجوال…"></div>
    <div id="admList"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div>
  </div>`;
}
export function initAdmin(pg) {
  const { esc, money, I } = H;
  const list = pg.querySelector('#admList'), q = pg.querySelector('#admQ');
  const load = async () => {
    pg.querySelectorAll('[data-atab]').forEach((b) => b.classList.toggle('on', b.dataset.atab === ADM.tab));
    pg.querySelector('#admSearch').hidden = ADM.tab !== 'users';
    list.innerHTML = '<div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div>';
    try {
      if (ADM.tab === 'advs') { await renderAdvReqs(list, pg.querySelector('#cAdv')); }
      else if (ADM.tab === 'deals') { const n = await renderDealReqs(list); const c = pg.querySelector('#cDeal'); if (c) c.textContent = n ? `(${n})` : ''; }
      else if (ADM.tab === 'verify') {
        const j = await api('adm_verifs', { status: 'pending' });
        const c = pg.querySelector('#cVerify'); if (c) c.textContent = j.pending ? `(${j.pending})` : '';
        list.innerHTML = j.items.length ? j.items.map((u) => `<div class="vreq" data-uid="${u.id}">
            <b>${esc(u.verify.company)}</b><span>${esc(u.verify.city)} · ${esc(u.verify.name)}</span>
            <span><a href="tel:${esc(u.verify.phone)}" dir="ltr">${esc(u.verify.phone)}</a> · ${esc(u.email)}</span>
            <span class="muted">${new Date(u.verify.t).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-AE')}</span>
            <div class="admact"><button class="btn wa" data-vok="${u.id}">✓ توثيق (+500 نقطة)</button><button class="btn ghost" data-vno="${u.id}">✕ رفض</button></div></div>`).join('')
          : '<p class="muted">لا توجد طلبات توثيق.</p>';
      } else if (ADM.tab === 'reports') {
        const j = await api('adm_reports');
        const open = j.items.filter((r) => !r.done).length; const c = pg.querySelector('#cRep'); if (c) c.textContent = open ? `(${open})` : '';
        const K = { msg: 'رسالة في المجموعة', land: 'إعلان أرض', user: 'عضو' };
        list.innerHTML = j.items.length ? j.items.map((r) => `<div class="vreq${r.done ? ' done' : ''}" data-rep="${r.n}">
            <b>#${r.n} · ${K[r.kind] || r.kind}${r.done ? ' · ✓ تمت المراجعة' : ''}</b>
            <span class="notr">«${esc(r.what)}»</span>
            <span>صاحب المحتوى: <b class="notr">${esc(r.authorName)}</b> · المُبلِّغ: <span class="notr">${esc(r.byName)}</span></span>
            ${r.reason ? `<span>السبب: <span class="notr">${esc(r.reason)}</span></span>` : ''}
            <span class="muted">${new Date(r.t * 1000).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-AE')}${r.exists ? '' : ' · المحتوى محذوف'}</span>
            <div class="admact">${r.kind === 'msg' && r.exists ? `<button class="btn ghost" data-repdelmsg="${r.id}">حذف الرسالة</button>` : ''}${r.kind === 'land' && r.exists ? `<button class="btn ghost" data-repdelad="${r.id}">حذف الإعلان</button>` : ''}${r.author ? `<button class="btn ghost" data-repban="${r.author}">إيقاف الحساب</button>` : ''}${r.done ? '' : `<button class="btn wa" data-repdone="${r.n}">✓ تمت المراجعة</button>`}</div></div>`).join('')
          : '<p class="muted">لا توجد بلاغات.</p>';
      } else if (ADM.tab === 'users') {
        const j = await api('adm_users', { q: q.value.trim() });
        list.innerHTML = j.items.length ? j.items.map((u) => `<div class="strow" data-auser="${u.id}">${u.avatar ? `<img class="stav" src="${esc(u.avatar)}" alt="">` : `<div class="stav">${esc((u.name || u.email || '?').charAt(0).toUpperCase())}</div>`}
          <div class="stinfo"><b>${esc(shownName(u) || '—')} ${u.verified ? I.verified : ''}</b><span class="stmail"><bdi>${esc(u.email)}</bdi></span>
          <span class="stperms">${u.admin ? '<i class="adm">مدير</i>' : ''}${(u.staff || []).length ? '<i class="emp">موظف</i>' : ''}${u.banned ? '<i class="ban">موقوف</i>' : ''}<i>${u.ads} إعلان</i><i>${u.admin ? '∞' : u.points} نقطة</i>${u.google ? '<i>جوجل</i>' : ''}</span></div><i class="chev">‹</i></div>`).join('')
          : '<p class="muted">لا يوجد مستخدمون.</p>';
      } else {
        const j = await api('adm_ads', { status: ADM.tab });
        const c = pg.querySelector('#cPending'); if (c) c.textContent = j.counts.pending ? `(${j.counts.pending})` : '';
        list.innerHTML = j.items.length ? j.items.map(admCard).join('') : `<p class="muted">لا توجد إعلانات هنا.</p>`;
      }
    } catch (e) { list.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  };
  pg.querySelectorAll('[data-atab]').forEach((b) => { b.onclick = () => { ADM.tab = b.dataset.atab; load(); }; });
  list.addEventListener('click', async (e) => {
    const rb = e.target.closest('[data-repdelmsg],[data-repdelad],[data-repban],[data-repdone]');
    if (rb) {
      const d = rb.dataset;
      try {
        if (d.repdelmsg) { if (!(await uiConfirm('حذف هذه الرسالة من المجموعة؟', { danger: true }))) return; await api('group_delete', { id: +d.repdelmsg }); }
        else if (d.repdelad) { if (!(await uiConfirm('حذف هذا الإعلان؟', { danger: true }))) return; await api('adm_delete', { id: +d.repdelad }); }
        else if (d.repban) { if (!(await uiConfirm('إيقاف حساب صاحب المحتوى؟ تُخفى إعلاناته ولا يستطيع الدخول.', { title: 'إيقاف الحساب', ok: 'إيقاف', danger: true }))) return; await api('adm_ban', { id: +d.repban, on: '1' }); }
        else if (d.repdone) { await api('adm_report_done', { n: +d.repdone }); }
        H.toast('تم'); load();
      } catch (ex) { H.toast(ex.message); }
      return;
    }
    if (await advReqClick(e, load)) return;
    if (await dealReqClick(e, list, load)) return;
    const ok = e.target.closest('[data-vok]'), no = e.target.closest('[data-vno]'); if (!ok && !no) return;
    e.stopPropagation();
    const id = (ok || no).dataset.vok || (ok || no).dataset.vno;
    let note = '';
    if (no) { note = await uiPrompt('سبب الرفض يظهر لصاحب الطلب — اختياري', '', { title: 'رفض الطلب', ok: 'رفض', danger: true, multiline: true, placeholder: 'مثال: الصور غير واضحة' }); if (note === null) return; }
    try { await api('adm_verify', { id, approve: ok ? '1' : '0', note }); H.toast(ok ? 'تم توثيق الحساب وإضافة 500 نقطة ✓' : 'تم رفض الطلب'); load(); }
    catch (ex) { H.toast(ex.message); }
  });
  let qt = 0; q.oninput = () => { clearTimeout(qt); qt = setTimeout(load, 350); };
  pg.addEventListener('oay:refresh', load);
  load();
}
export function admAdPage(id) {
  const x = admCache.get(String(id)); if (!x) return '';
  const { esc, money } = H;
  const rows = [['صاحب الإعلان', x.owner ? `${x.owner.name} · ${x.owner.email}` : ''], ['جواله', x.ownerPhone], ['المشروع', x.project], ['رقم الأرض', x.number],
    ['المخطط التفاعلي', x.planMsg || (x.plan ? 'سيُضاف عند الموافقة' : '')], ['التاريخ', new Date(x.date).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-AE')]].filter((r) => r[1]);
  return `<div class="ogal">${x.photos.length ? x.photos.map((s) => `<img src="${esc(s)}" alt="" loading="lazy" data-web="${esc(s)}">`).join('') : '<div class="noimg"></div>'}</div>
    <div class="pad acc">
      <span class="pills"><i class="pill ${REVIEW[x.review][1]}">${REVIEW[x.review][0]}</i>${featPills(x)}${x.onPlan ? '<i class="pill plan">على المخطط</i>' : ''}</span>
      <div class="inst">${rows.map((r) => `<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>
      <div class="admact">
        ${x.review !== 'approved' ? '<button class="btn wa" data-act="approve">✓ موافقة وعرض</button>' : ''}
        ${x.review !== 'rejected' ? `<button class="btn ghost" data-act="reject">✕ ${x.review === 'approved' ? 'إخفاء' : 'رفض'}</button>` : ''}
        <button class="btn ghost" data-act="feature">${x.featured ? 'إلغاء التمييز' : '⭐ تمييز دائم'}</button>
        <button class="btn ghost" data-act="pkg">🎞️ باقة (أسبوع / شهر / سلايدر)</button>
        <button class="btn ghost danger" data-act="delete">${ei('trash')} حذف</button>
        ${x.owner ? `<button class="btn ghost" data-auser="${x.owner.id}">${ei('user')} ملف صاحب الإعلان</button>` : ''}
      </div>
      <h2 class="h2">تعديل الإعلان</h2>
      ${landFormHTML({ ...x, phone: x.ownerPhone }, true)}
    </div>`;
}
export function initAdmAd(pg, id) {
  const { toast } = H; const x = admCache.get(String(id)); if (!x) return;
  const form = bindLandForm(pg, x), err = pg.querySelector('#landErr'), go = pg.querySelector('#landGo');
  const done = (msg) => { toast(msg); document.querySelectorAll('.page').forEach((p) => p.dispatchEvent(new Event('oay:refresh'))); H.closeTop(); };
  pg.querySelector('.admact').onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act; b.disabled = true;
    try {
      if (act === 'approve') { const r = await api('adm_review', { id, approve: '1' }); done('تمت الموافقة ✓' + (r.planMsg ? ' — ' + r.planMsg : '')); }
      else if (act === 'reject') { const note = await uiPrompt('سبب الرفض يظهر لصاحب الطلب — اختياري', '', { title: 'رفض الطلب', ok: 'رفض', danger: true, multiline: true, placeholder: 'مثال: الصور غير واضحة' }) ; if (note === null) { b.disabled = false; return; } await api('adm_review', { id, approve: '0', note }); done('تم'); }
      else if (act === 'pkg') { const pkg = await pickPackage(x); if (!pkg) { b.disabled = false; return; } await api('adm_feature', { id, pkg }); done('تم تفعيل الباقة ⭐'); }
      else if (act === 'feature') { await api('adm_feature', { id, on: x.featured ? '0' : '1' }); done(x.featured ? 'تم إلغاء التمييز' : 'تم تمييز الإعلان ⭐'); }
      else if (act === 'delete') { if (!(await uiConfirm('حذف هذا الإعلان نهائياً من التطبيق؟', { danger: true }))) { b.disabled = false; return; } await api('adm_delete', { id }); done('تم حذف الإعلان'); }
    } catch (ex) { toast(ex.message); b.disabled = false; }
  };
  form.onsubmit = async (e) => {
    e.preventDefault(); err.hidden = true;
    const f = readForm(form); const bad = formError(form, f);
    if (bad) { err.textContent = bad; err.hidden = false; return; }
    go.disabled = true; go.textContent = 'جارِ الحفظ…';
    try { await api('adm_save', { id, ...f }); done('تم حفظ التعديلات ✓'); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; go.disabled = false; go.textContent = 'حفظ التعديلات'; }
  };
}
export const TPLS = { oy: 'قالب عمر الياسي', ar: 'قالب عبد الرحمن', co: 'قالب الشركة', gr: 'قالب عبادة', aya: 'قالب أمل', ayk: 'قالب آية كامل', wr: 'قالب لين واتس أب', wi: 'قالب لين إنستجرام', bh: 'قالب نهيان الياسي', bw: 'قالب نهيان واتس أب', sm: 'قالب سمر إنستجرام', sg: 'قالب سمر الذهبي' };
export const STAFF = { chats: 'المحادثات الخاصة', leads: 'متابعة العملاء وسجل التواصل', viewings: 'مواعيد المعاينة', listings: 'مراجعة الإعلانات وطلبات الشراء', news: 'الأخبار والدليل', push: 'الإشعارات الموجّهة', report: 'التقرير الأسبوعي', payplan: 'إرسال خطة السداد', design: 'تصميم البوستات', owners: 'رؤية اسم مالك الأرض', plots: 'إضافة / تعديل القطع (الحالة والسعر والدفعات)' };
/** WhatsApp to a member's own number; without one, WhatsApp asks whom to send it to */
const waTo = (ph, text) => { let d = String(ph || '').replace(/\D/g, '').replace(/^00/, ''); if (/^0\d{9}$/.test(d)) d = '971' + d.slice(1); return `https://wa.me/${d}?text=${encodeURIComponent(text)}`; };
export const ROLES = { staff: 'موظف', mgr: 'مدير', mkt: 'مدير تسويق' };
/** ready-made permission sets, so a new team member gets the right ones (and nothing more) */
const PRESETS = {
  sales: { name: 'موظف مبيعات', role: 'staff', perms: ['leads', 'viewings', 'payplan', 'owners'] },
  design: { name: 'مصمم', role: 'staff', perms: ['design'] },
  mkt: { name: 'مدير تسويق', role: 'mkt', perms: ['design', 'news', 'push', 'report', 'listings'] },
  mgr: { name: 'مدير', role: 'mgr', perms: ['leads', 'viewings', 'listings', 'report', 'payplan', 'design', 'owners', 'plots', 'push'] },
};
/* ---------- the office team (admin only) ---------- */
export function staffPage() { return '<div class="pad acc" id="staffl"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div>'; }
export async function initStaff(pg) {
  const { esc } = H; const box = pg.querySelector('#staffl');
  try {
    const j = await api('adm_staff_list');
    box.innerHTML = `<div class="ccard"><b>فريق المكتب</b><p class="muted">لإضافة موظف: أنشئ حسابه مباشرة من الأسفل، أو أرسل له رابط دعوة ليسجّل بنفسه.</p></div>
      ${j.items.length ? `<div class="sthead"><span>أعضاء الفريق</span> <b>${j.items.length}</b></div>` + j.items.map((u) => { const st = u.staff || [];
        return `<div class="strow st3" data-auser="${u.id}">
        <div class="sttop">${u.avatar ? `<img class="stav" src="${esc(u.avatar)}" alt="">` : `<div class="stav">${esc((u.name || '?').charAt(0).toUpperCase())}</div>`}
          <div class="stinfo"><b>${esc(u.name)}</b><span class="stmail"><bdi>${esc(u.email)}</bdi></span></div>
          <i class="strole r-${esc(u.role || 'staff')}">${esc(ROLES[u.role] || 'موظف')}</i><i class="chev">‹</i></div>
        ${st.length ? `<div class="stlbl">الصلاحيات <small>${st.length}</small></div><div class="stperms">${st.map((k) => `<i>${esc(STAFF[k] || k)}</i>`).join('')}</div>` : '<div class="stlbl muted">لا توجد صلاحيات بعد</div>'}
        ${st.includes('design') ? `<div class="sttpl"><span>🖼️ القوالب</span><b>${(u.tpl && u.tpl.length ? u.tpl : ['oy']).map((k) => esc(TPLS[k] || k)).join(' · ')}</b></div>` : ''}</div>`; }).join('') : '<p class="muted">لا يوجد موظفون بعد.</p>'}
      <form class="ccard mkbox" id="mkForm" autocomplete="off"><b>${ei('user')} إنشاء حساب موظف مباشرة</b><p class="muted">اكتب البيانات واختر الوظيفة، ويعمل الحساب فوراً. يمكنك تعديل الصلاحيات لاحقاً من ملف الموظف.</p>
        <label class="ppname">الاسم<input name="name" maxlength="80" required></label>
        <label class="ppname">البريد الإلكتروني (اسم المستخدم)<input name="email" type="email" dir="ltr" maxlength="120" autocomplete="off" autocapitalize="none" required></label>
        <label class="ppname">رقم الجوال${phoneField('phone', '', 'maxlength="16"')}</label>
        <label class="ppname">كلمة المرور (8 أحرف على الأقل)<input name="password" type="text" dir="ltr" minlength="8" maxlength="200" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
        <div class="presets">${Object.entries(PRESETS).map(([k, x]) => `<button type="button" class="btn ghost sm" data-mkrole="${k}">${x.name}</button>`).join('')}</div>
        <button class="btn gold block" type="submit">＋ إنشاء الحساب</button></form>
      <button class="btn primary block" id="pickStaff">${ei('user')} اختيار موظف من المستخدمين</button>
      <div class="ccard invbox"><b>${ei('share')} رابط دعوة موظف</b><p class="muted">أرسل الرابط للموظف — يسجّل حساباً واحداً فقط عن طريقه ويحصل مباشرة على الصلاحيات التي تختارها هنا. كل رابط يُستخدم مرة واحدة.</p>
        ${Object.entries(STAFF).filter(([k]) => k !== 'chats').map(([k, v]) => `<label class="nrow"><span>${v}</span><input type="checkbox" class="nchk" data-iperm="${k}" ${k === 'payplan' ? 'checked' : ''}></label>`).join('')}
        <label class="ppname">اسم الموظف (للتذكير، اختياري)<input id="invNote" maxlength="60"></label>
        <button class="btn gold block" id="invNew">＋ إنشاء رابط دعوة</button>
        <div id="invList"></div></div>`;
    const mk = box.querySelector('#mkForm'); let mkRole = '';
    mk.onclick = (e) => { const b = e.target.closest('[data-mkrole]'); if (!b) return; e.stopPropagation(); mkRole = b.dataset.mkrole; mk.querySelectorAll('[data-mkrole]').forEach((x) => x.classList.toggle('on', x === b)); };
    mk.onsubmit = async (e) => {
      e.preventDefault(); if (!mkRole) { H.toast('اختر وظيفة الموظف'); return; }
      const b = mk.querySelector('[type=submit]'), x = PRESETS[mkRole]; b.disabled = true;
      try {
        await api('adm_make', { name: mk.elements.name.value.trim(), email: mk.elements.email.value.trim(), password: mk.elements.password.value, phone: mk.elements.phone.value, role: x.role, perms: x.perms });
        H.toast('تم إنشاء الحساب ✓ يمكن للموظف تسجيل الدخول الآن'); await initStaff(pg);
      } catch (ex) { H.toast(ex.message); b.disabled = false; }
    };
    box.querySelector('#pickStaff').onclick = (e) => { e.stopPropagation(); ADM.tab = 'users'; H.pushPage('admin'); };
    const invLink = (code) => `${APP_URL}?inv=${code}`;
    const invText = (code) => `مرحباً 👋\nهذه دعوتك للانضمام إلى فريق *عمر الياسي للعقارات* في التطبيق.\n\n${ei('share')} سجّل حسابك من الرابط:\n${invLink(code)}\n\nأو من تطبيق الأندرويد: تسجيل الدخول ← لديك كود دعوة موظف؟ ← اكتب الكود: *${code}*\n\nالرابط لحساب واحد فقط.`;
    const list = box.querySelector('#invList');
    const loadInv = async () => {
      try {
        const r = await api('adm_invites');
        list.innerHTML = r.items.length ? `<h4 class="lh">الدعوات</h4>${r.items.map((x) => `<div class="invrow${x.used ? ' used' : ''}">
            <div><b dir="ltr">${esc(x.code)}</b>${x.note ? ` · ${esc(x.note)}` : ''}<small>${x.used ? `✓ سجّل بها: ${esc(x.user)}` : 'لم تُستخدم بعد'} · ${(x.perms || []).map((k) => esc(r.labels[k] || k)).join('، ')}</small></div>
            ${x.used ? '' : `<span class="rowbtns"><button class="btn sm wa" data-invsend="${esc(x.code)}">إرسال</button><button class="btn sm" data-invcopy="${esc(x.code)}">نسخ</button><button class="btn sm danger" data-invdel="${esc(x.code)}">حذف</button></span>`}</div>`).join('')}` : '';
      } catch (e) { list.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    };
    box.querySelector('#invNew').onclick = async (e) => {
      e.stopPropagation(); const b = e.currentTarget;
      const perms = [...box.querySelectorAll('[data-iperm]')].filter((c) => c.checked).map((c) => c.dataset.iperm);
      if (!perms.length) { H.toast('اختر صلاحية واحدة على الأقل'); return; }
      b.disabled = true;
      try { const r = await api('adm_invite_new', { perms, note: box.querySelector('#invNote').value.trim() }); box.querySelector('#invNote').value = ''; await loadInv(); { const a = document.createElement('a'); a.href = waTo('', invText(r.code)); a.dataset.ext = ''; document.body.appendChild(a); a.click(); a.remove(); } }
      catch (ex) { H.toast(ex.message); }
      b.disabled = false;
    };
    list.onclick = async (e) => {
      const s = e.target.closest('[data-invsend]'), c = e.target.closest('[data-invcopy]'), d = e.target.closest('[data-invdel]'); if (!s && !c && !d) return;
      e.stopPropagation();
      if (s) { const a = document.createElement('a'); a.href = waTo('', invText(s.dataset.invsend)); a.dataset.ext = ''; document.body.appendChild(a); a.click(); a.remove(); return; }
      if (c) { try { await navigator.clipboard.writeText(invText(c.dataset.invcopy)); H.toast('تم نسخ الدعوة — الصقها في أي محادثة'); } catch { H.toast(invLink(c.dataset.invcopy)); } return; }
      if (d && (await uiConfirm('حذف رابط الدعوة؟ لن يعمل بعد ذلك.', { danger: true }))) { try { await api('adm_invite_del', { code: d.dataset.invdel }); loadInv(); } catch (ex) { H.toast(ex.message); } }
    };
    loadInv();
  } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
export function admUserPage() {
  return `<div class="pad acc" id="auser"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div>`;
}
export async function initAdmUser(pg, id) {
  const { esc, toast } = H; const box = pg.querySelector('#auser');
  const me = session.user() || {}; let phone0;
  const draw = (j) => {
    const u = j.user;
    box.innerHTML = `${profileHead(u, { status: !!me.admin, actions: true, pending: !!me.admin, canPic: !!j.canPic })}
      ${me.admin && u.verify ? `<div class="vreq"><b>طلب التوثيق: ${u.verify.status === 'approved' ? 'موثّق ✓' : u.verify.status === 'pending' ? 'قيد المراجعة' : 'مرفوض'}</b>
        <span>${esc(u.verify.company)} · ${esc(u.verify.city)} · ${esc(u.verify.name)} · <a href="tel:${esc(u.verify.phone)}" dir="ltr">${esc(u.verify.phone)}</a></span>
        ${u.verify.status === 'pending' ? `<div class="admact"><button class="btn wa" data-vok2="1">✓ توثيق (+500 نقطة)</button><button class="btn ghost" data-vno2="1">✕ رفض</button></div>` : u.verify.status === 'approved' ? `<button class="btn ghost danger" data-vno2="1">إلغاء التوثيق</button>` : ''}</div>` : ''}
      ${me.admin ? `<div class="ccard identbox"><h4 class="lh">✏️ الاسم ورقم الجوال والتوثيق</h4>
        <label class="lbl">الاسم الظاهر</label><input class="srch" data-iname value="${esc(u.name || '')}" maxlength="80">
        <label class="lbl">رقم الجوال</label>${phoneField('iphone', u.phone || '', 'maxlength="16"')}
        <label class="nrow"><span>حساب موثّق ✓</span><input type="checkbox" class="nchk" data-iver ${u.verified ? 'checked' : ''}></label>
        <button class="btn primary block" data-isave>حفظ البيانات</button></div>` : ''}
      ${me.admin && !u.admin ? `<div class="ccard" id="credBox"><h4 class="lh">🔑 بيانات الدخول</h4>
        <div class="apcred"><span>اسم المستخدم<i class="notr" dir="ltr">${esc(u.email)}</i></span></div>
        <p class="muted">كلمات المرور محفوظة مشفّرة ولا يمكن عرضها. إذا نسيها صاحب الحساب، أنشئ له كلمة مرور جديدة وأرسلها إليه.${u.google ? ' هذا الحساب مربوط بجوجل، ويمكنه الدخول به بدون كلمة مرور.' : ''}</p>
        <button class="btn gold block" data-newpass>إنشاء كلمة مرور جديدة</button></div>` : ''}
      ${me.admin ? `<div class="admact">
        <button class="btn gold" data-pts="70">＋ 70 نقطة (تمييز إعلان)</button>
        <button class="btn ghost" data-pts="custom">± نقاط بعدد آخر</button>
        ${u.admin ? '' : `<button class="btn ghost ${u.banned ? '' : 'danger'}" data-ban="${u.banned ? '0' : '1'}">${u.banned ? 'رفع الإيقاف' : '⛔ إيقاف الحساب'}</button>`}
      </div>
      ${u.admin ? '' : `<div class="ccard staffbox"><h4 class="lh">🧑‍💼 موظف في فريق المكتب</h4><p class="muted">اختر ما يستطيع هذا الحساب فعله نيابةً عن الإدارة. الرسائل التي يرسلها للعملاء تظهر باسم «عمر الياسي للعقارات».</p>
        <h4 class="lh">قالب جاهز</h4><div class="presets">${Object.entries(PRESETS).map(([k, x]) => `<button type="button" class="btn ghost sm" data-preset="${k}">${x.name}</button>`).join('')}</div>
        <p class="muted rolehint">يختار القالب الصفة والصلاحيات المناسبة، ويمكنك تعديلها بعد ذلك قبل الحفظ.</p>
        <h4 class="lh">الصفة</h4><div class="seg rolepick">${Object.entries(ROLES).map(([k, v]) => `<button type="button" data-role="${k}" class="${(u.role && u.role !== 'admin' ? u.role : 'staff') === k ? 'on' : ''}">${v}</button>`).join('')}</div>
        <p class="muted rolehint">المدير يرى «نشاط الفريق» والرسائل الخاصة مع العملاء، والموظف يرى المجموعة العامة فقط. تصاميم المدير ومدير التسويق تصل كإشعار لباقي الفريق.</p>
        ${Object.entries(STAFF).filter(([k]) => k !== 'chats').map(([k, v]) => `<label class="nrow"><span>${v}</span><input type="checkbox" class="nchk" data-perm="${k}" ${(u.staff || []).includes(k) ? 'checked' : ''}></label>`).join('')}
        <div class="tplbox"${(u.staff || []).includes('design') ? '' : ' hidden'}><h4 class="lh">🖼️ القوالب التي يصمم بها</h4><p class="muted">اختر قالباً أو أكثر — لا تظهر له إلا هذه القوالب.</p>
          ${Object.entries(TPLS).map(([k, v]) => `<label class="nrow"><span>${v}</span><input type="checkbox" class="nchk" data-tpl="${k}" ${(u.tpl && u.tpl.length ? u.tpl : ['oy']).includes(k) ? 'checked' : ''}></label>`).join('')}</div>
        <button class="btn primary block" data-savestaff>حفظ الصلاحيات</button></div>`}` : ''}
      ${can('listings') ? `<button class="btn block wbtn" data-wallet="${u.id}">💼 محفظة ${esc(shownName(u) || '')}</button>` : ''}
      <h2 class="h2">إعلاناته (${j.ads.length})</h2>
      ${j.ads.length ? j.ads.map(admCard).join('') : '<p class="muted">لا توجد إعلانات.</p>'}
      ${me.admin || me.role === 'mgr' ? '<h2 class="h2">نشاطاته</h2><div id="uAct" class="uact"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div>' : ''}`;
    phone0 = (box.querySelector('[name="iphone"]') || {}).value;   // sent only when it was changed
    const act = box.querySelector('#uAct');
    if (act) api('adm_audit', { user: id }).then((r) => {
      const K = r.kinds || {}, d = (t) => new Date(t).toLocaleString('ar-AE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      act.innerHTML = (r.items || []).length ? r.items.slice(0, 150).map((x) => `<div class="uarow"${refAttr(x, esc)}><b>${esc(x.l || K[x.k] || x.k)}</b><span class="notr">${esc(x.x)}</span><time>${d(x.t)}</time></div>`).join('')
        : '<p class="muted">لا يوجد نشاط مسجّل بعد.</p>';
    }).catch((ex) => { act.innerHTML = `<p class="muted">${esc(ex.message)}</p>`; });
  };
  const load = async () => { try { draw(await api('adm_user', { id })); } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; } };
  box.onchange = async (e) => {
    const inp = e.target.closest('[data-upic]'), f = inp && inp.files && inp.files[0]; if (!f) return;
    const lb = inp.closest('.prof-pick'), sp = lb.querySelector('span'); lb.classList.add('busy'); sp.textContent = 'جارِ الرفع…';
    try { await api('adm_avatar', { id, data: await resizePhoto(f, 600, 0.85) }); toast('تم تحديث الصورة ✓'); if (String(id) === String(me.id)) refreshMe(); await load(); }
    catch (ex) { toast(ex.message || 'تعذّر رفع الصورة'); lb.classList.remove('busy'); sp.textContent = 'تغيير الصورة'; inp.value = ''; }
  };
  box.onclick = async (e) => {
    const rp = e.target.closest('[data-role]'); if (rp) { box.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('on', b === rp)); return; }
    const pr = e.target.closest('[data-preset]');
    if (pr) {
      const x = PRESETS[pr.dataset.preset];
      box.querySelectorAll('[data-perm]').forEach((c) => { c.checked = x.perms.includes(c.dataset.perm); });
      box.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('on', b.dataset.role === x.role));
      const tb = box.querySelector('.tplbox'); if (tb) tb.hidden = !x.perms.includes('design');
      box.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('on', b === pr));
      toast(`تم اختيار «${x.name}» — راجع الصلاحيات ثم اضغط «حفظ الصلاحيات»`); return;
    }
    if (e.target.closest('[data-savestaff]')) {
      const perms = [...box.querySelectorAll('[data-perm]')].filter((c) => c.checked).map((c) => c.dataset.perm);
      const tpl = [...box.querySelectorAll('[data-tpl]')].filter((c) => c.checked).map((c) => c.dataset.tpl);
      if (perms.includes('design') && !tpl.length) { toast('اختر قالباً واحداً على الأقل لتصميم البوستات'); return; }
      try { await api('adm_staff', { id, perms, tpl, role: (box.querySelector('[data-role].on') || {}).dataset?.role || 'staff' }); toast(perms.length ? 'تم حفظ صلاحيات الموظف ✓' : 'تمت إزالة صلاحيات الموظف'); load(); } catch (ex) { toast(ex.message); }
      return;
    }
    const np = e.target.closest('[data-newpass]');
    if (np) {
      if (!(await uiConfirm('ستتوقف كلمة المرور الحالية، ويُسجَّل خروج الحساب من كل الأجهزة.', { title: 'كلمة مرور جديدة؟', ok: 'إنشاء' }))) return;
      np.disabled = true;
      try {
        const r = await api('adm_newpass', { id }), text = `مرحباً 👋\n\nبيانات الدخول إلى تطبيق *عمر الياسي للعقارات*:\nاسم المستخدم: ${r.email}\nكلمة المرور: ${r.pass}\n\nرابط التطبيق:\n${APP_URL}\n\nننصحك بتغيير كلمة المرور بعد الدخول من: المزيد ← تعديل الملف ← كلمة المرور.`;
        box.querySelector('#credBox').innerHTML = `<h4 class="lh">🔑 بيانات الدخول</h4><div class="apcred"><b>كلمة المرور الجديدة جاهزة ✓</b><span>اسم المستخدم<i class="notr" dir="ltr">${esc(r.email)}</i></span><span>كلمة المرور<i class="notr" dir="ltr">${esc(r.pass)}</i></span>
          <a class="btn wa block" href="${esc(waTo(r.phone, text))}" data-ext>${H.I.wa} إرسال البيانات على واتساب</a><small>كلمة المرور تظهر الآن فقط — أرسلها قبل مغادرة الصفحة.</small></div>`;
      } catch (ex) { toast(ex.message); np.disabled = false; }
      return;
    }
    if (e.target.closest('[data-isave]')) {
      const ph = box.querySelector('[name="iphone"]');
      const name = (box.querySelector('[data-iname]') || {}).value || '', ver = !!(box.querySelector('[data-iver]') || {}).checked;
      if (name.trim().length < 2) { toast('اكتب الاسم'); return; }
      try { await api('adm_ident', { id, name: name.trim(), verified: ver ? '1' : '0', ...(ph && ph.value !== phone0 ? { phone: ph.value } : {}) }); toast('تم حفظ البيانات ✓'); load(); } catch (ex) { toast(ex.message); }
      return;
    }
    const vk = e.target.closest('[data-vok2]'), vn = e.target.closest('[data-vno2]');
    if (vk || vn) {
      let note = ''; if (vn) { note = await uiPrompt('اكتب السبب — اختياري', '', { title: 'السبب', ok: 'متابعة', multiline: true }); if (note === null) return; }
      try { await api('adm_verify', { id, approve: vk ? '1' : '0', note }); toast(vk ? 'تم توثيق الحساب وإضافة 500 نقطة ✓' : 'تم'); load(); } catch (ex) { toast(ex.message); }
      return;
    }
    const p = e.target.closest('[data-pts]'), b = e.target.closest('[data-ban]'); if (!p && !b) return;
    try {
      if (p) {
        let delta = 70;
        if (p.dataset.pts === 'custom') { const v = await uiPrompt('اكتب رقماً سالباً للخصم (مثال: -70)', '70', { title: 'عدد النقاط', ok: 'تطبيق', inputmode: 'text' }); if (v === null) return; delta = parseInt(v, 10) || 0; if (!delta) return; }
        await api('adm_points', { id, delta }); toast(delta > 0 ? `تمت إضافة ${delta} نقطة ✓` : `تم خصم ${-delta} نقطة`);
      } else {
        if (b.dataset.ban === '1' && !(await uiConfirm('إيقاف هذا الحساب؟ يُسجَّل خروجه وتُخفى إعلاناته المعروضة.', { danger: true, ok: 'إيقاف الحساب' }))) return;
        await api('adm_ban', { id, on: b.dataset.ban }); toast(b.dataset.ban === '1' ? 'تم إيقاف الحساب' : 'تم رفع الإيقاف');
      }
      load(); document.querySelectorAll('.page').forEach((x) => { if (x !== pg) x.dispatchEvent(new Event('oay:refresh')); });
    } catch (ex) { toast(ex.message); }
  };
  box.addEventListener('change', (e) => { const c = e.target.closest('[data-perm="design"]'); if (c) { const t = box.querySelector('.tplbox'); if (t) t.hidden = !c.checked; } });
  pg.addEventListener('oay:refresh', load);
  load();
}


/* ---------- featuring packages ---------- */
const PKGS = [
  { id: 'week', pts: 70, days: 7, name: 'تمييز أسبوع', desc: 'يظهر أولاً في القوائم مع شارة «مميز» لمدة 7 أيام' },
  { id: 'month', pts: 220, days: 30, name: 'تمييز شهر', desc: 'يظهر أولاً في القوائم مع شارة «مميز» لمدة 30 يوماً — توفير 20%' },
  { id: 'slider', pts: 150, days: 7, name: 'السلايدر الرئيسي', desc: 'يظهر في سلايدر الصفحة الرئيسية + تمييز لمدة 7 أيام' },
];
const dm = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}`; };
export const featPills = (x) => `${x.featured ? `<i class="pill star">⭐ مميز${x.featUntil ? ' حتى ' + dm(x.featUntil) : ''}</i>` : ''}${x.slider ? `<i class="pill slid">🎞️ في السلايدر حتى ${dm(x.sliderUntil)}</i>` : ''}`;
/** Bottom sheet with the packages; resolves with the chosen package id (or null). */
export async function pickPackage(x) {
  let list = PKGS; try { const m = await meta(); if (m.packages && m.packages.length) list = m.packages; } catch { /* defaults */ }
  const u = session.user() || {};
  return new Promise((done) => {
    const el = document.createElement('div'); el.className = 'pkgsheet';
    el.innerHTML = `<div class="pkgbox"><h3>اختر باقة التمييز</h3>
      <p class="muted">${u.admin ? 'حساب الإدارة: كل الباقات مجانية' : `رصيدك: <b>${u.points || 0}</b> نقطة`}${x && x.featured && x.featUntil ? ` · مميز حالياً حتى ${dm(x.featUntil)} — الباقة تُضاف للمدة` : ''}</p>
      ${list.map((k) => `<button class="pkg${k.id === 'slider' ? ' hot' : ''}" data-pkg="${k.id}" ${!u.admin && (u.points || 0) < k.pts ? 'data-low="1"' : ''}>
        <span class="pk1"><b>${k.name}</b><small>${k.desc}</small></span><span class="pk2">${u.admin ? 'مجاناً' : `<b>${k.pts}</b><small>نقطة</small>`}</span></button>`).join('')}
      <button class="btn ghost block" data-pkg="">إلغاء</button></div>`;
    const close = (v) => { el.classList.remove('in'); setTimeout(() => el.remove(), 200); done(v); };
    el.onclick = (e) => {
      if (e.target === el) return close(null);
      const b = e.target.closest('[data-pkg]'); if (!b) return;
      if (b.dataset.low) { H.toast(`رصيد نقاطك لا يكفي لهذه الباقة`); return; }
      close(b.dataset.pkg || null);
    };
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
  });
}

/* ================= approved lands from owners ================= */
export function oLandCard(x) {
  const { esc, money, I } = H;
  return `<article class="card land oland${x.age && x.age !== 'av' ? ' age-' + x.age : ''}" data-oland="${x.id}">
    <div class="ph">${x.photos[0] ? `<img loading="lazy" decoding="async" src="${esc(x.photos[0])}" alt="" onerror="this.style.opacity=0">` : ''}
      ${x.age === 'gone' ? '<span class="badge gone">محذوف</span>' : x.age === 'stale' ? '<span class="badge stale">معلقة</span>' : '<span class="badge av">للبيع</span>'}${x.featured ? `<span class="badge star">⭐ مميز</span>` : ''}${x.slider ? '<span class="badge slid">🎞️ مختار</span>' : ''}</div>
    <div class="body">
      ${advStrip(x.adv)}
      <div class="row between"><h3 class="notr">${esc(x.title)}</h3>${x.price ? `<div class="price">${money(x.price)} <small>د.إ</small></div>` : ''}</div>
      ${x.project || x.location ? `<div class="meta">${I.pin}<span>${esc(x.project || x.location)}</span></div>` : ''}
      ${x.seller ? `<div class="seller">${I.verified}<span class="notr">${esc(x.seller)}</span>${x.rating && x.rating.n ? `<span class="srate">★ ${x.rating.avg.toFixed(1)} <small>(${x.rating.n})</small></span>` : ''}</div>` : ''}
      <div class="specs">${x.area ? `<span>${I.area}${money(x.area)} قدم²</span>` : ''}${x.type ? `<span>${I.tag}${esc(x.type)}</span>` : ''}</div>
    </div></article>`;
}
export function oLandsPage() {
  const items = ownerLands();
  return `<div class="pad"><div class="list">${items.length ? items.map(oLandCard).join('') : '<div class="empty">لا توجد أراضٍ معروضة حالياً</div>'}</div></div>`;
}
export function oLandPage(x) {
  const { esc, money, I, waLink, CONTACT } = H;
  const rows = [['المشروع / المنطقة', x.project], ['نوع الأرض', x.type], ['رقم الأرض', x.number], ['المساحة', x.area ? money(x.area) + ' قدم² (' + money(x.area / 10.7639) + ' م²)' : ''],
    ['الدفعة المقدمة', x.down ? money(x.down) + ' د.إ' : ''], ['الأقساط', x.installments ? instTxt(x.installments) + (x.every ? ' · ' + everyTxt(x.every) : '') : ''], ['الموقع', x.location]].filter((r) => r[1]);
  return `${x.hiddenAs ? `<div class="hidas">هذا الإعلان غير معروض للعملاء — ${esc(x.hiddenAs)}</div>` : ''}<div class="ogal">${x.photos.length ? x.photos.map((s) => `<img src="${esc(s)}" alt="" loading="lazy" data-web="${esc(s)}">`).join('') : '<div class="noimg"></div>'}</div>
    <div class="pad">
      <h1 class="notr">${esc(x.title)}</h1>
      ${refLine(String(x.id))}
      ${can('listings') || can('report') ? `<button class="btn ghost block stbtn" data-stats="${x.id}">📊 إحصائيات الإعلان</button>` : ''}
      ${session.user() && x.by && +x.by === +session.user().id ? `<button class="btn wbtn block" data-owndeal="${x.id}">${I.wallet} سجّلها بيعاً في محفظتي</button>` : ''}
      ${x.seller ? `<div class="seller big">${I.verified}<span>${esc(x.seller)} · ${esc(x.pub ? x.pub.kind : 'مكتب عقاري')} موثّق</span></div>` : ''}
      ${x.price ? `<div class="pricebox"><div class="price big">${money(x.price)} <small>د.إ</small></div></div>` : ''}
      <div class="inst">${rows.map((r) => `<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>
      ${x.description ? `<p class="odesc notr">${esc(x.description)}</p>` : ''}
      ${x.maps ? `<a class="btn ghost block" href="${esc(x.maps)}" data-ext>${I.pin} الموقع على الخريطة</a>` : ''}
      ${x.by && !(session.user() && +x.by === +session.user().id) ? `<div class="safety"><button class="linkbtn" data-repad="${x.id}">⚑ الإبلاغ عن الإعلان</button><button class="linkbtn" data-blockadv="${x.by}">حظر المعلن</button></div>` : ''}
    </div>
    ${contactBar({ id: String(x.id), title: x.title + (x.number ? ' · رقم ' + x.number : ''), url: x.url || '', loc: x.maps || '' })}`;
}

/* ---------- safety: report a listing / block an advertiser (App Store guideline 1.2) ---------- */
export async function reportAd(id) {
  if (!session.token()) { H.toast('سجّل الدخول للإبلاغ عن الإعلان'); H.pushPage('account'); return false; }
  const why = await uiPrompt('سيصل البلاغ للإدارة وتُراجعه خلال 24 ساعة، ويختفي الإعلان من عندك.', '', { title: 'الإبلاغ عن الإعلان', ok: 'إرسال البلاغ', placeholder: 'السبب (اختياري): مضلل، احتيال، محتوى غير لائق…', multiline: true });
  if (why === null) return false;
  try { const j = await api('report', { kind: 'land', id: +id, reason: why }); await loadOwnerLands(); H.toast(j.message || 'تم إرسال البلاغ'); return true; } catch (ex) { H.toast(ex.message); return false; }
}
export async function blockAdv(uid) {
  if (!session.token()) { H.toast('سجّل الدخول لحظر المعلن'); H.pushPage('account'); return false; }
  if (!(await uiConfirm('لن تظهر لك إعلانات هذا المعلن ولا رسائله في المجموعة. يمكنك إلغاء الحظر من الإعدادات ← المحظورون.', { title: 'حظر المعلن؟', ok: 'حظر', danger: true }))) return false;
  try { await api('block', { id: +uid }); await loadOwnerLands(); H.toast('تم الحظر'); return true; } catch (ex) { H.toast(ex.message); return false; }
}
/** «المحظورون»: the members you blocked, with «إلغاء الحظر». */
export function blockedPage() { return '<div class="pad acc"><p class="muted">الأعضاء الذين حظرتهم لا تظهر لك رسائلهم في المجموعة ولا إعلاناتهم.</p><div id="blkList"><div class="ss-state"><i class="spin"></i><span>جارِ التحميل…</span></div></div></div>'; }
export async function initBlocked(pg) {
  const box = pg.querySelector('#blkList'); const { esc } = H;
  const draw = async () => {
    try {
      const j = await api('blocked');
      box.innerHTML = j.items.length ? j.items.map((u) => `<div class="strow"><div class="stinfo"><b class="notr">${esc(u.name)}</b></div><button class="btn ghost" data-unblock="${u.id}">إلغاء الحظر</button></div>`).join('') : '<p class="muted">لم تحظر أحداً.</p>';
    } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  };
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-unblock]'); if (!b) return;
    try { await api('block', { id: +b.dataset.unblock, on: '0' }); await loadOwnerLands(); H.toast('تم إلغاء الحظر'); draw(); } catch (ex) { H.toast(ex.message); }
  });
  draw();
}
