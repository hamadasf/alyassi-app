import { NEW_USER } from './firstrun.js';
import { tr, startI18n, isEn, setLang } from './i18n.js';
import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { SplashScreen } from '@capacitor/splash-screen';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { cardModel, buildLandPdf } from './card.js';
import { paintPlanLoc, paintCardLoc } from './planloc.js';
import { belowMarket, belowText } from './mktpick.js';
import { session, refreshMe, ownerLands, loadOwnerLands, api as accApi, can, isBroker, isOffice } from './owner.js';
import { initChat, refreshUnread, renderChatsTab, chatPage, initChatPage, askAbout, myChatPage, initMyChat, groupPage, initGroup, profPage, initProf, quoteToOffice } from './chat.js';
import { initNotifs, notifsPage } from './notifs.js';
import { initNews, loadNews, renderTicker, newsPage, initNewsPage } from './news.js';
import { initCalc, calcPage, initCalc2 } from './calc.js';
import { initPlanView, planViewPage, initPlanView2 } from './planview.js';
import { initAdgen, adgenPage, initAdgen2, initAdgenPick, closeAdgen, adgenWant, adwantPage, initAdwant, closeAdwant , adbatchPage, initAdbatch, renderDesign } from './adgen.js';
import { initTeam, teamPage, initTeamPage } from './team.js';
import { initSafety, backupsPage, initBackups, errsPage, initErrs, startErrorReports } from './safety.js';
import { track, deviceId } from './track.js';
import { buildCleanPlanPdf } from './cleanplan.js';
import { initPlotEdit, plotEditPage, initPlotEditPage } from './plotedit.js';
import { initLandImport, importPage, initImportPage } from './landimport.js';
import { initGrowth, mylandsPage, initMylands, invitePage, initInvite, refsPage, initRefs } from './growth.js';
import { initContact, contactBar, refLine, callbackSheet, refOf, waText } from './contact.js';
import { initViews, setBooking, bookPage, initBook, myViewsPage, initMyViews, viewsPage, initViewsAdm } from './views.js';
import { staffPage, initStaff } from './owner-ui.js';
import { initCrm, wantedPage, initWanted, wantedAddPage, initWantedAdd, alertsPage, initAlerts, leadsPage, initLeads, leadPage, initLead, apushPage, initApush, guidePage, initGuide, contactsPage, initContacts } from './crm.js';
import { initReport, reportPage, initReportPage } from './report.js';
import { initTools, verifyPage, initVerify, initMore, renderMore, profilePage, editProfilePage, initEditProfile, settingsPage, deleteAccount, doLogout, contactPage, savedPage, saved, legalPage, legalTitle, toolsPage, aboutPage, initAbout } from './more.js';
import { initOwnerUI, accountPage, initAccount, addLandPage, initAddLand, oLandsPage, oLandPage, oLandCard, adminPage, initAdmin, admAdPage, initAdmAd, admUserPage, initAdmUser, reportAd, blockAdv, blockedPage, initBlocked, admTab } from './owner-ui.js';
import { InAppBrowser, DefaultWebViewOptions, ToolbarPosition } from '@capacitor/inappbrowser';
import { openStudio as openStudioIn, closeStudio, studioOpen } from './studio.js';
import { advStrip, loadBrand } from './adv.js';
import { checkUpdate } from './update.js';
import { buildPayPlan } from './payplan.js';
import { buildLandImage } from './landimg.js';
import { initSellMod, sellPage, initSell } from './sell.js';
import { initOffers, loadOffers, onOffers, offersUnseen, offers as vOffers, isBoss, offersPage, initOffersPage } from './offers.js';
import { initFavx, syncFavs, syncFavsDaily, snapOne, favNoticeHTML, favSeen, favToast, comparePage, initComparePage } from './favx.js';
import { initMarket, marketPage, initMarketPage, marketCardHTML, fillMarketCard, editComp } from './market.js';
import { initMsgAll, initMsgAllPage, msgAllPage, showGreet } from './msgall.js';
import { initMailAdm, mailAdmPage, initMailAdmPage } from './mailadm.js';
import { initWallet, walletPage, initWalletPage, dealFromLand, dealFromOwn, homeWalletCard } from './wallet.js';
import { initStats, statsPage, initStatsPage, myStatsPage, initMyStats } from './stats.js';
import { initAdvUI, brandPage, initBrand, advMinePage, initAdvMine } from './advui.js';
import { SITE, CONTACT, LOGO, EMBLEM, ONESIGNAL_APP_ID, APP_URL } from './config.js';
import { loadAll, loadFromCache, cached, favs, STATUS, getChanges, loadChanges, addChanges, isUp, seen, offerFor, patchPlot, nameFor, projectParts } from './data.js';
import { I } from './icons.js';
import { mountRange } from './range.js';
import { initActs, openRef, seenAd, designPage, initDesignPage } from './acts.js';
import { initApply, applyPage, initApplyPage, appsPage, initAppsPage, officesPage, initOfficesPage } from './apply.js';
import { initProjMap, mapPage, initMapPage, projGeo } from './projmap.js';
import { ensureLine, lineNum, routeHref, useLine } from './line.js';
import { drawRoads } from './cover.js';
import { initExtras, noteContact, maybeAskRating, ratesPage, initRatesPage, preregPage, initPreregPage } from './extras.js';
import { uiConfirm, uiPrompt } from './dialog.js';
import { initHold, holdSlot, fillHold, holdFor } from './hold.js';
import { initOps, auditPage, initAudit, approvalsPage, initApprovals, needMktPage, initNeedMkt } from './ops.js';

const native = Capacitor.isNativePlatform();
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-US');
const money = (v) => (v ? nf.format(Math.round(v)) : '');
const DATA = () => cached() || { projects: [], lands: [] };
const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : d; };

/* ================= helpers ================= */
const waLink = (text) => `https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`;
const landUrl = (l) => `${SITE}/${l.project}/#p${l.n}`;
/** Link for messages: its WhatsApp preview shows the plot highlighted on the plan (the website page then opens the plan). */
// switched on once the website has the share page (alyassi-app-crm.php §8)
const SHARE_PAGE = true;
/** «رابط الموظف»: a team member's links carry their code — who opened it, and who signed up from it, count as theirs */
const myRef = () => { const u = session.user(); return u && u.team && u.id ? '?r=' + Number(u.id).toString(36) : ''; };
const shareUrl = (l) => (SHARE_PAGE ? `${SITE}/l/${encodeURIComponent(l.project + '-' + l.n)}${myRef()}` : landUrl(l));   // opens the app on Android (App Links), else the share page
/** a member's link was opened here: kept 30 days, handed to the server once the person is signed in */
const REF_K = 'oay:refby';
function keepRef(url, land) {
  const r = (/[?&]r=([0-9a-z]{1,8})\b/.exec(url || '') || [])[1]; if (!r) return;
  const tok = !!session.token();
  accApi('ref_hit', { r, land: land || '', open: 1 }).catch(() => {});   // counts the open; signed in → the member follows this person
  try { const o = JSON.parse(localStorage.getItem(REF_K) || 'null'); if (o && o.sent) return; localStorage.setItem(REF_K, JSON.stringify({ r, land: land || '', t: Date.now(), sent: tok ? 1 : 0 })); } catch { /* private mode */ }
}
async function sendRef() {
  let o = null; try { o = JSON.parse(localStorage.getItem(REF_K) || 'null'); } catch { /* private mode */ }
  const u = session.user();
  if (!o || o.sent || !session.token() || !u || u.team || Date.now() - o.t > 30 * 864e5) return;
  try { await accApi('ref_hit', { r: o.r, land: o.land }); localStorage.setItem(REF_K, JSON.stringify({ ...o, sent: 1 })); } catch { /* try again later */ }
}
const landMsg = (l) => waText(`قطعة رقم ${l.n} · ${l.projectName}`, shareUrl(l), refOf(l));

async function openWeb(url, title) {
  if (!native) { window.open(url, '_blank'); return; }
  try {
    await InAppBrowser.openInWebView({
      url,
      options: {
        ...DefaultWebViewOptions,
        showURL: false, showToolbar: true, toolbarPosition: ToolbarPosition.TOP,
        showNavigationButtons: false, closeButtonText: 'إغلاق', leftToRight: false,
        customWebViewUserAgent: null,
        android: { ...DefaultWebViewOptions.android, hardwareBack: true, pauseMedia: true },
      },
    });
  } catch { window.open(url, '_blank'); }
}
/** «استوديو الفيديو» (management only): the website's motion studio on its own screen inside the app (src/studio.js) */
function openStudio() { openStudioIn({ api: accApi, toast }); }
async function openExternal(url) {
  if (!native) { window.open(url, '_blank'); return; }
  try { await InAppBrowser.openInExternalBrowser({ url }); } catch { location.href = url; }
}

/* ---- recent changes ---- */
const DAY = 24 * 3600e3;
const hrs = (h) => `${h} ${h >= 3 && h <= 10 ? 'ساعات' : 'ساعة'}`;
/** raised prices are for the company's team only */
const forMe = (c) => !isUp(c) || isOffice();
/** «آخر التحديثات» and its bell: signed-in members only, and for someone new only what happened since they joined */
function myChanges() {
  const u = session.user(); if (guest() || !u) return [];
  const since = isOffice() ? 0 : +u.joined || 0;
  return getChanges().filter((c) => c.t >= since && forMe(c));
}
function recentChange(id) {
  const c = getChanges().find((x) => x.id === id && forMe(x));
  return c && Date.now() - c.t < 7 * DAY ? c : null;
}
function changeBadge(l) {
  const c = recentChange(l.id); if (!c || c.kind === 'offer') return '';
  const down = c.kind === 'price' && c.to < c.from;
  const txt = c.kind === 'new' ? 'جديدة' : c.kind === 'price' ? (down ? `${I.down} نزل السعر` : 'سعر جديد') : 'تحديث';
  return `<span class="badge upd ${down ? 'down' : c.kind === 'new' ? 'new' : ''}">${txt}</span>`;
}
function changeLine(c) {
  const st = (k) => (STATUS[k] || { label: k }).label;
  if (c.kind === 'offer') return `<b class="ofr-t">${I.flame} عرض لفترة محدودة</b>${c.to || c.from ? ` · بسعر ${money(c.to || c.from)} د.إ` : ''}${c.to && c.from > c.to ? ` <s>${money(c.from)}</s>` : ''}${c.until ? ` · حتى ${dmy(c.until)}` : ''}`;
  if (c.kind === 'new') return `أرض جديدة متاحة${c.to ? ' · ' + money(c.to) + ' د.إ' : ''}`;
  if (c.kind === 'status') return `الحالة: ${st(c.from)} ← <b>${st(c.to)}</b>`;
  const arrow = c.to < c.from ? I.down : I.up;
  return `السعر: <s>${c.from ? money(c.from) : 'للاستفسار'}</s> ← <b>${c.to ? money(c.to) + ' د.إ' : 'للاستفسار'}</b> <i class="arr ${c.to < c.from ? 'dn' : ''}">${arrow}</i>`;
}
/* ---- limited-time offers ---- */
const dmy = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
function leftText(until) {
  const ms = until - Date.now(); if (ms <= 0) return 'انتهى العرض';
  const d = Math.floor(ms / DAY), h = Math.floor((ms % DAY) / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
  if (d >= 1) return `ينتهي خلال ${d} ${d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? 'أيام' : 'يوماً'}${h ? ` و${hrs(h)}` : ''}`;
  if (h >= 1) return `ينتهي خلال ${hrs(h)}${m ? ` و${m} دقيقة` : ''}`;
  return `ينتهي خلال ${Math.max(1, m)} ${m >= 3 && m <= 10 ? 'دقائق' : 'دقيقة'}`;
}
const offerPrice = (l, o) => (o && o.price) || l.total;
const offerWas = (l, o) => { const was = l.total || o.old; return o.price && was > o.price ? was : 0; };
const offerLands = () => DATA().lands.filter(offerFor).sort((a, b) => offerFor(a).until - offerFor(b).until);
setInterval(() => document.querySelectorAll('[data-until]').forEach((el) => { el.textContent = leftText(+el.dataset.until); }), 30e3);

// a notice stays marked until it is opened, or for one day at most
function chRead() { try { return JSON.parse(localStorage.getItem('oay:chread')) || {}; } catch { return {}; } }
document.addEventListener('click', (e) => {
  const it = e.target.closest && e.target.closest('.citm[data-chr]'); if (!it) return;
  it.classList.remove('unseen');
  const rd = chRead(), cut = Date.now() - 2 * DAY;
  for (const k of Object.keys(rd)) if (rd[k] < cut) delete rd[k];   // keep the list small
  rd[it.dataset.chr] = Date.now();
  try { localStorage.setItem('oay:chread', JSON.stringify(rd)); } catch { /* private mode */ }
}, true);
/** a project's count on its card: the available plots, or — when none is offered — the sold ones / the plot count */
function availText(p) {
  const L = p.lands || [], av = p.available || L.filter((l) => l.status === 'av').length, sold = p.sold || L.filter((l) => l.status === 'sold').length;
  if (av) return `${av} متاحة`;
  if (sold) return `${sold} مباعة`;
  const n = (p.lands || []).length + (p.na || []).length; return n ? `${n} قطعة` : 'تواصل للتفاصيل';
}
/** the projects filter: a project («slug») or one part of a project sold in parts («slug~B») */
function inProj(l, v) { const [sl, pt] = v.split('~'); return l.project === sl && (!pt || (l.projectName || '').endsWith(' ' + pt)); }
function unseenCount() { const s = seen.get(); return myChanges().filter((c) => c.t > s).length; }
function updateBell() {
  const n = unseenCount() + offersUnseen(); const b = $('#bellN');
  if (b) { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; }
}
/** «من غيّرها» (the admin only): the name of whoever changed each item, under it */
async function fillChangesBy(pg) {
  if (!(session.user() || {}).admin) return;
  let by = {}; try { by = (await accApi('changes_by', {})).by || {}; } catch { return; }
  pg.querySelectorAll('[data-chby]').forEach((el) => {
    const x = by[el.dataset.chby], n = x && typeof x === 'object' ? x.n : x, u = x && typeof x === 'object' ? x.u : 0;
    // the name opens that member's profile (the management only): who added, changed or designed it
    if (n && !el.querySelector('.chby')) el.insertAdjacentHTML('beforeend', u ? `<button type="button" class="chby link" data-auser="${+u}">${I.user || ''} بواسطة: ${esc(n)} ‹</button>` : `<em class="chby">${I.user || ''} بواسطة: ${esc(n)}</em>`);
  });
}
function changesPage() {
  if (guest()) return `<div class="empty">${I.bell}<p>سجّل الدخول لمتابعة التحديثات</p><p class="sub">تصلك الإشعارات بالأراضي الجديدة وانخفاض الأسعار بعد تسجيل الدخول</p><button class="btn primary" data-account>تسجيل الدخول</button></div>`;
  const vo = isBoss() ? vOffers().map((x) => ({ t: x.t, _vo: x })) : [];   // the management and the managers: visitors' land offers too
  const items = [...myChanges(), ...vo].sort((a, b) => b.t - a.t);
  if (!items.length) return `<div class="pad changes">${notifCard()}</div><div class="empty">${I.bell}<p>لا توجد تحديثات حالياً</p><p class="sub">ستظهر هنا أي تغييرات في الأسعار أو حالة الأراضي</p></div>`;
  const fmtDay = (t) => new Date(t).toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-AE', { weekday: 'long', day: 'numeric', month: 'long' });
  let html = '', last = '';
  const rd = chRead();
  for (const c of items) {
    const day = fmtDay(c.t);
    if (day !== last) { html += `<h3 class="cday">${esc(day)}</h3>`; last = day; }
    if (c._vo) {
      const x = c._vo, unr = !x.read;
      html += `<div class="citm vo${unr ? ' unseen' : ''}" data-voffers="${x.t}"><div class="cth">${I.tag}</div>
        <div class="cb"><b>أرض معروضة من زائر · <span class="notr">${esc(x.who || '')}</span></b><span class="notr"><span dir="ltr">${esc(x.phone || '')}</span>${[x.ptype, x.region || x.city, x.price ? money(x.price) + ' د.إ' : ''].filter(Boolean).map((v) => ' · ' + esc(v)).join('')}</span></div>
        <time>${new Date(c.t).toLocaleTimeString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-AE', { hour: 'numeric', minute: '2-digit' })}</time></div>`;
      continue;
    }
    const l = DATA().lands.find((x) => x.id === c.id);
    const key = c.id + ':' + c.t, unread = !rd[key] && Date.now() - c.t < DAY;
    // the land's own thumbnail (its spot on the plan, or its photo); the kind of change as a small corner icon
    const thumb = l && (l.poly || l.pc) ? `<canvas class="cardloc" data-loc="${esc(l.id)}"></canvas>` : l && l.img ? `<img loading="lazy" src="${esc(l.img)}" alt="" onerror="this.remove()">` : '';
    html += `<div class="citm${unread ? ' unseen' : ''}" data-chr="${esc(key)}" ${l ? `data-land="${esc(c.id)}"` : ''}>
      <div class="cth${thumb ? '' : ' none'}">${thumb}<i class="ck ${c.kind}">${c.kind === 'price' ? I.tag : c.kind === 'new' || c.kind === 'offer' ? I.star : I.info}</i></div>
      <div class="cb" data-chby="${esc(c.t + '|' + c.id + '|' + c.kind)}"><b>قطعة ${esc(c.n)} · ${esc(c.projectName)}</b><span>${changeLine(c)}</span></div>
      <time>${new Date(c.t).toLocaleTimeString(document.documentElement.lang === 'en' ? 'en-GB' : 'ar-AE', { hour: 'numeric', minute: '2-digit' })}</time></div>`;
  }
  return `<div class="pad changes">${notifCard()}${html}</div>`;
}

/* ---- push notifications ---- */
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const push = {
  ready: false,
  nativeOn: false,
  initNative() {
    const go = async () => {
      const OS = (window.plugins && window.plugins.OneSignal) || (window.OneSignal && (window.OneSignal.default || window.OneSignal));
      if (!OS || !OS.initialize) return;
      try {
        OS.initialize(ONESIGNAL_APP_ID);
        // OneSignal's own in-app messages (its default English «Enable Notifications» card) never show — the app asks in its own words
        try { if (OS.InAppMessages && OS.InAppMessages.setPaused) OS.InAppMessages.setPaused(true); } catch { /* older plugin */ }
        push.os = OS; push.ready = true;
        OS.Notifications.addEventListener('click', (ev) => { setTimeout(() => openFromPush(ev), 400); });
        OS.Notifications.addEventListener('permissionChange', (granted) => { push.nativeOn = !!granted; push.render(); });
        push.nativeOn = await OS.Notifications.getPermissionAsync();
        try { if (localStorage.getItem('oay:optout')) push.nativeOn = false; } catch { /* ignore */ }
        push.render(); push.link();
        push.ask();
      } catch (e) { console.warn('push', e); }
    };
    if ((window.plugins && window.plugins.OneSignal) || window.OneSignal) go(); else document.addEventListener('deviceready', go, { once: true });
  },
  init() {
    if (native) { push.initNative(); return; }
    if (!('Notification' in window) || location.protocol !== 'https:') return;
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OS) => {
      try {
        await OS.init({
          appId: ONESIGNAL_APP_ID,
          serviceWorkerPath: new URL('sw.js', location.href).pathname.slice(1),
          serviceWorkerParam: { scope: new URL('./', location.href).pathname },
          notifyButton: { enable: false }, autoResubscribe: true,
        });
        push.ready = true; push.os = OS; push.link();
        OS.Notifications.addEventListener('permissionChange', () => setTimeout(push.render, 300));
        OS.Notifications.addEventListener('click', (ev) => openFromPush(ev));
        push.render();
      } catch (e) { console.warn('push', e); }
    });
  },
  /** ask once, when a member is signed in (notifications are for members only) */
  ask() {
    if (!native || !push.os || push.nativeOn || !session.token()) return;
    try { if (localStorage.getItem('oay:askedPush')) return; localStorage.setItem('oay:askedPush', '1'); } catch { return; }
    setTimeout(() => push.enable(), 2500);
  },
  linked: '',
  link() {
    if (!push.os) return;
    // signed in: «oay-<member>», tagged as a member — the only ones who get notifications; a phone nobody is signed in on: «dev-<random phone id>»
    const u = session.user(); const id = u && session.token() ? 'oay-' + u.id : 'dev-' + deviceId();
    if (id === push.linked) return;
    try { push.os.login(id); push.linked = id; if (id.startsWith('oay-')) { push.os.User.addTags({ mem: '1' }); push.ask(); } } catch (e) { console.warn('push link', e); }
  },
  on() {
    if (native) return push.nativeOn;
    return !!(push.os && push.os.Notifications.permission && push.os.User.PushSubscription.optedIn !== false);
  },
  state() {
    if (native) return push.ready ? (push.nativeOn ? 'on' : 'off') : 'unsupported';
    if (!('Notification' in window)) return isIOS && !standalone() ? 'install' : 'unsupported';
    if (isIOS && !standalone()) return 'install';
    if (Notification.permission === 'denied') return 'denied';
    return push.on() ? 'on' : 'off';
  },
  async disable() {
    try { localStorage.setItem('oay:optout', '1'); } catch { /* ignore */ }
    if (!push.os) return;
    try { if (native) { push.os.User.pushSubscription.optOut(); push.nativeOn = false; } else await push.os.User.PushSubscription.optOut(); } catch { /* ignore */ }
    push.render();
  },
  async enable() {
    try { localStorage.removeItem('oay:optout'); } catch { /* ignore */ }
    const st = push.state();
    if (st === 'install') { toast('أضف التطبيق إلى الشاشة الرئيسية أولاً ثم فعّل الإشعارات'); return; }
    if (!push.os) { toast('لحظة… جارِ التحضير'); return; }
    if (native) {
      try { push.nativeOn = await push.os.Notifications.requestPermission(true); push.os.User.pushSubscription.optIn(); } catch { /* ignore */ }
      push.render(); if (push.nativeOn) toast('تم تفعيل الإشعارات ✓'); return;
    }
    try { await push.os.Notifications.requestPermission(); await push.os.User.PushSubscription.optIn(); } catch { /* ignore */ }
    push.render();
    if (push.on()) toast('تم تفعيل الإشعارات ✓');
    else if (Notification.permission === 'denied') toast('الإشعارات مرفوضة من إعدادات المتصفح');
  },
  render() {
    const st = push.state();
    document.querySelectorAll('.notif-card').forEach((el) => {
      el.hidden = guest() || st === 'on' || st === 'unsupported' || (st === 'denied' && !el.closest('.settings, .notifs'));
      const p = el.querySelector('p');
      if (p) p.textContent = st === 'install' ? 'على الآيفون: أضف التطبيق للشاشة الرئيسية من زر المشاركة، ثم افتحه من الأيقونة وفعّل الإشعارات.'
        : st === 'denied' ? 'الإشعارات مرفوضة — فعّلها من إعدادات المتصفح لهذا الموقع.'
        : 'يصلك إشعار فوراً عند انخفاض سعر أي أرض أو تغيّر حالتها، أو عند إضافة أرض جديدة.';
      const b = el.querySelector('button'); if (b) b.hidden = st === 'install' || st === 'denied';
    });
  },
};
let lastOpen = { id: '', t: 0 };
function openLandId(id) {
  if (lastOpen.id === id && Date.now() - lastOpen.t < 4000) return;
  lastOpen = { id, t: Date.now() };
  const go = () => { if (DATA().lands.some((l) => l.id === id)) { closeAll(); pushPage('land', id); return true; } return false; };
  if (!go()) (loading || Promise.resolve()).then(() => { if (!go()) document.querySelector('[data-changes]')?.click(); });
}
function openFromPush(ev) {
  const n = (ev && (ev.notification || ev.result && ev.result.notification)) || {};
  const data = n.additionalData || n.data || {};
  if (data.open === 'design' && data.id) { closeAll(); if (data.theme) adgenWant(String(data.theme)); refresh(false); setTimeout(() => (can('design') ? pushPage('adgen', String(data.id)) : openLandId(String(data.id))), 300); return; }
  if (data.open === 'approvals' || data.open === 'needmkt') { closeAll(); showTab('contact'); setTimeout(() => pushPage(data.open), 300); return; }
  if (data.open === 'team') { closeAll(); showTab('contact'); setTimeout(() => pushPage('team'), 300); return; }
  if (data.open === 'land' && data.id) { refresh(false); openLandId(String(data.id)); return; }
  if (data.open === 'chat') { closeAll(); showTab('chats'); setTimeout(() => (data.user && can('chats') ? pushPage('chat', String(data.user)) : pushPage('mychat')), 300); return; }
  if (data.open === 'reports') { closeAll(); setTimeout(() => { admTab('reports'); pushPage('admin'); }, 300); return; }
  if (data.open === 'views') { closeAll(); showTab('contact'); setTimeout(() => pushPage('views'), 300); return; }
  if (data.open === 'myviews') { closeAll(); showTab('contact'); setTimeout(() => pushPage('myviews'), 300); return; }
  if (data.open === 'rates' || data.open === 'prereg') { closeAll(); showTab('contact'); setTimeout(() => pushPage(data.open), 300); return; }
  if (data.open === 'apps') { closeAll(); setTimeout(() => pushPage('apps'), 300); return; }
  if (data.open === 'voffers') { closeAll(); setTimeout(() => pushPage('voffers'), 300); return; }
  if (data.open === 'contacts') { closeAll(); showTab('contact'); setTimeout(() => pushPage('contacts'), 300); return; }
  if (data.open === 'wallet') { closeAll(); showTab('contact'); setTimeout(() => pushPage('wallet'), 300); return; }
  if (data.open === 'leads') { closeAll(); showTab('contact'); setTimeout(() => pushPage('leads'), 300); return; }
  if (data.open === 'lead' && data.id) { closeAll(); showTab('contact'); setTimeout(() => pushPage('lead', String(data.id)), 300); return; }
  if (data.open === 'mylands' || data.open === 'invite') { closeAll(); showTab('contact'); setTimeout(() => pushPage(data.open), 300); return; }
  if (data.open === 'oland' && data.id) { closeAll(); loadOwnerLands().then(() => pushPage('oland', String(data.id))); return; }
  if (data.open === 'project' && data.id) { closeAll(); showTab('projects'); setTimeout(() => pushPage('project', String(data.id)), 300); return; }
  if (data.open === 'wanted') { closeAll(); setTimeout(() => pushPage('wanted'), 300); return; }
  if (data.open === 'url' && data.url) { openWeb(data.url); return; }
  if (data.open === 'greet' && data.img) { closeAll(); showTab('home'); showGreet(data.img, data.title); return; }
  if (data.open === 'home') { closeAll(); showTab('home'); return; }
  if (data.open === 'report') { closeAll(); showTab('contact'); setTimeout(() => pushPage('report'), 300); return; }
  if (data.open === 'news') { closeAll(); showTab('home'); loadNews(); setTimeout(() => pushPage('news'), 300); return; }
  if (data.open === 'group') { closeAll(); showTab('chats'); setTimeout(() => pushPage('group'), 300); return; }
  if (data.open === 'account' || data.open === 'admin') { closeAll(); showTab('contact'); setTimeout(() => pushPage(data.open), 300); return; }
  refresh(false).then(() => document.querySelector('[data-changes]')?.click());
}
const notifCard = () => `<div class="notif-card" hidden>${I.bell}<div><b>فعّل إشعارات الأسعار</b><p></p></div><button class="btn gold" data-notify>تفعيل</button></div>`;

/* ---- sharing ---- */
// organised WhatsApp message (same facts as the PDF card)
function landModel(l) {
  const proj = DATA().projects.find((p) => p.slug === l.project);
  const m = cardModel(l, offerFor(l), l.projectLoc || (proj && proj.loc) || '');
  m.map = (proj && proj.map) || null; m.lands = proj ? proj.lands : [l];
  return m;
}
function landShareText(l, withPdf) {
  const m = landModel(l);
  const proj = DATA().projects.find((p) => p.slug === l.project);
  const projLoc = l.projectLoc || (proj && proj.loc) || '';
  const ST = { av: '✅ متاحة', res: '🟠 محجوزة', sold: '⛔ مباعة' };
  const area = l.ft ? `${l.approx ? '≈ ' : ''}${money(l.ft)} قدم² (${money(l.m2)} م²)` : '';
  const L = [];
  L.push(`*🏡 قطعة رقم ${l.n}*`, `*المشروع:* ${l.projectName}`);
  if (area) L.push(`*المساحة:* ${area}`);
  L.push(`*الحالة:* ${ST[l.status] || 'للاستفسار'}`);
  if (m.offer) L.push(`🔥 *عرض لفترة محدودة* حتى ${dmy(m.offer.until)}${m.offer.note ? ` · ${m.offer.note}` : ''}`);
  if (m.price) L.push('', `💰 *السعر الإجمالي:* ${money(m.price)} درهم${m.was ? ` بدلاً من ${money(m.was)}` : ''}`);
  else if (l.status === 'av') L.push('', '💰 *السعر:* عند الاستفسار');
  if (m.pay.length) {
    L.push('', '🗓️ *الدفعات وتواريخها:*');
    m.pay.forEach((r) => L.push(`• ${r[0]}: ${money(r[1])} درهم`));
  }
  L.push('');
  L.push('🗺️ *موقع الأرض على المخطط التفاعلي:*', shareUrl(l));
  if (projLoc) L.push('📍 *موقع المشروع على الخريطة:*', projLoc);
  if (l.lo) L.push('📌 *موقع الأرض على الخريطة:*', l.lo);
  if (withPdf && withPdf.hasPdf) L.push('', '📎 مرفق: بطاقة القطعة + مخطط الأرض (PDF)');
  else if (withPdf) { L.push('', '📎 مرفق: بطاقة القطعة (PDF)'); if (l.doc) L.push('مخطط الأرض:', l.doc); }
  else if (l.doc) L.push('📎 *مخطط الأرض (PDF):*', l.doc);
  L.push('', '*عمر الياسي للعقارات*');
  return L.join('\n');
}

/* ---- share sheet: complete PDF card (details + plot plan) ---- */
const pdfCache = new Map();
function landPdf(l) {
  const key = l.id + '|' + l.status + '|' + l.total + '|' + (offerFor(l) ? offerFor(l).until : '');
  if (!pdfCache.has(key)) pdfCache.set(key, buildLandPdf(landModel(l)).catch((e) => { pdfCache.delete(key); throw e; }));
  return pdfCache.get(key);
}
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
function sendPdf(l, pdf) { return shareFile(pdf, landShareText(l, pdf), `قطعة رقم ${l.n}`); }
async function shareFile(pdf, text, title) {
  if (native) {
    const w = await Filesystem.writeFile({ path: pdf.name, data: b64(pdf.bytes), directory: Directory.Cache });
    await Share.share({ title, text, files: [w.uri], dialogTitle: 'إرسال عبر واتساب' });
    return;
  }
  const file = new File([pdf.bytes], pdf.name, { type: pdf.type || 'application/pdf' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    // WhatsApp on iPhone keeps only the file, so the details are also put on the clipboard to paste as a message
    let copied = false; try { await navigator.clipboard.writeText(text); copied = true; } catch { /* ignore */ }
    await navigator.share({ files: [file], title, text });
    if (copied && isIOS) toast('تم نسخ التفاصيل كنص — الصقها في نفس المحادثة');
    return;
  }
  // desktop browsers: save the PDF and open WhatsApp with the text
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = pdf.name; a.click();
  openExternal('https://wa.me/?text=' + encodeURIComponent(text));
}
function openShareSheet(l) {
  document.querySelector('.ssheet')?.remove();
  const el = document.createElement('div'); el.className = 'ssheet';
  el.innerHTML = `<div class="ss-scrim" data-ssclose></div><div class="ss-box">
    <div class="ss-grip"></div>
    <h3>مشاركة تفاصيل القطعة ${esc(l.n)}</h3>
    <p class="ss-sub">بطاقة كاملة: التفاصيل، شروط التخطيط، السعر والدفعات مع تواريخها${l.doc ? '، ومخطط الأرض PDF' : ''} — في ملف واحد</p>
    <div class="ss-state"><i class="spin"></i><span>جارِ تجهيز الملف…</span></div>
    <button class="btn wa block" data-sspdf disabled>${I.wa} إرسال البطاقة + المخطط PDF</button>
    ${l.status !== 'sold' ? `<button class="btn gold block" data-ssimg>${I.image} إرسال صورة إعلان للأرض</button>` : ''}
    <button class="btn ghost block" data-sstext>${I.share} إرسال النص فقط</button>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  el.querySelector('[data-ssclose]').onclick = close;
  const ib = el.querySelector('[data-ssimg]');
  if (ib) ib.onclick = async () => {
    ib.disabled = true; ib.textContent = 'جارِ تجهيز الصورة…';
    try {
      const proj = DATA().projects.find((p) => p.slug === l.project);
      const pic = await buildLandImage(l, proj, offerPrice(l, offerFor(l)));
      await shareFile(pic, landShareText(l, false), `قطعة رقم ${l.n}`); close();
    } catch (e) {
      if (!(e && (e.name === 'AbortError' || /cancel/i.test(e.message || '')))) toast('تعذّر تجهيز الصورة');
      ib.disabled = false; ib.innerHTML = I.image + ' إرسال صورة إعلان للأرض';
    }
  };
  el.querySelector('[data-sstext]').onclick = () => { close(); shareText(`قطعة رقم ${l.n}`, landShareText(l, false)); };
  const btn = el.querySelector('[data-sspdf]'), st = el.querySelector('.ss-state');
  let ready = null;
  landPdf(l).then((pdf) => {
    ready = pdf; btn.disabled = false;
    st.innerHTML = `<b class="ok">✓</b><span>${pdf.hasPdf ? 'البطاقة ومخطط الأرض جاهزان في ملف PDF واحد' : l.doc ? 'البطاقة جاهزة (تعذّر إرفاق المخطط — سيُرسل رابطه)' : 'البطاقة جاهزة (لا يوجد مخطط PDF لهذه القطعة)'}</span>`;
  }).catch(() => { st.innerHTML = '<span>تعذّر تجهيز الملف — يمكنك إرسال النص</span>'; });
  btn.onclick = async () => {
    if (!ready) return;
    try { await sendPdf(l, ready); close(); }
    catch (e) { if (!(e && (e.name === 'AbortError' || /cancel/i.test(e.message || '')))) toast('تعذّر فتح المشاركة'); }
  };
}
function projectShareText(p, withPdf) {
  const L = [`*📍 مشروع ${p.name}*`];
  if (p.sub) L.push(p.sub);
  L.push('', `✅ *${p.available}* أرض متاحة${p.reserved ? ` · ${p.reserved} محجوزة` : ''}${p.sold ? ` · ${p.sold} مباعة` : ''}`);
  const uses = [...new Set(p.lands.filter((l) => l.status === 'av').map((l) => l.use).filter(Boolean))];
  if (uses.length) L.push(`🏗️ ${uses.join(' · ')}`);
  L.push('');
  if (p.loc) L.push('📍 *موقع المشروع على الخريطة:*', p.loc);
  L.push('🗺️ *المخطط التفاعلي:*', p.plan);
  if (withPdf) L.push('', '📎 مرفق: ملف المخطط الكامل (PDF)');
  L.push('', '*عمر الياسي للعقارات*');
  return L.join('\n');
}

/* ---- full project PDF: made by the website's own «تحميل ملف المشروع» and published next to the app ---- */
const projPdfCache = new Map();
async function fetchAppFile(path) {
  const url = new URL(path, native ? APP_URL : location.href).href;
  if (native) {
    const r = await CapacitorHttp.request({ url, method: 'GET', responseType: 'arraybuffer', readTimeout: 60000, connectTimeout: 15000 });
    if (r.status >= 300) throw new Error('HTTP ' + r.status);
    // the phone's HTTP layer hands JSON files back already parsed, whatever responseType asked for
    if (r.data && typeof r.data === 'object' && !(r.data instanceof ArrayBuffer) && !ArrayBuffer.isView(r.data)) return new TextEncoder().encode(JSON.stringify(r.data));
    if (typeof r.data === 'string') { try { return Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0)); } catch { return new TextEncoder().encode(r.data); } }
    return new Uint8Array(r.data);
  }
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}
function projectPdf(p) {
  if (!projPdfCache.has(p.slug)) {
    projPdfCache.set(p.slug, (async () => {
      const idx = JSON.parse(new TextDecoder().decode(await fetchAppFile('pdf/index.json?t=' + Date.now())));
      const e = idx[p.slug]; if (!e) throw new Error('none');
      const bytes = await fetchAppFile(`pdf/${encodeURIComponent(p.slug)}.pdf?v=${e.v || ''}`);
      if (String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') throw new Error('bad');
      return { bytes, name: `مخطط ${p.name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.pdf`, size: bytes.length };
    })().catch((e) => { projPdfCache.delete(p.slug); throw e; }));
  }
  return projPdfCache.get(p.slug);
}
/* management: «المخطط بدون حالات» — made on the phone, then saved to the phone or shared */
function openCleanPlan(p) {
  document.querySelector('.ssheet')?.remove();
  const el = document.createElement('div'); el.className = 'ssheet';
  el.innerHTML = `<div class="ss-scrim" data-ssclose></div><div class="ss-box">
    <div class="ss-grip"></div>
    <h3>مخطط ${esc(p.name)} — بدون حالات</h3>
    <p class="ss-sub">المخطط ودليل الألوان فقط، بدون متاح / محجوز / مباع وبدون أسعار</p>
    <div class="ss-state"><i class="spin"></i><span>جارِ تجهيز المخطط…</span></div>
    <button class="btn primary block" data-cpsave disabled>${I.pdf} حفظ PDF على الجهاز</button>
    <button class="btn wa block" data-cpshare disabled>${I.share} مشاركة</button>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  el.querySelector('[data-ssclose]').onclick = close;
  const st = el.querySelector('.ss-state'), bSave = el.querySelector('[data-cpsave]'), bShare = el.querySelector('[data-cpshare]');
  let pdf = null;
  buildCleanPlanPdf(p, { emblem: 'assets/mark.png' }).then((x) => {
    pdf = x; bSave.disabled = false; bShare.disabled = false;
    if (!native && !(navigator.canShare && navigator.canShare({ files: [new File([x.bytes], 'a.pdf', { type: 'application/pdf' })] }))) bShare.hidden = true;
    st.innerHTML = `<b class="ok">✓</b><span>المخطط جاهز (${(x.bytes.length / 1048576).toFixed(1)} MB)</span>`;
  }).catch((er) => { st.innerHTML = `<span>تعذّر تجهيز المخطط${er && er.message && er.message.length < 60 ? ': ' + esc(er.message) : ''}</span>`; });
  bSave.onclick = async () => {
    if (!pdf) return;
    if (!native) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pdf.bytes], { type: 'application/pdf' })); a.download = pdf.name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); close(); return;
    }
    try {
      await Filesystem.writeFile({ path: 'عمر الياسي/' + pdf.name, data: b64(pdf.bytes), directory: Directory.Documents, recursive: true });
      toast('تم حفظ المخطط في: المستندات ← عمر الياسي'); close();
    } catch {   // no access to the phone's folders: the share sheet has «حفظ في الملفات / Drive»
      try { await shareFile(pdf, `مخطط ${p.name}`, `مخطط ${p.name}`); close(); } catch { /* cancelled */ }
    }
  };
  bShare.onclick = async () => { if (!pdf) return; try { await shareFile(pdf, `مخطط ${p.name}`, `مخطط ${p.name}`); close(); } catch { /* cancelled */ } };
}
function openProjectShare(p) {
  document.querySelector('.ssheet')?.remove();
  const el = document.createElement('div'); el.className = 'ssheet';
  el.innerHTML = `<div class="ss-scrim" data-ssclose></div><div class="ss-box">
    <div class="ss-grip"></div>
    <h3>مشاركة مشروع ${esc(p.name)}</h3>
    <p class="ss-sub">ملف المخطط الكامل PDF — نفس ملف «تحميل ملف المشروع» في الموقع، بالحالات والأرقام المحدّثة</p>
    <div class="ss-state"><i class="spin"></i><span>جارِ تجهيز ملف المشروع…</span></div>
    <button class="btn wa block" data-sspdf disabled>${I.wa} إرسال ملف المشروع PDF</button>
    <button class="btn ghost block" data-sstext>${I.share} إرسال النص فقط</button>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  el.querySelector('[data-ssclose]').onclick = close;
  el.querySelector('[data-sstext]').onclick = () => { close(); shareText(`مشروع ${p.name}`, projectShareText(p, false)); };
  const btn = el.querySelector('[data-sspdf]'), st = el.querySelector('.ss-state');
  let ready = null;
  projectPdf(p).then((pdf) => {
    ready = pdf; btn.disabled = false;
    st.innerHTML = `<b class="ok">✓</b><span>ملف المشروع جاهز (${(pdf.size / 1048576).toFixed(1)} MB)</span>`;
  }).catch(() => { st.innerHTML = '<span>ملف المشروع غير متوفر الآن — يمكنك إرسال النص مع رابط المخطط</span>'; });
  btn.onclick = async () => {
    if (!ready) return;
    try { await shareFile(ready, projectShareText(p, true), `مشروع ${p.name}`); close(); }
    catch (e) { if (!(e && (e.name === 'AbortError' || /cancel/i.test(e.message || '')))) toast('تعذّر فتح المشاركة'); }
  };
}
/* ---- «خطة السداد» PDF in the company letterhead (client's name optional) ---- */
function openPayPlan(l) {
  document.querySelector('.ssheet')?.remove();
  const el = document.createElement('div'); el.className = 'ssheet';
  el.innerHTML = `<div class="ss-scrim" data-ssclose></div><div class="ss-box">
    <div class="ss-grip"></div>
    <h3>خطة السداد · قطعة ${esc(l.n)}</h3>
    <p class="ss-sub">ملف PDF بترويسة الشركة: السعر والدفعة المقدمة وجدول الأقساط بتواريخها</p>
    <label class="ppname">اسم العميل (اختياري)<input id="ppClient" maxlength="60" placeholder="يظهر في الخطة — اتركه فارغاً إن لم يلزم"></label>
    <label class="nrow ppq"><span><b>عرض سعر رسمي</b><small>بتاريخ صلاحية ورقم عرض واسم المستشار</small></span><input type="checkbox" class="nchk" id="ppQuote"></label>
    <div class="ppqd" hidden><span>ساري لمدة</span><div class="seg">${[3, 7, 14].map((d) => `<button type="button" data-ppd="${d}" class="${d === 7 ? 'on' : ''}">${d} أيام</button>`).join('')}</div><small class="pphold" hidden></small></div>
    <button class="btn wa block" data-ppgo>${I.wa} إنشاء ومشاركة الخطة PDF</button>
  </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  el.querySelector('[data-ssclose]').onclick = close;
  let days = 7, hold = null;
  holdFor(l.id).then((h) => { hold = h; if (h) { const s = el.querySelector('.pphold'); s.hidden = false; s.textContent = `القطعة محجوزة مؤقتاً لـ ${h.client} — سيكون العرض ساريًا حتى نهاية الحجز`; } }).catch(() => {});
  el.querySelector('#ppQuote').onchange = (e) => { el.querySelector('.ppqd').hidden = !e.target.checked; if (e.target.checked && hold && !el.querySelector('#ppClient').value) el.querySelector('#ppClient').value = hold.client; };
  el.querySelector('.ppqd').onclick = (e) => { const d = e.target.closest('[data-ppd]'); if (!d) return; days = +d.dataset.ppd; el.querySelectorAll('[data-ppd]').forEach((x) => x.classList.toggle('on', x === d)); };
  el.querySelector('[data-ppgo]').onclick = async (e) => {
    const b = e.currentTarget, client = el.querySelector('#ppClient').value.trim();
    const isQ = el.querySelector('#ppQuote').checked;
    const quote = isQ ? { until: hold ? hold.until : Date.now() + days * 864e5, hold: !!hold, no: 'Q-' + l.n + '-' + Date.now().toString(36).slice(-5).toUpperCase(), by: (session.user() || {}).name || '' } : null;
    b.disabled = true; b.textContent = 'جارِ تجهيز الملف…';
    try {
      const pdf = await buildPayPlan(l, client, quote);
      const txt = [`*${quote ? 'عرض سعر رسمي' : 'خطة السداد'} — قطعة رقم ${l.n} · ${l.projectName}*`, client ? `للعميل: ${client}` : '', quote ? `ساري حتى: ${new Date(quote.until).toLocaleDateString('ar-AE')}` : '', '', `📎 مرفق: ${quote ? 'عرض السعر' : 'خطة السداد'} (PDF)`, '', `🗺️ ${shareUrl(l)}`, '', '*عمر الياسي للعقارات*'].filter((x, i, a) => x || a[i - 1]).join('\n');
      await shareFile(pdf, txt, `خطة السداد · قطعة ${l.n}`);
      track('share', l.id); close();
    } catch (ex) {
      if (!(ex && (ex.name === 'AbortError' || /cancel/i.test(ex.message || '')))) toast('تعذّر تجهيز الملف');
      b.disabled = false; b.innerHTML = `${I.wa} إنشاء ومشاركة الخطة PDF`;
    }
  };
}
async function shareText(title, text) {
  try {
    if (native) { await Share.share({ title, text, dialogTitle: 'مشاركة' }); return; }
    if (navigator.share) { await navigator.share({ title, text }); return; }
  } catch (e) { if (e && (e.name === 'AbortError' || /cancel/i.test(e.message || ''))) return; }
  try { await navigator.clipboard.writeText(text); toast('تم نسخ التفاصيل — الصقها في أي محادثة'); }
  catch { openExternal('https://wa.me/?text=' + encodeURIComponent(text)); }
}

function toast(msg) {
  const t = $('#toast'); t.textContent = tr(msg); t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ================= land owners (the partner in charge) — staff with «رؤية اسم مالك الأرض» only ================= */
let OWNERS = {};
const ownerOf = (id) => (id === '*' ? Object.keys(OWNERS).length > 0 : OWNERS[id] || '');
let ownersAt = 0;
/** the office team's activity: a team member's share / saved design is told to the website (the managers' «نشاط الفريق») */
function teamEv(kind, id, theme = '') {
  const u = session.user(); if (!session.token() || !u || !(u.admin || (u.staff || []).length)) return;
  accApi('team_ev', { kind, id, theme }).catch(() => { /* never in the way */ });
}
async function reloadOwners() {
  if (!session.token() || !can('owners')) { OWNERS = {}; paintOwners(); return; }
  try { OWNERS = (await accApi('owners_get')).owners || {}; ownersAt = Date.now(); } catch { /* keep what we had */ }
  paintOwners();
}
/** the owner line on a land page: always there for staff, filled in as soon as the names arrive */
const ownerSlot = (id) => (session.token() && can('owners') ? `<div class="ownerln" data-owner="${esc(id)}"${ownerOf(id) ? '' : ' hidden'}>${I.user} المالك: <b>${esc(ownerOf(id))}</b> <small>يظهر للموظفين فقط</small></div>` : '');
function paintOwners() {
  document.querySelectorAll('[data-owner]').forEach((el) => { const o = ownerOf(el.dataset.owner); el.hidden = !o; const b = el.querySelector('b'); if (b) b.textContent = o; });
}

/* ================= guests (not signed in): projects, plans and lands are open; prices, payment plans and personal tools need an account ================= */
const guest = () => !session.token();
/** lands, the interactive plan and prices: open to visitors too (set to true to ask them to sign in again) */
const GUEST_LOCK = false;
const glock = () => GUEST_LOCK && guest();
const LOCKED = `<span class="price lock" data-signin="price">${I.lock} سجّل لعرض السعر</span>`;
function askSignIn(why = 'price') {
  document.querySelector('.ssheet')?.remove();
  const T = { price: ['سجّل دخولك لعرض السعر', 'الأسعار وخطط السداد متاحة للأعضاء.'],
    fav: ['سجّل دخولك لحفظ الأراضي', 'احفظ الأراضي التي تعجبك ويصلك تنبيه عند نزول سعرها أو عليها عرض.'],
    tools: ['سجّل دخولك لاستخدام هذه الميزة', 'الحاسبة والمقارنة والتنبيهات والمحادثات متاحة للأعضاء.'],
    lands: ['سجّل دخولك لعرض الأراضي', 'قوائم الأراضي وأرقامها ومساحاتها وأسعارها متاحة للأعضاء.'],
    land: ['سجّل دخولك لعرض تفاصيل القطعة', 'المساحة والسعر وخطة السداد ومخطط القطعة متاحة للأعضاء.'],
    share: ['سجّل دخولك لمشاركة تفاصيل الأرض', 'تفاصيل الأرض وسعرها ومخططها متاحة للأعضاء — ويمكنك مشاركة ملف المشروع من صفحة المشروع.'] }[why] || [];
  const el = document.createElement('div'); el.className = 'ssheet';
  el.innerHTML = `<div class="ss-scrim" data-ssclose></div><div class="ss-box signin-ask"><div class="ss-grip"></div>
    <div class="sa-ic">${I.lock}</div><h3>${T[0]}</h3><p class="ss-sub">${T[1]}</p>
    <button class="btn primary block" data-sago>${I.user || ''} تسجيل الدخول</button>
    <a class="btn wa block" data-ext href="${waLink('مرحباً، أرغب بالاستفسار عن الأراضي المتاحة وأسعارها')}">${I.wa} أو اسأل عن السعر على واتساب</a></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  el.querySelector('[data-ssclose]').onclick = close;
  el.querySelector('[data-sago]').onclick = () => { close(); pushPage('account'); };
  el.querySelector('a').addEventListener('click', () => setTimeout(close, 300));
}

/* ================= cards ================= */
function priceHTML(l, big) {
  if (l.status === 'sold') return `<div class="price muted">تم البيع</div>`;
  if (l.status === 'na') return `<div class="price muted">غير معروضة للبيع</div>`;
  if (glock()) return LOCKED;
  const o = offerFor(l);
  if (o && offerPrice(l, o)) return `<div class="price ofr${big ? ' big' : ''}">${offerWas(l, o) ? `<s>${money(offerWas(l, o))}</s>` : ''}${money(offerPrice(l, o))} <small>د.إ</small></div>`;
  if (!l.total) return `<div class="price ask">السعر عند الاستفسار</div>`;
  return `<div class="price${big ? ' big' : ''}">${money(l.total)} <small>د.إ</small></div>`;
}
const areaHTML = (l) => l.ft ? `${l.approx ? '≈ ' : ''}${money(l.ft)} قدم² <span class="subt">(${money(l.m2)} م²)</span>` : '—';
const dot = (c) => `<i class="dot" style="background:rgb(${c.join(',')})"></i>`;

/* plan pictures on land cards: painted only when a card comes into view */
const locIO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { locIO.unobserve(e.target); paintCard(e.target); } }), { rootMargin: '300px 300px' }) : null;
function paintCard(cv) {
  const d = DATA(); const l = findLand(cv.dataset.loc); const p = l && d.projects.find((x) => x.slug === l.project);
  const fail = () => { if (!l) return; const im = document.createElement('img'); im.src = l.img; im.alt = ''; cv.replaceWith(im); };
  if (!l || !p || !p.map) return fail();
  paintCardLoc(cv, l, p.lands, p.map).then(() => cv.classList.add('on')).catch(fail);
}
new MutationObserver(() => { document.querySelectorAll('canvas.cardloc:not([data-w])').forEach((cv) => { cv.dataset.w = '1'; if (locIO) locIO.observe(cv); else paintCard(cv); }); }).observe(document.body, { childList: true, subtree: true });
function landCard(l) {
  const st = STATUS[l.status] || STATUS.av;
  const fav = favs.has(l.id);
  const o = offerFor(l);
  return `<article class="card land${o ? ' has-ofr' : ''}" data-land="${esc(l.id)}">
    <div class="ph${l.poly || l.pc ? ' loc' : ''}"${l.poly || l.pc ? ` data-plan="${esc(landUrl(l))}" data-pview="${esc(l.project + '|' + l.n)}"` : ''}>${l.poly || l.pc ? `<canvas class="cardloc" data-loc="${esc(l.id)}"></canvas>` : `<img loading="lazy" decoding="async" src="${esc(l.img)}" alt="" onerror="this.style.opacity=0">`}
      <span class="badge ${st.cls}">${st.label}</span>
      ${o ? `<span class="badge ofr">${I.flame} عرض</span>` : l.featured && l.status === 'av' ? `<span class="badge star">${I.star} مميزة</span>` : ''}
      ${changeBadge(l)}
      <button class="fav${fav ? ' on' : ''}" data-fav="${esc(l.id)}" aria-label="مفضلة">${I.heart}</button>
      <button class="fav sh" data-share="land:${esc(l.id)}" aria-label="مشاركة">${I.share}</button>
    </div>
    <div class="body">
      ${advStrip()}
      <div class="row between"><h3>قطعة رقم ${esc(l.n)}</h3>${priceHTML(l)}</div>
      <div class="type">${dot(l.color)}${esc(l.use)}${l.tag ? ` · ${esc(l.tag)}` : ''}</div>
      <div class="meta">${I.pin}<span>${esc(l.projectName)}</span></div>
      ${o ? `<div class="ofr-line">${I.clock} <span data-until="${o.until}">${leftText(o.until)}</span>${o.note ? ` · ${esc(o.note)}` : ''}</div>` : ''}
      <div class="specs"><span>${I.area}${areaHTML(l)}</span>${l.floors ? `<span>${I.floors}${esc(l.floors)}</span>` : ''}</div>
      ${l.first && l.status !== 'sold' && !glock() ? `<div class="plan-pay">${I.wallet} دفعة أولى ${money(l.first)} د.إ + ${l.inst.length} أقساط</div>` : ''}
      <div class="actions">
        <a class="btn call" href="tel:${CONTACT.phone}" data-tid="${esc(l.id)}">${I.phone} اتصال</a>
        <a class="btn wa" href="${esc(waLink(landMsg(l)))}" data-ext data-tid="${esc(l.id)}">${I.wa} واتساب</a>
      </div>
    </div>
  </article>`;
}

/* the projects' pictures, made once by the build from each project's own plan (web/mapimg/index.json): `plan` the plan with
   white streets, for the projects' cards — until they are known a card shows the website's picture */
const COVER_BASE = (/github\.io$/.test(location.hostname) ? '' : 'https://hamadasf.github.io/alyassi-app/') + 'mapimg/';
const BUNDLED = typeof __COVERS__ !== 'undefined' ? __COVERS__ : {};   // the phone app carries them inside (scripts/bundle-covers.mjs)
const inApp = new Set(Object.values(BUNDLED).map((x) => x.plan.file));
const planUrl = (f) => (inApp.has(f) ? 'covers/' : COVER_BASE) + f;
let COVERS = (() => { let m = {}; try { m = JSON.parse(localStorage.getItem('oay:covers3')) || {}; } catch { /* first time */ } const o = { ...BUNDLED }; for (const k in m) o[k] = m[k].plan || !o[k] ? m[k] : o[k]; return o; })();
(async () => {
  try {
    const j = await (await fetch(COVER_BASE + 'index.json?t=' + Math.floor(Date.now() / 6e4), { cache: 'no-cache' })).json(); const m = {};   // ?t: never a copy kept on the way from before a change
    for (const [k, v] of Object.entries(j || {})) if (v && v.file && v.cut) m[k] = { file: v.file, mpp: v.mpp || (COVERS[k] || {}).mpp || 0, plan: v.plan || (COVERS[k] || {}).plan || null };
    if (!Object.keys(m).length) return;
    for (const k in BUNDLED) if (!m[k]) m[k] = BUNDLED[k];
    if (JSON.stringify(m) === JSON.stringify(COVERS)) return;
    COVERS = m; try { ['oay:covers', 'oay:covers2'].forEach((k) => localStorage.removeItem(k)); localStorage.setItem('oay:covers3', JSON.stringify(m)); } catch { /* full */ }
    paintMaps(true);
  } catch { /* offline: the website's pictures */ }
})();

/* projects' cards and slides: the plan (white streets) on its own place's dark street map, main roads in gold — painted when it comes into view */
let GEO = (() => { try { return JSON.parse(localStorage.getItem('oay:cvgeo')) || {}; } catch { return {}; } })();
const loadImg = (u) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = u; });
const mapPic = (p, cls) => `<span class="${cls}" data-map="${esc(p.slug)}">${COVERS[p.slug] && COVERS[p.slug].plan ? '' : `<img loading="lazy" decoding="async" src="${esc(p.poster)}" alt="" onerror="this.remove()">`}</span>`;
const PAINTED_MAPS = new Map();   // painted once, shown again at once when a screen is drawn anew
async function paintMap(el) {
  const slug = el.dataset.map, W0 = el.clientWidth, H0 = el.clientHeight, g = GEO[slug];
  let c = COVERS[slug]; if (!W0 || !H0 || !c || !c.plan) return;
  const key = [W0, H0, c.plan.file, g ? g.join() : ''].join('|'); if (el._key === key) return; el._key = key;
  const was = PAINTED_MAPS.get(slug + key); if (was) { const cv = el.querySelector('canvas') || el.insertBefore(document.createElement('canvas'), el.firstChild); cv.width = was.width; cv.height = was.height; cv.getContext('2d').drawImage(was, 0, 0); el.classList.add('on'); return; }
  let im = await loadImg(planUrl(c.plan.file));
  if (!im && BUNDLED[slug]) { c = BUNDLED[slug]; im = await loadImg(planUrl(c.plan.file)); }   // no network, or that file was replaced since: the one in the app
  if (!im || el._key !== key) { if (el._key === key) el._key = ''; return; }
  const q = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), W = Math.round(W0 * q), H = Math.round(H0 * q), [x0, y0, x1, y1] = c.plan.box, bw = x1 - x0, bh = y1 - y0;
  const f = Math.min(W * 0.86 / bw, H * (bh > bw * 1.15 ? 0.8 : 0.66) / bh);   // canvas pixels per plan unit
  const cv = el.querySelector('canvas') || el.insertBefore(document.createElement('canvas'), el.firstChild), x = cv.getContext('2d');
  const draw = (roads) => {
    cv.width = W; cv.height = H;
    if (roads) x.drawImage(roads, 0, 0);
    else { const r = x.createRadialGradient(W * 0.55, H * 0.4, 0, W * 0.55, H * 0.4, W * 0.8); r.addColorStop(0, '#0d2e4a'); r.addColorStop(1, '#05162a'); x.fillStyle = r; x.fillRect(0, 0, W, H); }
    x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = W * 0.035; x.shadowOffsetY = W * 0.012; x.imageSmoothingQuality = 'high'; x.drawImage(im, (W - bw * f) / 2, (H - bh * f) / 2, bw * f, bh * f); x.restore();
    el.classList.add('on');
  };
  draw(null);
  if (!g || !c.mpp) return;
  const rd = document.createElement('canvas'); rd.width = W; rd.height = H;
  try {   // the map's middle is the whole plan's middle, as «خريطة المشاريع» places it
    const ok = await drawRoads(rd, g, c.mpp * (+g[3] || 1) / f, W / 2 + (c.plan.mid[0] - (x0 + x1) / 2) * f, H / 2 + (c.plan.mid[1] - (y0 + y1) / 2) * f);
    if (ok && el._key === key) { draw(rd); const k = document.createElement('canvas'); k.width = W; k.height = H; k.getContext('2d').drawImage(cv, 0, 0); PAINTED_MAPS.set(slug + key, k); if (PAINTED_MAPS.size > 30) PAINTED_MAPS.delete(PAINTED_MAPS.keys().next().value); }
  } catch { /* offline: the plan on plain navy */ }
}
const mapSeen = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; paintMap(e.target); const c = e.target.closest('.pmc, .slide'), n = c && c.nextElementSibling, m = n && n.querySelector('[data-map]'); if (m) paintMap(m); }), { rootMargin: '400px' }) : null;
function paintMaps(all) { document.querySelectorAll('[data-map]').forEach((el) => { if (!mapSeen) { paintMap(el); return; } if (all) mapSeen.unobserve(el); if (all || !el._seen) { el._seen = 1; mapSeen.observe(el); } }); }
let geoAsked = false;
function fillMaps() {
  paintMaps(false);
  if (geoAsked) return; geoAsked = true;
  projGeo(DATA().projects || []).then((g) => { GEO = g; try { localStorage.setItem('oay:cvgeo', JSON.stringify(g)); } catch { /* full */ } paintMaps(true); }).catch(() => { geoAsked = false; });
}
addEventListener('resize', () => paintMaps(true));
/** what may be built in a project (from its plots' uses): سكني · تجاري · مكاتب · صناعي — the Sajaa projects: صناعي / مستودعات / مكاتب */
const PERMITS = [['سكني', /سكن|فلل|فيلا/], ['تجاري', /تجار|محل|معارض/], ['مكاتب', /مكاتب/], ['صناعي', /صناع|مستودع|ورش/]];
function permitsOf(p) {
  if (/^al-sajaa/.test(p.slug)) return ['صناعي', 'مستودعات', 'مكاتب'];
  const uses = [...new Set([...(p.lands || []), ...(p.all || [])].map((l) => String(l.use || '') + ' ' + String(l.tag || '')))].join(' | ');
  return PERMITS.filter(([, re]) => re.test(uses)).map(([n]) => n);
}
const PI = {   // the card's gold line icons
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21.5s-7.2-6.4-7.2-12A7.2 7.2 0 0 1 12 2.5a7.2 7.2 0 0 1 7.2 7c0 5.600-7.200 12-7.200 12z"/><circle cx="12" cy="9.600" r="2.500"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><rect x="3" y="2.500" width="18" height="19" rx="2.500"/><path d="M8 8.200h8M8 12h8M8 15.800h4.500"/></svg>',
  crane: '<svg viewBox="0 0 24 24"><path d="M8.500 21.500v-15h4v15M6 21.500h9M8.500 6.500l2-4 2 4M1.500 6.500h21M10.500 2.500 2.500 6.500M10.500 2.500l11 4M8.500 11l4 3.500M12.500 11l-4 3.500M8.500 17l4 3.500M19.500 6.500v3.500M2 6.500v3h3.500v-3M18 10h3v2.500h-3z"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="m12 2.500 10 5-10 5-10-5z"/><path d="m2 12 10 5 10-5M2 16.500l10 5 10-5"/></svg>',
  exp: '<svg viewBox="0 0 24 24"><path d="M3 8.500V3h5.500M21 8.500V3h-5.500M3 15.500V21h5.500M21 15.500V21h-5.500M3 3l6.500 6.500M21 3l-6.500 6.500M3 21l6.500-6.500M21 21l-6.500-6.500"/></svg>',
};
/** where a project is, short: without the project's own name, nor the English in brackets */
function placeOf(p) {
  if (/^al-sajaa/.test(p.slug)) return 'الصجعة الصناعية، الشارقة';
  const n = (t) => t.replace(/(^|\s)ال/g, '$1').trim(), name = n(p.name), all = String(p.sub || '').replace(/\s*\([^)]*\)/g, '').split(/\s*[·◆❖•،]\s*/).filter(Boolean);
  const keep = all.filter((t) => !name.includes(n(t)));
  if (keep.length < 2) { const back = all.filter((t) => !keep.includes(t) && n(t) !== name).pop(); if (back) keep.unshift(back); }
  return keep.join('، ');
}
const OWN_KNOWN = { 'rahmaniya-commercial': 'arab' };   // told by the management, not on the website's list yet
/* the projects list, as in the approved design (its measures: --u, about a hundredth of the card's width): the plan on the right; name, place, count
   and facts on the left; the two buttons across the bottom */
function projectCard(p) {
  setTimeout(fillMaps, 0);
  const x = pinfo(p.slug), own = x.own || OWN_KNOWN[p.slug], per = permitsOf(p), where = placeOf(p), t = availText(p), len = p.name.length;
  const cnt = t.replace(/^(\d+) متاحة$/, '$1 قطعة متاحة'), kind = /متاحة/.test(t) ? '' : /مباعة/.test(t) ? ' sold' : ' all';   // none listed yet: the plan's plot count, neutral
  const row = (ic, k, v, cls = '') => `<div class="prj-r${cls}"><i>${PI[ic]}</i><span>${k}</span><b>${v}</b></div>`;
  return `<article class="prj" data-project="${esc(p.slug)}"><div class="prj-in">
    <div class="prj-top">
      <div class="prj-map" data-map="${esc(p.slug)}">${COVERS[p.slug] && COVERS[p.slug].plan ? '' : `<img loading="lazy" decoding="async" src="${esc(p.poster)}" alt="" onerror="this.remove()">`}
        ${p.plan ? `<button class="prj-exp" data-plan="${esc(p.plan)}" data-pview="${esc(p.slug)}" aria-label="المخطط التفاعلي">${PI.exp}</button>` : ''}</div>
      <div class="prj-info">
        <h3 class="${len > 25 ? 'xs' : len > 19 ? 's' : len > 14 ? 'm' : ''}"><span>${esc(p.name)}</span></h3>
        ${where ? `<div class="prj-loc">${PI.pin}<span>${esc(where)}</span></div>` : ''}
        <span class="prj-cnt${kind}"><i></i>${cnt}</span>
        <div class="prj-rows${x.infra && !x.ready ? ' tight' : ''}">
          ${own ? row('doc', 'التملك', OWN[own].replace(/^تملّك /, '')) : ''}
          ${x.ready || x.infra ? row('crane', 'البناء', x.ready ? 'جاهزة للبناء' : 'البنية التحتية قيد التنفيذ', x.ready ? ' ready' : ' infra') : ''}
          ${per.length ? row('layers', 'التصريح', per.map((n, i) => `<em>${n}${i < per.length - 1 ? ' /' : ''}</em>`).join(' '), ' per') : ''}
        </div>
      </div>
    </div>
    <div class="prj-btns"><span class="prj-go">تفاصيل المشروع</span><button class="prj-wa" data-pshare="${esc(p.slug)}" aria-label="مشاركة المشروع PDF">${I.wa}</button></div>
  </div></article>`;
}

/* incremental list rendering — keeps long lists smooth */
function renderList(container, items, render, empty) {
  container.innerHTML = '';
  if (!items.length) { container.innerHTML = `<div class="empty">${empty}</div>`; return; }
  let i = 0; const step = 24;
  const sentinel = document.createElement('div'); sentinel.className = 'sentinel';
  const more = () => {
    const html = items.slice(i, i + step).map(render).join('');
    sentinel.insertAdjacentHTML('beforebegin', html); i += step;
    if (i >= items.length) { io.disconnect(); sentinel.remove(); }
  };
  container.appendChild(sentinel);
  const io = new IntersectionObserver((e) => e[0].isIntersecting && more(), { rootMargin: '800px' });
  more(); if (i < items.length) io.observe(sentinel);
}

/* ================= screens ================= */
const tabs = ['home', 'lands', 'projects', 'favs', 'chats', 'contact'];
let current = 'home';

/* «شوهدت مؤخراً»: the last lands opened on this phone */
const recent = {
  all() { try { return JSON.parse(localStorage.getItem('oay:recent')) || []; } catch { return []; } },
  add(id) { const a = this.all().filter((x) => x !== id); a.unshift(id); try { localStorage.setItem('oay:recent', JSON.stringify(a.slice(0, 12))); } catch { /* private mode */ } },
  clear() { try { localStorage.removeItem('oay:recent'); } catch { /* ignore */ } },
};
function recentHTML() {
  const map = new Map(DATA().lands.map((l) => [l.id, l]));
  const ls = recent.all().map((id) => map.get(id)).filter(Boolean).slice(0, 8);
  if (!ls.length) return '';
  return `<div class="sec-h"><h2>${I.clock} شوهدت مؤخراً</h2><button data-recentclr>مسح</button></div>
    <div class="hscroll rcnt">${ls.map((l) => { const st = STATUS[l.status] || STATUS.av; const o = offerFor(l); const pr = l.status === 'sold' ? 'تم البيع' : glock() ? 'سجّل لعرض السعر' : o && offerPrice(l, o) ? money(offerPrice(l, o)) + ' د.إ' : l.total ? money(l.total) + ' د.إ' : 'عند الاستفسار';
      return `<button class="rc" data-land="${esc(l.id)}"><span class="rc-n">${esc(l.n)}</span><span class="rc-b"><b>قطعة ${esc(l.n)}</b><small>${esc(l.projectName)}</small><em>${pr}</em></span><i class="rc-s ${st.cls}">${st.label}</i></button>`; }).join('')}</div>`;
}
function skeleton(n = 3) { return Array.from({ length: n }, () => '<div class="card sk"><div class="ph"></div><div class="body"><i></i><i></i><i></i><div class="skb"><b></b><b></b></div></div></div>').join(''); }

/* ---- home: variety — the projects come in a new order each time the app is opened (steady while it stays open) ---- */
const MIX = Math.random().toString(36).slice(2);
const mixKey = (s) => { let h = 2166136261; for (const c of MIX + s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const mixed = (a, key = (x) => x.slug || x.id) => [...a].sort((x, y) => mixKey(key(x)) - mixKey(key(y)));
/** lands added lately: the website's «new» changes (30 days) and the ones saved on this phone, newest first */
function newLands(av) {
  const at = new Map(); const lim = Date.now() - 30 * 864e5;
  for (const c of getChanges()) if (c.kind === 'new' && c.t > lim && !at.has(c.id)) at.set(c.id, c.t);
  return av.filter((l) => at.has(l.id) || l._new).sort((a, b) => (b._new || at.get(b.id) || 0) - (a._new || at.get(a.id) || 0)).slice(0, 12);
}
/** «مميزة وبسعر حلو»: the featured lands and those priced well under their project's usual price per sq ft for their kind */
function goodLands(av) {
  const grp = {}; av.forEach((l) => { if (l.total && l.ft) (grp[l.project + '|' + l.cat] = grp[l.project + '|' + l.cat] || []).push(l.total / l.ft); });
  const med = (a) => { const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
  const deal = (l) => { const g = grp[l.project + '|' + l.cat]; if (!g || g.length < 3 || !l.total || !l.ft) return 0; const m = med(g); return m ? (m - l.total / l.ft) / m : 0; };
  const out = av.filter((l) => l.featured || deal(l) >= 0.06);
  return mixed(out, (l) => l.id).sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0)).slice(0, 14);
}
/* ---- home, light: small cards, one «الأراضي» block with tabs ---- */
let homeTab = 'new';
function miniCard(l) {
  const st = STATUS[l.status] || STATUS.av, o = offerFor(l), c = recentChange(l.id);
  const pr = l.status === 'sold' ? 'تم البيع' : o && offerPrice(l, o) ? money(offerPrice(l, o)) + ' د.إ' : l.total ? money(l.total) + ' د.إ' : 'السعر عند الاستفسار';
  const tag = o ? `<i class="mc-t ofr">${I.flame} عرض</i>` : c && c.kind === 'new' || l._new ? '<i class="mc-t new">جديدة</i>' : l.featured ? `<i class="mc-t star">${I.star} مميزة</i>` : '';
  return `<article class="hcard" data-land="${esc(l.id)}"><div class="hc-ph">${l.poly || l.pc ? `<canvas class="cardloc" data-loc="${esc(l.id)}"></canvas>` : `<img loading="lazy" src="${esc(l.img)}" alt="" onerror="this.style.opacity=0">`}
      <i class="hc-s ${st.cls}">${st.label}</i>${tag}<button class="fav${favs.has(l.id) ? ' on' : ''}" data-fav="${esc(l.id)}" aria-label="مفضلة">${I.heart}</button></div>
    <div class="hc-b"><div class="hc-r"><b>قطعة ${esc(l.n)}</b><em>${pr}</em></div>
      <div class="hc-u">${dot(l.color)}${esc(l.use || '')}</div>
      <div class="hc-m"><span>${I.pin}${esc(l.projectName)}</span><span>${I.area}${money(l.ft)} قدم²</span></div>
      ${l.first && l.status !== 'sold' ? `<div class="hc-p">${I.wallet} دفعة أولى ${money(l.first)} + ${l.inst.length} أقساط</div>` : ''}</div></article>`;
}
function oMiniCard(x) {
  return `<button class="mcard" data-oland="${esc(x.id)}"><span class="mc-ph"><img loading="lazy" src="${esc((x.photos || [])[0] || 'assets/villa-invest.jpg')}" alt="" onerror="this.style.opacity=0"></span>
    <span class="mc-b"><span class="mc-top"><b>${esc(x.title || 'أرض للبيع')}</b></span><small>${esc(x.seller || '')}</small><span class="mc-sp">${I.area}${x.area ? money(x.area) + ' قدم²' : '—'}</span><em>${x.price ? money(x.price) + ' د.إ' : 'السعر عند الاستفسار'}</em></span></button>`;
}
function projMini(p) {
  setTimeout(fillMaps, 0);
  const t = availText(p), kind = /متاحة/.test(t) ? '' : /مباعة/.test(t) ? ' sold' : ' all';
  return `<button class="pmc" data-project="${esc(p.slug)}">${mapPic(p, 'pmc-map')}
    <span class="pmc-b"><b>${esc(p.name)}</b><small>${PI.pin}<span>${esc(placeOf(p))}</span></small><i class="prj-cnt${kind}"><i></i>${t.replace(/^(\d+) متاحة$/, '$1 قطعة متاحة')}</i></span></button>`;
}
function homeLandsHTML(av, fresh, featured, best) {
  const own = ownerLands();
  const T = [['new', 'الأحدث', fresh], ['feat', 'مميزة', featured], ['best', 'أفضل سعر', best], ['own', 'ملاك', own]].filter((t) => t[2].length);
  if (!T.length) return '';
  if (!T.some((t) => t[0] === homeTab)) homeTab = T[0][0];
  const cur = T.find((t) => t[0] === homeTab);
  const more = { new: 'data-go="lands" data-sort="new"', feat: 'data-go="lands" data-feat="1"', best: 'data-go="lands" data-sort="price-asc"', own: 'data-olands' }[homeTab];
  return `<div class="sec-h sm"><h2>الأراضي</h2><button ${more}>عرض الكل</button></div>
    <div class="htabs">${T.map(([k, l]) => `<button class="${k === homeTab ? 'on' : ''}" data-htab="${k}">${l}</button>`).join('')}</div>
    <div class="${homeTab === 'own' ? 'mlist' : 'hscroll hlands'}">${cur[2].slice(0, homeTab === 'own' ? 5 : 10).map(homeTab === 'own' ? oMiniCard : miniCard).join('')}</div>`;
}
function renderHome() {
  const { lands } = DATA(); const projects = mixed(DATA().projects);
  const av = lands.filter((l) => l.status === 'av');
  const featured = goodLands(av), fresh = newLands(av);
  const ofr = offerLands();
  const best = av.filter((l) => l.total).sort((a, b) => a.total - b.total).slice(0, 10);
  const cats = [...new Set(av.map((l) => l.cat))];
  const el = $('#home .content');
  if (glock()) {   // guests: the company and its projects — download / share a project, open its interactive plan
    el.innerHTML = `
    <section class="hero">
      <div class="hero-top"><img class="hero-logo" src="${LOGO}" alt="عمر الياسي للعقارات">
        <div class="hero-acts"><button class="hbtn hlang notr" data-lang aria-label="Language">${isEn() ? 'AR' : 'EN'}</button></div></div>
      <p>أراضٍ ومشاريع في الشارقة بخطط سداد مرنة ومواقع استراتيجية</p>
      <div class="stats">
        <div><b>${av.length || '—'}</b><span>أرض متاحة</span></div>
        <div><b>${projects.length || '—'}</b><span>مشروع</span></div>
        <div><b>${lands.filter((l) => l.status === 'sold').length || '—'}</b><span>تم بيعها</span></div>
      </div>
    </section>
    <button class="guestjoin" data-account="">${I.user}<span><b>سجّل دخولك لعرض الأراضي والأسعار</b><small>مجاناً ويأخذ ثوانٍ</small></span>${I.back}</button>
    <div class="sec-h"><h2>مشاريعنا</h2><button data-pmap="">${I.map} على الخريطة</button></div>
    <div class="list gproj">${projects.length ? projects.map(projectCard).join('') : skeleton(2)}</div>
    <section class="cta">
      <div><h3>عندك أرض للبيع؟</h3><p>عبّئ بيانات أرضك وسنتواصل معك</p></div>
      <button class="btn gold" data-addland>أضف أرضك</button>
    </section>`;
    startBanner();
    return;
  }
  const me = session.user(); const first = me && me.name ? String(me.name).trim().split(/\s+/)[0] : '';
  const hcats = ['', ...cats.filter(Boolean).slice(0, 3)];
  el.innerHTML = `
    <section class="hero hero2">
      <div class="hero-top">
        <div class="hgreet"><small>${first ? `أهلاً <span class="notr">${esc(first)}</span> 👋` : 'أهلاً بك 👋'}</small><b>ابدأ البحث عن أرضك</b></div>
        <div class="hero-acts">
          <button class="hbtn" data-changes aria-label="التحديثات">${I.bell}<i id="bellN" hidden></i></button>
          <button class="hbtn hlang notr" data-lang aria-label="Language">${isEn() ? 'AR' : 'EN'}</button>
        </div>
      </div>
      <div class="hsearch2"><button class="hs-in" data-go="lands" data-focus="1">${I.search}<span>رقم القطعة أو اسم المشروع…</span></button><button class="hs-f" data-hf aria-label="فلترة">${I.filter || I.sliders || I.grid}</button></div>
    </section>
    <div class="hs-chips">${hcats.map((c) => (c ? `<button data-cat="${esc(c)}">${esc(c)}</button>` : `<button class="on" data-go="lands">الكل · ${av.length}</button>`)).join('')}</div>
    ${bannerHTML(av, projects)}
    <div class="qacts"><button data-alerts=""><span>${I.alert}</span>أرض تناسبني</button><button data-wanted><span>${I.wanted}</span>مطلوب أرض</button><button data-calc=""><span>${I.calc}</span>حاسبة الأقساط</button><button data-guide><span>${I.book}</span>دليل الإجراءات</button></div>
    ${isBroker() ? '<div id="wHome" class="whomebox"></div>' : ''}
    ${notifCard()}
    ${ofr.length ? `<div class="sec-h ofr-h"><h2>${I.flame} عروض لفترة محدودة</h2><button data-go="lands" data-offers="1">عرض الكل</button></div>
      <div class="hscroll lands">${ofr.map(landCard).join('')}</div>` : ''}
    ${homeLandsHTML(av, fresh, featured, best)}
    <div class="sec-h sm"><h2>مشاريعنا</h2><button data-go="projects">عرض الكل</button></div>
    <div class="hscroll pmini">${projects.length ? projects.map(projMini).join('') : skeleton(1)}</div>
    <div id="recentBox">${recentHTML()}</div>
    <button class="cta2" data-addland>${I.home2 || ''}<span><b>عندك أرض للبيع؟</b><small>أضفها وسنتواصل معك</small></span><em>أضف أرضك</em></button>`;
  startBanner();
  if (isBroker()) homeWalletCard($('#wHome'));   // the broker's month at a glance
}

/* ---- home: the slider under the header ---- */
function bannerHTML(av, projects) {
  const ofr = offerLands(); setTimeout(fillMaps, 0);
  const slide = (attrs, img, tag, title, sub, cta, cls = '') => { const t = attrs.startsWith('href') ? 'a' : 'button'; return `<${t} class="slide ${cls}" ${attrs}>
      ${typeof img === 'object' ? mapPic(img, 'sl-map') : `<img src="${esc(img)}" alt="" onerror="this.style.opacity=0">`}<span class="sl-shade"></span>
      <span class="sl-body"><em class="sl-tag">${tag}</em><b>${title}</b><small>${sub}</small><span class="sl-cta">${cta}</span></span></${t}>`; };
  const s = [];
  ownerLands().filter((x) => x.slider).slice(0, 4).forEach((x) => s.push(slide(`data-oland="${esc(x.id)}"`, x.photos[0] || 'assets/villa-invest.jpg', 'إعلان مميز', esc(x.title), `${x.price ? money(x.price) + ' د.إ' : ''}${x.area ? ' · ' + money(x.area) + ' قدم²' : ''}${x.seller ? ' · ' + esc(x.seller) : ''}`, 'التفاصيل')));
  if (ofr.length) s.push(slide('data-go="lands" data-offers="1"', ofr[0].img, 'لفترة محدودة', 'عروض خاصة', `${ofr.length} ${ofr.length > 2 ? 'أراضٍ' : 'أرض'} بأسعار مميزة`, 'شاهد العروض', 'gold'));
  if (projects.length) s.push(slide('data-pmap=""', 'assets/projmap.jpg', 'خريطة تفاعلية', 'خريطة المشاريع', `${projects.length} مشروع · اعرف مكان كل مشروع`, `${I.map} افتح الخريطة`, 'pmapsl'));
  projects.slice().sort((a, b) => b.available - a.available).slice(0, 3).forEach((p) => {
    if (p.available) s.push(slide(`data-project="${esc(p.slug)}"`, p, 'مشروع', esc(p.name), `${p.available} أرض متاحة`, 'تصفح المشروع', 'mapsl'));
  });
  s.push(slide('data-addland', 'assets/villa-invest.jpg', 'بيع معنا', 'اعرض أرضك للبيع', 'عبّئ بيانات أرضك وسنتواصل معك', 'أضف أرضك', 'gold'));
  s.push(slide(`href="${esc(waLink('مرحباً، أرغب بالاستفسار عن الأراضي المتاحة'))}" data-ext`, 'assets/villa-invest.jpg', 'استفسر الآن', 'خطط سداد مرنة', 'دفعة أولى وأقساط ميسّرة', `${I.wa} واتساب`, 'wa'));
  return `<section class="eaban"><div class="easlides" id="easlides">${s.join('')}</div><div class="eadots">${s.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div></section>`;
}
let bannerT = 0;
function startBanner() {
  const box = document.getElementById('easlides'); if (!box) return;
  const dots = box.parentElement.querySelectorAll('.eadots i');
  const step = () => (box.children[1] ? Math.abs(box.children[1].offsetLeft - box.children[0].offsetLeft) : box.clientWidth);
  const idx = () => Math.round(Math.abs(box.scrollLeft) / step());
  box.onscroll = () => { const k = idx(); dots.forEach((d, j) => d.classList.toggle('on', j === k)); };
  clearInterval(bannerT);
  bannerT = setInterval(() => {
    if (!box.isConnected || document.hidden) return;
    const n = box.children.length, k = (idx() + 1) % n, dir = getComputedStyle(box).direction === 'rtl' ? -1 : 1;
    box.scrollTo({ left: dir * k * step(), behavior: 'smooth' });
  }, 4500);
}

/* ---- each project's ownership (all nationalities / Arabs) and «ready to build», set by the office ---- */
let PINFO = (() => { try { return JSON.parse(localStorage.getItem('oay:pinfo3')) || {}; } catch { return {}; } })();
const pinfo = (slug) => (PINFO.items || {})[slug] || {};
async function loadPinfo() {
  if (Date.now() - (PINFO.t || 0) < 1800e3 && PINFO.items) return;
  try { const j = await accApi('proj_public'); PINFO = { t: Date.now(), items: j.items || {} }; try { localStorage.removeItem('oay:pinfo'); localStorage.setItem('oay:pinfo3', JSON.stringify(PINFO)); } catch { /* ignore */ } renderLands(); try { renderProjects(); } catch { /* not built yet */ } } catch { /* offline */ }
}
const OWN = { all: 'تملّك حر لجميع الجنسيات', arab: 'تملّك حر للعرب' };
function ownPills(slug) {
  const x = pinfo(slug); const a = [];
  if (x.own) a.push(`<span class="opill ${x.own}">${I.globe} ${OWN[x.own]}</span>`);
  if (x.ready) a.push(`<span class="opill ready">${I.home2} جاهزة للبناء</span>`);
  else if (x.infra) a.push(`<span class="opill infra">${I.home2} البنية التحتية قيد التنفيذ</span>`);
  return a.length ? `<div class="opills">${a.join('')}</div>` : '';
}

/* ---- lands with filters ---- */
const F = { q: '', project: '', status: 'av', cat: '', minA: '', maxA: '', minP: '', maxP: '', sort: 'default', feat: false, offers: false, own: '', ready: false };
/* plots the company does not list: searchable, opened as «غير معروضة» */
let naMemo = null, naFor = null;
function naLands() {
  const d = DATA(); if (naFor === d) return naMemo; naFor = d;
  naMemo = d.projects.flatMap((p) => (p.na || []).map(([n, t, ft, pc]) => {
    const ty = (p.types && p.types[t]) || {};
    const like = p.lands.find((x) => x.t === t && !x.ownImg && x.img && x.img !== p.poster);   // the building picture of the offered plots of its kind
    return { id: p.slug + ':' + n, n, t, project: p.slug, projectName: nameFor(p, t), status: 'na', featured: false, use: ty.use || 'أرض', tag: ty.tag || '', loc: '', floors: ty.floors || '',
      color: ty.c || [190, 190, 190], cat: '', ft, m2: Math.round(ft / 10.7639), approx: true, ppf: 0, total: 0, inst: [], first: 0, img: like ? like.img : /استثمار/.test(ty.use || '') && /سكن|فلل|فيلا/.test(ty.use || '') && /اثنين|طابقين|\+\s*2/.test(ty.floors || '') ? './assets/villa-invest.jpg' : p.poster, sketch: '', doc: '', docId: 0, dims: null, poly: null, pc: pc || null, pr: 0, lo: '', projectLoc: p.loc || '' };
  }));
  return naMemo;
}
const findLand = (id) => DATA().lands.find((x) => x.id === id) || naLands().find((x) => x.id === id);
function filtered() {
  const q = F.q.trim();
  // a search looks through every plot — available, reserved, sold and not listed — unless a status is chosen in the filters
  const all = q && F.status === 'av';
  const pool = all || F.status === 'na' || F.status === '' ? DATA().lands.concat(naLands()) : DATA().lands;
  let a = pool.filter((l) =>
    (all || !F.status || l.status === F.status) && (!F.project || inProj(l, F.project)) && (!F.cat || l.cat === F.cat) &&
    (!F.feat || l.featured) && (!F.offers || offerFor(l)) &&
    (!F.own || pinfo(l.project).own === F.own) && (!F.ready || pinfo(l.project).ready) &&
    (!F.minA || l.ft >= +F.minA) && (!F.maxA || l.ft <= +F.maxA) &&
    (!F.minP || (l.total && l.total >= +F.minP)) && (!F.maxP || (l.total && l.total <= +F.maxP)) &&
    (!q || l.n.includes(q) || l.projectName.includes(q) || l.use.includes(q) || (l.tag && l.tag.includes(q))));
  const s = F.sort;
  const P = (l) => l.total || Infinity;
  if (s === 'price-asc') a.sort((x, y) => P(x) - P(y));
  else if (s === 'price-desc') a.sort((x, y) => (y.total || 0) - (x.total || 0));
  else if (s === 'area-desc') a.sort((x, y) => y.ft - x.ft);
  else if (s === 'area-asc') a.sort((x, y) => x.ft - y.ft);
  else if (s === 'new') { const at = new Map(getChanges().filter((c) => c.kind === 'new').map((c) => [c.id, c.t])); a.sort((x, y) => (y._new || at.get(y.id) || 0) - (x._new || at.get(x.id) || 0)); }
  else if (q) { const R = { av: 0, res: 1, sold: 2, na: 3 }; a.sort((x, y) => ((y.n === q) - (x.n === q)) || (R[x.status] - R[y.status]) || (!!offerFor(y) - !!offerFor(x)) || (y.featured - x.featured)); }
  else a.sort((x, y) => (!!offerFor(y) - !!offerFor(x)) || (y.featured - x.featured) || (!!y.total - !!x.total));
  return a;
}
function activeFilterCount() {
  return ['project', 'cat', 'minA', 'maxA', 'minP', 'maxP', 'own'].filter((k) => F[k]).length + (F.status !== 'av') + (F.sort !== 'default') + F.feat + F.offers + F.ready;
}
function renderLandsHead() {
  const { projects, lands } = DATA();
  const cats = [...new Set(lands.map((l) => l.cat))];
  const hasOfr = DATA().lands.some(offerFor);
  $('#lands .chips').innerHTML =
    `<button class="chip${!F.cat && !F.offers ? ' on' : ''}" data-fcat="">الكل</button>` +
    (hasOfr || F.offers ? `<button class="chip ofr${F.offers ? ' on' : ''}" data-foffers>${I.flame} العروض</button>` : '') +
    (Object.values(PINFO.items || {}).some((x) => x.own === 'all') ? `<button class="chip own${F.own === 'all' ? ' on' : ''}" data-fown="all">${I.globe} لجميع الجنسيات</button>` : '') +
    (Object.values(PINFO.items || {}).some((x) => x.ready) ? `<button class="chip own${F.ready ? ' on' : ''}" data-fready>${I.home2} جاهزة للبناء</button>` : '') +
    cats.map((c) => `<button class="chip${F.cat === c ? ' on' : ''}" data-fcat="${esc(c)}">${esc(c)}</button>`).join('');
  const n = activeFilterCount();
  $('#filterBtn .n').textContent = n || ''; $('#filterBtn').classList.toggle('has', !!n);
  $('#fProject').innerHTML = '<option value="">كل المشاريع</option>' + projects.map((p) => { const P = projectParts(p); return P ? P.map((x) => `<option value="${esc(p.slug)}~${x.letter}">${esc(x.name)}</option>`).join('') : `<option value="${esc(p.slug)}">${esc(p.name)}</option>`; }).join('');
  $('#fProject').value = F.project;
}
/* «ما يبحث عنه العملاء ولا يجدونه» (the office's demand numbers): a search / filter with no result, described in words —
   sent once it has stayed unchanged for a few seconds, each description once per opening of the app */
let nrT = 0; const nrSent = new Set();
function noteNoResult() {
  clearTimeout(nrT);
  nrT = setTimeout(() => {
    if (filtered().length) return;
    const p = F.project && DATA().projects.find((x) => x.slug === F.project.split('~')[0]); const n = (v) => money(+v);
    const parts = [F.q && `«${String(F.q).trim().slice(0, 40)}»`, F.cat, p && p.name, (F.minP || F.maxP) && `السعر ${F.minP ? 'من ' + n(F.minP) : ''}${F.minP && F.maxP ? ' ' : ''}${F.maxP ? 'حتى ' + n(F.maxP) : ''}`,
      (F.minA || F.maxA) && `المساحة ${F.minA ? 'من ' + n(F.minA) : ''}${F.minA && F.maxA ? ' ' : ''}${F.maxA ? 'حتى ' + n(F.maxA) : ''} قدم²`, F.own && 'تملّك: ' + F.own, F.ready && 'جاهزة للبناء'].filter(Boolean);
    const d = parts.join(' · ');
    if (d && !nrSent.has(d)) { nrSent.add(d); track('nores', d.slice(0, 80)); }
  }, 2500);
}
function renderLands() {
  renderLandsHead();
  const items = filtered();
  $('#lands .count').textContent = DATA().lands.length ? `${items.length} أرض` : '';
  if (!DATA().lands.length) { $('#lands .list').innerHTML = skeleton(4); return; }
  if (!items.length) noteNoResult();
  renderList($('#lands .list'), items, landCard, `${I.search}<p>لا توجد أراضٍ مطابقة لبحثك</p><p class="sub">جرّب توسيع نطاق السعر أو المساحة، أو فعّل تنبيهاً يصلك فور توفّر أرض مناسبة</p><button class="btn primary" data-reset>مسح الفلاتر</button><button class="btn ghost" id="emptyAlert" data-alertf>${I.bell} نبهني بأرض مناسبة</button>`);
}

function renderProjects() {
  const projects = mixed(DATA().projects);
  $('#projects .list').innerHTML = projects.length ? projects.map(projectCard).join('') : skeleton(3);
}

function renderFavs() {
  const ids = favs.all(); const map = new Map(DATA().lands.map((l) => [l.id, l]));
  const items = ids.map((id) => map.get(id)).filter(Boolean);
  renderList($('#favs .list'), items, landCard, `${I.heart}<p>لا توجد أراضٍ في مفضلتك</p><p class="sub">اضغط على القلب في أي أرض لحفظها هنا، وسيصلك تنبيه إذا انخفض سعرها</p><button class="btn primary" data-go="lands">تصفح الأراضي</button>`);
  const top = $('#favs .favtop');
  if (top) top.innerHTML = (guest() ? '' : favNoticeHTML()) + (items.length >= 2 ? `<button class="btn ghost block cmpbtn" data-compare="">${I.scale} قارن بين أراضي المفضلة</button>` : '');
  favSeen();
}

function renderContact() { renderMore($('#contact .content')); }

/* ---- detail pages (pushed on top) ---- */
function projectPage(p) {
  const types = {};
  p.lands.filter((l) => l.status === 'av').forEach((l) => { const k = l.use + (l.tag ? ' · ' + l.tag : ''); (types[k] = types[k] || { c: l.color, n: 0 }).n++; });
  const av = p.lands.filter((l) => l.status === 'av').sort((a, b) => (!!offerFor(b) - !!offerFor(a)) || (b.featured - a.featured) || ((a.total || 9e12) - (b.total || 9e12)));
  return `<div class="hero-img" data-plan="${esc(p.plan)}" data-pview="${esc(p.slug)}"><img src="${esc(p.poster)}" alt=""><span class="open-plan">${I.map} افتح المخطط التفاعلي</span></div>
    <div class="pad">
      <h1>${esc(p.name)}</h1>${p.sub ? `<div class="meta">${I.pin}<span>${esc(p.sub)}</span></div>` : ''}${ownPills(p.slug)}
      <button class="btn wa block share-big" data-pshare="${esc(p.slug)}">${I.wa} مشاركة المشروع PDF</button>
      <div class="stat3"><div class="av"><b>${p.available}</b>متاحة</div><div class="res"><b>${p.reserved}</b>محجوزة</div><div class="sold"><b>${p.sold}</b>مباعة</div></div>
      <div class="grid2">
        <button class="btn primary" data-plan="${esc(p.plan)}" data-pview="${esc(p.slug)}">${I.map} المخطط التفاعلي</button>
        ${p.loc ? `<a class="btn ghost" href="${esc(p.loc)}" data-ext>${I.pin} الموقع</a>` : ''}
        ${p.pdf ? `<a class="btn ghost" href="${esc(p.pdf)}" data-ext>${I.pdf} ملف المشروع PDF</a>` : ''}
        <a class="btn wa" href="${esc(waLink(`مرحباً، أرغب بالاستفسار عن مشروع ${p.name}\n${p.plan}`))}" data-ext>${I.wa} استفسر</a>
      </div>
      ${session.token() && can('plots') ? `<button class="btn primary block plotadd" data-plotedit="${esc(p.slug)}">${I.plusc} إضافة / تعديل قطعة <small>للإدارة</small></button>` : canOffer() && p.map ? `<button class="btn gold block plotadd" data-pview="${esc(p.slug)}">${I.plusc} أضف أرضاً من هذا المخطط</button>` : ''}
      ${(session.user() || {}).admin && p.map ? `<button class="btn ghost block cleanpdf" data-cleanpdf="${esc(p.slug)}">${I.pdf} المخطط بدون حالات PDF — حفظ أو مشاركة <small>للإدارة</small></button>` : ''}
      ${Object.keys(types).length ? `<h2 class="h2">الأنواع المتاحة</h2><div class="tlist">${Object.entries(types).map(([k, v]) => `<div>${dot(v.c)}<span>${esc(k)}</span><b>${v.n}</b></div>`).join('')}</div>` : ''}
      ${p.updated ? `<p class="upd">آخر تحديث للبيانات: <bdi>${esc(fmtDate(p.updated))}</bdi></p>` : ''}
      ${glock() ? `<button class="lockbox" data-signin="lands">${I.lock}<b>سجّل دخولك لعرض الأراضي المتاحة${av.length ? ` (${av.length})` : ''}</b><span>أرقام القطع ومساحاتها وأسعارها وخطط السداد — مجاناً للأعضاء</span></button>`
        : `<h2 class="h2">الأراضي المتاحة (${av.length})</h2>
      <div class="list" id="projList"></div>`}
    </div>`;
}

/** a plot put up by an outside company, office or broker: their ad (approved, still shown) → who published it */
const canOffer = () => !!session.token() && !can('plots');   // a member offers a plot of the plan for sale: reviewed by the management first
const pubAd = (l) => ownerLands().find((x) => x.onPlan && x.pub && x.plan === l.project && String(x.number) === String(l.n));
const pubLine = (l) => { const x = pubAd(l); return x ? `<div class="pubby">${I.verified}<span>الإعلان من <b class="notr">${esc(x.pub.name)}</b> <small>${esc(x.pub.kind)}</small></span>${x.age === 'stale' ? '<i class="pill stale">معلقة</i>' : ''}</div>` : ''; };
function priceboxHTML(l) { const mk = glock() ? 0 : belowMarket(l, DATA().lands); return `<div class="pricebox">${priceHTML(l, true)}${l.ppf && l.status !== 'sold' && !glock() ? `<span>سعر القدم ${money(l.ppf)} د.إ</span>` : ''}${mk ? `<em class="mkt-below">${I.chart || ''} ${belowText(mk)} — مقارنة بالأراضي المتاحة المماثلة</em>` : ''}</div>`; }
function planboxHTML(l) {
  const sumInst = l.inst.reduce((a, x) => a + (+x[1] || 0), 0);
  return `${l.inst.length && l.status !== 'sold' && glock() ? `<h2 class="h2">خطة السداد</h2><button class="lockbox" data-signin="price">${I.lock}<b>سجّل دخولك لعرض السعر وخطة السداد</b><span>الدفعة الأولى والأقساط وتواريخها — مجاناً للأعضاء</span></button>` : ''}
      ${l.inst.length && l.status !== 'sold' && !glock() ? `<h2 class="h2">خطة السداد</h2>
        <div class="inst"><div class="r head"><span>الدفعة الأولى</span><b>${money(l.first)} د.إ</b></div>
        ${l.inst.map((x, i) => `<div class="r"><span>القسط ${i + 1} · <bdi>${esc(fmtDate(x[0]))}</bdi></span><b>${money(x[1])} د.إ</b></div>`).join('')}
        <div class="r total"><span>الإجمالي</span><b>${money(l.first + sumInst)} د.إ</b></div></div>` : ''}`;
}
/* a guest who opens a land (a shared link, a plot on the plan): where it is and its status — the details after signing in */
function guestLandPage(l) {
  const st = STATUS[l.status] || STATUS.av;
  const proj = DATA().projects.find((p) => p.slug === l.project);
  const loc = proj && proj.map && ((l.poly && l.poly.length > 2) || l.pc) ? '<canvas class="planloc-cv"></canvas>' : '';
  return `<div class="hero-img land${loc ? ' planloc' : ''}">${loc || `<img src="${esc(proj ? proj.poster : '')}" alt="" onerror="this.style.opacity=0">`}<span class="badge ${st.cls}">${st.label}</span></div>
    <div class="pad">
      <h1>قطعة رقم ${esc(l.n)}</h1>
      <button class="meta link" data-project="${esc(l.project)}">${I.pin}<span>مشروع ${esc(l.projectName)}</span></button>
      <button class="lockbox" data-signin="land">${I.lock}<b>سجّل دخولك لعرض تفاصيل القطعة</b><span>المساحة والسعر وخطة السداد ومخطط القطعة — مجاناً للأعضاء</span></button>
      <a class="btn wa block" data-ext href="${waLink(`مرحباً، أرغب بالاستفسار عن القطعة رقم ${l.n} في مشروع ${l.projectName}`)}">${I.wa} استفسر عن القطعة على واتساب</a>
      <button class="btn ghost block" data-project="${esc(l.project)}">${I.building} تفاصيل المشروع</button>
    </div>`;
}
function landPage(l) {
  const st = STATUS[l.status] || STATUS.av;
  const fav = favs.has(l.id);
  const sumInst = l.inst.reduce((a, x) => a + (+x[1] || 0), 0);
  const o = offerFor(l);
  const proj = DATA().projects.find((p) => p.slug === l.project);
  const loc = proj && proj.map && ((l.poly && l.poly.length > 2) || l.pc) ? '<canvas class="planloc-cv"></canvas>' : '';
  return `<div class="hero-img land${loc ? ' planloc' : ''}"${loc ? ` data-plan="${esc(landUrl(l))}" data-pview="${esc(l.project + '|' + l.n)}"` : ''}>${loc || `<img src="${esc(l.img)}" alt="" onerror="this.style.opacity=0">`}
      ${loc ? `<span class="planloc-cap">${I.map} موقع القطعة في مخطط المشروع · اضغط للتكبير</span>` : ''}
      <span class="badge ${st.cls}">${st.label}</span>
      <button class="fav big${fav ? ' on' : ''}" data-fav="${esc(l.id)}" aria-label="مفضلة">${I.heart}</button></div>
    <div class="pad">
      <div class="row between"><h1>قطعة رقم ${esc(l.n)}</h1>${l.featured && l.status === 'av' ? `<span class="badge star inline">${I.star} مميزة</span>` : ''}</div>
      <button class="meta link" data-project="${esc(l.project)}">${I.pin}<span>مشروع ${esc(l.projectName)}</span></button>
      ${refLine(l.id)}${ownPills(l.project)}${pubLine(l)}
      <button class="btn wa block share-big" data-share="land:${esc(l.id)}">${I.wa} مشاركة التفاصيل + مخطط الأرض PDF</button>
      ${ownerSlot(l.id)}
      ${session.token() && can('plots') ? `<button class="btn ghost block" data-plotedit="${esc(l.project + '|' + l.n)}">${I.edit || I.plusc} تعديل القطعة — الحالة والسعر والدفعات <small>للإدارة</small></button>` : ''}
      ${holdSlot(l)}
      ${o ? `<div class="ofr-box"><b>${I.flame} عرض لفترة محدودة</b>${o.note ? `<span>${esc(o.note)}</span>` : ''}<div class="ofr-t2">${I.clock} <span data-until="${o.until}">${leftText(o.until)}</span> · حتى ${dmy(o.until)}</div></div>` : ''}
      ${priceboxHTML(l)}
      <div class="spec-grid">
        <div>${I.tag}<span>الاستخدام</span><b>${esc(l.use || '—')}</b></div>
        <div>${I.area}<span>المساحة</span><b>${l.ft ? `${l.approx ? '≈ ' : ''}${money(l.ft)} قدم²` : '—'}</b><small>${l.m2 ? money(l.m2) + ' م²' : ''}</small></div>
        <div>${I.floors}<span>الارتفاع</span><b>${esc(l.floors || '—')}</b></div>
        <div>${I.pin}<span>${l.loc ? 'الموقع' : l.tag ? 'الأبعاد' : 'المشروع'}</span><b>${esc(l.loc || l.tag || l.projectName)}</b></div>
      </div>
      <div class="planbox">${planboxHTML(l)}</div>
      ${can('listings') || can('report') ? `<button class="btn ghost block stbtn" data-stats="${esc(l.id)}">${I.chart} إحصائيات الإعلان</button>` : ''}
      ${can('design') && (l.poly || l.pc) ? `<button class="btn adgbtn block" data-adgen="${esc(l.id)}">${I.image} تصميم بوست لهذه القطعة</button>` : ''}
      ${can('listings') && l.total && l.status === 'av' ? marketCardHTML(l) : ''}
      ${isBroker() && l.total && l.status !== 'sold' ? `<button class="btn wbtn block" data-selldeal="${esc(l.id)}">${(session.user() || {}).admin ? I.brief + ' سجّلها بيعاً في محفظة الشركة' : I.brief + ' طلب تسجيل صفقة على هذه الأرض'}</button>` : ''}
      ${can('payplan') && l.total && l.status !== 'sold' ? `<button class="btn ppbtn block" data-payplan="${esc(l.id)}">${I.file} خطة السداد PDF</button>` : ''}
      ${favs.all().filter((x) => x !== l.id).length >= 1 ? `<button class="btn ghost block cmpbtn" data-compare="${esc(l.id)}">${I.scale} قارنها مع أراضي المفضلة</button>` : ''}
      ${l.status === 'av' || l.status === 'res' ? `<button class="btn calcbtn block" data-calc="${esc(l.id)}">${I.calc} حاسبة الأقساط${l.total ? '' : ' (أدخل السعر)'}</button>` : ''}
      ${l.sketch && l.sketch !== l.img ? `<h2 class="h2">كروكي القطعة</h2><img class="sketch" src="${esc(l.sketch)}" alt="" loading="lazy" data-web="${esc(l.sketch)}">` : ''}
      <button class="btn primary block" data-plan="${esc(landUrl(l))}" data-pview="${esc(l.project + '|' + l.n)}">${I.map} عرض القطعة على المخطط</button>
      ${l.doc ? (glock() ? `<button class="btn ghost block" data-signin="share">${I.pdf} مخطط القطعة (PDF)</button>` : `<a class="btn ghost block" href="${esc(l.doc)}" data-ext>${I.pdf} مخطط القطعة (PDF)</a>`) : ''}
    </div>
    ${contactBar({ id: l.id, title: `قطعة رقم ${l.n} · ${l.projectName}`, url: shareUrl(l), loc: l.lo || l.projectLoc || '' })}`;
}

/* ================= navigation ================= */
const stack = [];   // open detail pages

function showTab(name, opts = {}) {
  if (!tabs.includes(name)) name = 'home';
  current = name;
  tabs.forEach((t) => { $('#' + t).hidden = t !== name; });
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === (name === 'lands' ? 'projects' : name)));   // «الأراضي» sits under «المشاريع» (the switch at the top of both)
  if (name === 'favs') renderFavs();
  if (name === 'chats') renderChatsTab($('#chats .content'));
  if (name === 'lands' && opts.focus) setTimeout(() => $('#q').focus(), 60);
}

function pushPage(kind, id) {
  if (backPending) { afterBack.push(() => pushPage(kind, id)); return; }
  const d = DATA();
  let html = '', p, l;
  if (kind === 'project') { p = d.projects.find((x) => x.slug === id); if (!p) return; html = projectPage(p); }
  else if (kind === 'changes') { html = changesPage(); }
  else if (kind === 'account') { html = accountPage(); }
  else if (kind === 'addland') { html = addLandPage(id); }
  else if (kind === 'sell') { html = sellPage(); }
  else if (kind === 'voffers') { html = offersPage(); }
  else if (kind === 'applyacc') { html = applyPage(); }
  else if (kind === 'apps') { html = appsPage(); }
  else if (kind === 'offices') { html = officesPage(); }
  else if (kind === 'map') { html = mapPage(); }
  else if (kind === 'tools') { html = toolsPage(); }
  else if (kind === 'rates') { html = ratesPage(); }
  else if (kind === 'prereg') { html = preregPage(); }
  else if (kind === 'olands') { html = oLandsPage(); }
  else if (kind === 'admin') { html = adminPage(); }
  else if (kind === 'profile') { html = profilePage(); }
  else if (kind === 'editprofile') { html = editProfilePage(); }
  else if (kind === 'settings') { html = settingsPage(); }
  else if (kind === 'notifs') { html = notifsPage(); }
  else if (kind === 'contactpg') { html = contactPage(); }
  else if (kind === 'about') { html = aboutPage(); }
  else if (kind === 'mylands') { html = mylandsPage(); }
  else if (kind === 'invite') { html = invitePage(); }
  else if (kind === 'refs') { html = refsPage(); }
  else if (kind === 'plotedit') { html = plotEditPage(); }
  else if (kind === 'team') { html = teamPage(); }
  else if (kind === 'audit') { html = auditPage(); }
  else if (kind === 'adbatch') { html = adbatchPage(); }
  else if (kind === 'approvals') { html = approvalsPage(); }
  else if (kind === 'needmkt') { html = needMktPage(); }
  else if (kind === 'backups') { html = backupsPage(); }
  else if (kind === 'errs') { html = errsPage(); }
  else if (kind === 'limport') { html = importPage(); }
  else if (kind === 'saved') { html = savedPage(); }
  else if (kind === 'legal') { html = legalPage(id); }
  else if (kind === 'verify') { html = verifyPage(); }
  else if (kind === 'chat') { html = chatPage(id); }
  else if (kind === 'uprof') { html = profPage(); }
  else if (kind === 'news') { html = newsPage(); }
  else if (kind === 'plan') { p = d.projects.find((x) => x.slug === String(id).split('|')[0]); if (!p) return; html = planViewPage(p); }
  else if (kind === 'report') { html = reportPage(); }
  else if (kind === 'wanted') { html = wantedPage(); }
  else if (kind === 'wantedadd') { html = wantedAddPage(); }
  else if (kind === 'alerts') { let pre = {}; try { pre = id ? JSON.parse(id) : {}; } catch { /* none */ } html = alertsPage(pre); }
  else if (kind === 'leads') { html = leadsPage(); }
  else if (kind === 'lead') { html = leadPage(); }
  else if (kind === 'apush') { html = apushPage(id); }
  else if (kind === 'guide') { html = guidePage(); }
  else if (kind === 'contacts') { html = contactsPage(); }
  else if (kind === 'book') { html = bookPage(); }
  else if (kind === 'myviews') { html = myViewsPage(); }
  else if (kind === 'views') { html = viewsPage(); }
  else if (kind === 'staff') { html = staffPage(); }
  else if (kind === 'calc') { l = id ? findLand(id) : null; html = calcPage(l); }
  else if (kind === 'brand') { html = brandPage(); }
  else if (kind === 'stats') { html = statsPage(); }
  else if (kind === 'mailadm') { html = mailAdmPage(); }
  else if (kind === 'msgall') { html = msgAllPage(); }
  else if (kind === 'wallet') { html = walletPage(); }
  else if (kind === 'market') { html = marketPage(); }
  else if (kind === 'compare') { html = comparePage(id || ''); }
  else if (kind === 'mystats') { html = myStatsPage(); }
  else if (kind === 'advmine') { html = advMinePage(); }
  else if (kind === 'adgen') { if (id) { l = findLand(id); p = l && d.projects.find((x) => x.slug === l.project); if (!l || !p || !(l.poly || l.pc)) return; } html = adgenPage(id ? l : null, d.projects); }
  else if (kind === 'adwant') { if (!can('design')) return; html = adwantPage(d.projects); }
  else if (kind === 'mychat') { html = myChatPage(); }
  else if (kind === 'group') { html = groupPage(); }
  else if (kind === 'blocked') { html = blockedPage(); }
  else if (kind === 'aad') { html = admAdPage(id); if (!html) return; }
  else if (kind === 'auser') { html = admUserPage(); }
  else if (kind === 'oland') { const o = ownerLands().find((x) => String(x.id) === String(id)) || seenAd(id); if (!o) return; html = oLandPage(o); }
  else if (kind === 'dsgn') { html = designPage(); }
  else { l = findLand(id); if (!l) return; html = glock() ? guestLandPage(l) : landPage(l); }
  const pg = document.createElement('section');
  const TITLE = { msgall: 'رسالة للمشتركين', dsgn: 'التصميم', applyacc: 'طلب حساب', apps: 'طلبات الحسابات', offices: 'الشركات والوسطاء', voffers: 'عروض أراضٍ من الزوار', adbatch: 'تصميم عدة أراضٍ مرة واحدة', audit: 'سجل العمليات', approvals: 'طلبات الموافقة', needmkt: 'أراضٍ تحتاج تسويقاً', adwant: 'بوست مطلوب شراء ووساطة', backups: 'النسخ الاحتياطية', errs: 'أعطال التطبيق', team: 'نشاط الفريق', tools: 'لوحة العمل', rates: 'تقييمات الخدمة', prereg: 'التسجيل المسبق «قريباً»', map: 'خريطة المشاريع', project: 'المشروع', changes: 'آخر التحديثات', account: 'حسابي', addland: 'أضف أرضك', sell: 'لدي أرض للبيع', admin: 'لوحة الإدارة', aad: 'إعلان', auser: 'ملف المستخدم', profile: 'الملف', editprofile: 'تعديل الملف', settings: 'الإعدادات', notifs: 'خيارات الإشعارات', contactpg: 'الاتصال بنا', about: 'من نحن', mylands: 'أرضي', invite: 'ادعُ أصدقاءك', refs: 'دعوات العملاء', plotedit: 'إضافة / تعديل قطعة', limport: 'استيراد ملف الأراضي', saved: 'بحث محفوظ', verify: 'توثيق حسابك', chat: 'محادثة', mychat: 'عمر الياسي للعقارات', group: 'المجموعة العامة', blocked: 'المحظورون', uprof: 'الملف الشخصي', news: 'الأخبار العقارية', calc: 'حاسبة الأقساط', brand: 'صورة المعلن وشعار الشركة', stats: 'إحصائيات الإعلان', mailadm: 'النشرة البريدية', wallet: 'محفظتي', market: 'مقارنة بالسوق', compare: 'مقارنة الأراضي', mystats: 'إحصائيات الإعلانات', advmine: 'صورتي على الإعلانات', adgen: 'تصميم البوستات', plan: 'المخطط التفاعلي', report: 'التقرير الأسبوعي', wanted: 'مطلوب أرض', wantedadd: 'أضف طلب شراء', alerts: 'أرض تناسبني', leads: 'متابعة العملاء', lead: 'ملف العميل', apush: 'إشعار موجّه', guide: 'دليل الإجراءات العقارية', contacts: 'سجل التواصل', book: 'حجز معاينة', myviews: 'مواعيد المعاينة', views: 'مواعيد المعاينة', staff: 'الموظفون', legal: legalTitle(id), olands: 'أراضٍ معروضة للبيع', oland: 'تفاصيل الأرض' };
  pg.className = 'page' + (kind === 'land' || kind === 'oland' ? ' has-bar' : '');
  const own = kind === 'chat' || kind === 'mychat' || kind === 'group';   // these draw their own WhatsApp-style header
  if (native && own) SystemBars.setStyle({ style: SystemBarsStyle.Light }).catch(() => {});
  pg.innerHTML = own ? `${html}` : `<header class="top sub"><button class="back" data-back aria-label="رجوع">${I.back}</button><span>${kind === 'plan' ? esc(p.name) : TITLE[kind] || 'تفاصيل الأرض'}</span>${castBtn()}${kind === 'land' || kind === 'project' ? `<button class="back share-top" data-share="${kind}:${esc(id)}" aria-label="مشاركة">${I.share}</button>` : ''}</header><div class="scroller">${html}</div>`;
  if (kind === 'changes') fillChangesBy(pg);
  document.body.appendChild(pg);
  if (kind === 'account') initAccount(pg, id);
  if (kind === 'addland') initAddLand(pg, id);
  if (kind === 'sell') initSell(pg);
  if (kind === 'voffers') initOffersPage(pg, id);
  if (kind === 'dsgn') initDesignPage(pg, id);
  if (kind === 'applyacc') initApplyPage(pg);
  if (kind === 'apps') initAppsPage(pg);
  if (kind === 'offices') initOfficesPage(pg);
  if (kind === 'map') initMapPage(pg);
  if (kind === 'about') initAbout(pg);
  if (kind === 'mylands') initMylands(pg);
  if (kind === 'invite') initInvite(pg);
  if (kind === 'refs') initRefs(pg);
  if (kind === 'plotedit') initPlotEditPage(pg, id || '');
  if (kind === 'team') initTeamPage(pg);
  if (kind === 'audit') initAudit(pg);
  if (kind === 'adbatch') { pg.classList.add('adgpg'); initAdbatch(pg, d.projects, id); }
  if (kind === 'approvals') initApprovals(pg);
  if (kind === 'needmkt') initNeedMkt(pg);
  if (kind === 'backups') initBackups(pg);
  if (kind === 'errs') initErrs(pg);
  if (kind === 'limport') initImportPage(pg);
  if (kind === 'rates') initRatesPage(pg);
  if (kind === 'prereg') initPreregPage(pg);
  if (kind === 'admin') initAdmin(pg);
  if (kind === 'editprofile') initEditProfile(pg);
  if (kind === 'verify') initVerify(pg);
  if (kind === 'chat') initChatPage(pg, id);
  if (kind === 'mychat') initMyChat(pg);
  if (kind === 'group') initGroup(pg);
  if (kind === 'blocked') initBlocked(pg);
  if (kind === 'tools') initTools(pg);
  if (kind === 'uprof') initProf(pg, id);
  if (kind === 'news') initNewsPage(pg);
  if (kind === 'calc') { initCalc2(pg, l); track('calc', id || ''); }
  if (kind === 'brand') initBrand(pg);
  if (kind === 'stats') initStatsPage(pg, id);
  if (kind === 'mailadm') initMailAdmPage(pg);
  if (kind === 'msgall') initMsgAllPage(pg);
  if (kind === 'wallet') initWalletPage(pg, id || '');
  if (kind === 'market') initMarketPage(pg, id || '');
  if (kind === 'compare') initComparePage(pg);
  if (kind === 'land' && can('listings') && l) fillMarketCard(pg, l);
  if (kind === 'land' && l) fillHold(pg, l);
  if (kind === 'land' && session.token() && can('owners') && Date.now() - ownersAt > 60e3) reloadOwners();   // a fresh import shows up without restarting the app
  if (kind === 'mystats') initMyStats(pg);
  if (kind === 'advmine') initAdvMine(pg);
  if (kind === 'adgen') { pg.classList.add('adgpg'); if (id) initAdgen2(pg, l, p); else initAdgenPick(pg, d.projects, (lid) => pushPage('adgen', lid)); }
  if (kind === 'adwant') { pg.classList.add('adgpg', 'wtpg'); initAdwant(pg, d.projects); }
  if (kind === 'report') initReportPage(pg, 0);
  if (kind === 'wanted') initWanted(pg);
  if (kind === 'wantedadd') initWantedAdd(pg);
  if (kind === 'alerts') initAlerts(pg);
  if (kind === 'leads') initLeads(pg);
  if (kind === 'lead') initLead(pg, id);
  if (kind === 'apush') initApush(pg);
  if (kind === 'guide') initGuide(pg);
  if (kind === 'contacts') initContacts(pg);
  if (kind === 'book') initBook(pg);
  if (kind === 'myviews') initMyViews(pg);
  if (kind === 'views') initViewsAdm(pg);
  if (kind === 'staff') initStaff(pg);
  if (kind === 'land') { track('view', id); recent.add(id); const rb = $('#recentBox'); if (rb) rb.innerHTML = recentHTML(); }
  if (kind === 'oland') track('view', id);
  if (kind === 'plan') track('plan', String(id).split('|')[0]);
  if (kind === 'plan') initPlanView2(pg, p, String(id).split('|')[1]);
  if (kind === 'notifs') initNotifs(pg);
  if (kind === 'aad') initAdmAd(pg, id);
  if (kind === 'auser') initAdmUser(pg, id);
  if (l && (l.poly || l.pc)) { const cv = pg.querySelector('.planloc-cv'), proj = d.projects.find((x) => x.slug === l.project); if (cv && proj) requestAnimationFrame(() => paintPlanLoc(cv, l, proj.lands, proj.map).then(() => cv.classList.add('on')).catch(() => { const im = document.createElement('img'); im.src = l.img; im.alt = ''; cv.replaceWith(im); pg.querySelector('.planloc-cap')?.remove(); })); }
  if (p && kind === 'project' && $('#projList', pg)) renderList($('#projList', pg), p.lands.filter((x) => x.status === 'av').sort((a, b) => (!!offerFor(b) - !!offerFor(a)) || (b.featured - a.featured) || ((a.total || 9e12) - (b.total || 9e12))), landCard, 'لا توجد أراضٍ متاحة حالياً في هذا المشروع');
  push.render();
  requestAnimationFrame(() => pg.classList.add('in'));
  pg._id = kind === 'land' || kind === 'oland' ? String(id) : '';
  stack.push(pg);
  history.pushState({ depth: stack.length }, '');
}
function popPage() {
  const pg = stack.pop(); if (!pg) return false;
  if (native) { const top = stack[stack.length - 1]; SystemBars.setStyle({ style: top && top.querySelector(':scope > .wahead') ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {}); }
  if (pg.classList.contains('wtpg')) closeAdwant(pg); else if (pg.classList.contains('adgpg')) closeAdgen(pg);
  pg.classList.remove('in'); pg.classList.add('out');
  setTimeout(() => pg.remove(), 260);
  return true;
}
window.addEventListener('popstate', () => { if (stack.length) popPage(); if (backPending) backDone(); });

/* the phone's back button: closes what is open on top, then goes back one page, then to the home tab;
   on the home tab it asks «خروج / إلغاء» before leaving the app */
function closeOverlay() {
  const upd = document.querySelector('.upddlg [data-upd="0"]'); if (upd) { upd.click(); return true; }
  const exit = document.querySelector('.exitdlg'); if (exit) { exit.remove(); return true; }
  const wf = document.querySelector('.walletf [data-wx]'); if (wf) { wf.click(); return true; }
  const ap = document.querySelector('.adg-allpop:not([hidden])'); if (ap) { ap.hidden = true; return true; }
  const crop = document.querySelector('.adg-crop:not([hidden])'); if (crop) { crop.querySelector('#pzCropNo')?.click(); return true; }
  const viewer = document.querySelector('.viewer'); if (viewer) { viewer.remove(); return true; }
  const ss = [...document.querySelectorAll('.ssheet.open')].pop(); if (ss) { ss.querySelector('[data-ssclose]')?.click(); return true; }
  const pk = [...document.querySelectorAll('.pkgsheet')].pop(); if (pk) { pk.dispatchEvent(new MouseEvent('click', { bubbles: true })); if (document.body.contains(pk) && !pk.classList.contains('closing')) pk.remove(); return true; }
  if ($('#sheet').classList.contains('open')) { closeSheet(); return true; }
  return false;
}
function askExit() {
  const d = document.createElement('div'); d.className = 'exitdlg';
  d.innerHTML = `<div class="exitbox"><img src="assets/adv-avatar.jpg" alt=""><b>الخروج من التطبيق؟</b>
    <div class="exitbtns"><button class="btn primary" data-exit="1">خروج</button><button class="btn ghost" data-exit="0">إلغاء</button></div></div>`;
  d.onclick = (e) => { const b = e.target.closest('[data-exit]'); if (e.target === d || b) { d.remove(); if (b && b.dataset.exit === '1') App.exitApp(); } };
  document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('in'));
}
/* «عرض الشاشة»: for casting the phone to a screen — the app turns sideways, fills the screen (no bars, no app header or
   tab bar) and only a «خروج» button stays */
const CAST_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>';
const castBtn = () => `<button class="castbtn" data-cast aria-label="عرض الشاشة">${CAST_SVG}<b>عرض الشاشة</b></button>`;
const casting = () => document.body.classList.contains('cast');
async function castOn() {
  if (casting()) return;
  document.body.classList.add('cast');
  if (!document.getElementById('castX')) document.body.insertAdjacentHTML('beforeend', '<button id="castX" class="castx" aria-label="خروج">✕ خروج</button>');
  document.getElementById('castX').onclick = () => castOff();
  try { if (document.documentElement.requestFullscreen && !native) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed */ }
  if (native) {
    try { await SystemBars.hide(); } catch { /* older Android */ }
    try { await ScreenOrientation.lock({ orientation: 'landscape' }); } catch { /* no plugin */ }
  } else { try { await screen.orientation.lock('landscape'); } catch { /* the phone turned by hand */ } }
  setTimeout(() => window.dispatchEvent(new Event('resize')), 400);
}
async function castOff() {
  if (!casting()) return;
  document.body.classList.remove('cast'); const x = document.getElementById('castX'); if (x) x.remove();
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* none */ }
  if (native) {
    try { await ScreenOrientation.lock({ orientation: 'portrait' }); } catch { /* none */ }
    try { await SystemBars.show(); } catch { /* none */ }
  } else { try { screen.orientation.unlock(); } catch { /* none */ } }
  setTimeout(() => window.dispatchEvent(new Event('resize')), 400);
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-cast]')) castOn(); });
document.addEventListener('fullscreenchange', () => { if (!native && !document.fullscreenElement && casting()) castOff(); });
document.querySelectorAll('section.tab > header.top').forEach((h) => h.insertAdjacentHTML('beforeend', castBtn()));

function goBack() {
  if (casting()) { castOff(); return; }
  if (studioOpen()) { const b = document.getElementById('ezClose') || document.getElementById('stClose'); if (b) b.click(); else closeStudio(); return; }
  if (closeOverlay()) return;
  if (stack.length) { history.back(); return; }
  if (current !== 'home') { showTab('home'); return; }
  askExit();
}

/* ---- filter sheet ---- */
function openSheet() {
  $('#fStatus').value = F.status; $('#fSort').value = F.sort;
  ['minA', 'maxA', 'minP', 'maxP'].forEach((k) => { $('#f' + k).value = F[k]; });
  $('#fProject').value = F.project; $('#fOwn').value = F.own; $('#fReady').checked = F.ready;
  { const ls = DATA().lands; const top = (k, q) => { const v = ls.map((l) => +l[k] || 0).filter(Boolean).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * q))] : 0; };
    mountRange($('#rngA'), $('#fminA'), $('#fmaxA'), top('ft', 0.98) || 20000, 100, 'قدم²');
    mountRange($('#rngP'), $('#fminP'), $('#fmaxP'), top('total', 0.98) || 5e6, 10000, 'د.إ'); }
  $('#sheet').classList.add('open'); $('#scrim').classList.add('open');
}
function closeSheet() { $('#sheet').classList.remove('open'); $('#scrim').classList.remove('open'); }
function applySheet() {
  F.status = $('#fStatus').value; F.sort = $('#fSort').value; F.project = $('#fProject').value; F.own = $('#fOwn').value; F.ready = $('#fReady').checked;
  ['minA', 'maxA', 'minP', 'maxP'].forEach((k) => { F[k] = $('#f' + k).value.replace(/[^\d]/g, ''); });
  closeSheet(); renderLands(); $('#lands .scroller').scrollTop = 0;
}
function resetFilters() { Object.assign(F, { q: '', project: '', status: 'av', cat: '', minA: '', maxA: '', minP: '', maxP: '', sort: 'default', feat: false, offers: false, own: '', ready: false }); $('#q').value = ''; renderLands(); }

/* ================= events ================= */
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-signin], button, a, [data-land], [data-oland], [data-aad], [data-auser], [data-ref], [data-chat], [data-group], [data-mychat], [data-prof], [data-news], [data-calc], [data-report], [data-lead], [data-project], [data-plan], [data-web]');
  if (!t) return;
  const ds = t.dataset;
  if (ds.signin) { e.stopPropagation(); askSignIn(ds.signin); return; }
  if (guest()) {   // personal tools need an account
    if (ds.fav) { e.stopPropagation(); askSignIn('fav'); return; }
    if (glock() && (ds.tab === 'lands' || ds.go === 'lands' || ds.cat || ds.olands !== undefined || ds.changes !== undefined)) { e.stopPropagation(); askSignIn('lands'); return; }
    if (glock() && ds.share && ds.share.startsWith('land:')) { e.stopPropagation(); askSignIn('share'); return; }
    if (ds.calc !== undefined || ds.compare !== undefined || ds.alertf !== undefined || ds.alerts !== undefined || ds.saved !== undefined || ds.favs !== undefined || ds.mychat !== undefined || ds.wanted !== undefined || ds.selldeal) { e.stopPropagation(); askSignIn('tools'); return; }
  }
  if (ds.fav) { e.stopPropagation(); const on = favs.toggle(ds.fav); { const fl = findLand(ds.fav); if (on && fl) snapOne(fl); } syncFavs(); document.querySelectorAll(`[data-fav="${CSS.escape(ds.fav)}"]`).forEach((b) => b.classList.toggle('on', on)); toast(on ? 'أضيفت إلى المفضلة' : 'أزيلت من المفضلة'); if (current === 'favs' && !stack.length) renderFavs(); return; }
  if (t.tagName === 'A') {
    const href = t.getAttribute('href') || '';
    const top = stack[stack.length - 1], here = ds.tid || (top && top._id) || '';
    let href2 = href, line = '';
    const to = t.closest('.citem') ? '' : routeHref(href, [CONTACT.phone, CONTACT.whatsapp]);   // an enquiry to the company: the next sales line in turn (a row that shows the office's number calls that number)
    if (to) {
      href2 = to; line = lineNum(); useLine();   // taken on the tap itself, whichever number it was
      if (/^tel:/.test(to)) { t.setAttribute('href', to); setTimeout(() => t.setAttribute('href', href), 400); }
    }
    if (/wa\.me\//.test(href)) { track('wa', here, line); noteContact(here); } else if (/^tel:/.test(href)) { track('call', here, line); noteContact(here); }
    if (ds.ext !== undefined || /^https?:/.test(href)) { e.preventDefault(); openExternal(href2); }
    return;  // tel: / mailto: handled by the system
  }
  if (ds.share) {
    e.stopPropagation(); track('share', ds.share.split(':').slice(1).join(':'));
    const [kind, ...rest] = ds.share.split(':'); const id = rest.join(':'); const d = DATA();
    if (kind === 'land') { const l = findLand(id); if (l) { openShareSheet(l); teamEv('share_land', id); } }
    else { const p = d.projects.find((x) => x.slug === id); if (p) openProjectShare(p); }
    return;
  }
  if (ds.callback) { e.stopPropagation(); callbackSheet(ds.callback, ds.cbt || '', ds.ref || ''); return; }
  if (ds.cleanpdf) { const p = DATA().projects.find((x) => x.slug === ds.cleanpdf); if (p) openCleanPlan(p); return; }   // management: the plan with no status colours / prices
  if (ds.pshare) { e.stopPropagation(); const p = DATA().projects.find((x) => x.slug === ds.pshare); if (p) openProjectShare(p); return; }
  if (ds.notify !== undefined) { push.enable(); return; }
  if (ds.account !== undefined) { pushPage('account'); return; }
  if (ds.alertf !== undefined) { $('#alertF').click(); return; }
  if (ds.pmap !== undefined) { pushPage('map'); return; }
  if (ds.tools !== undefined) { pushPage('tools'); return; }
  if (ds.rates !== undefined) { pushPage('rates'); return; }
  if (ds.prereg !== undefined) { pushPage('prereg'); return; }
  if (ds.ref !== undefined) { openRef(ds); return; }
  if (ds.applyacc !== undefined) { pushPage('applyacc'); return; }
  if (ds.apps !== undefined) { pushPage('apps'); return; }
  if (ds.offices !== undefined) { pushPage('offices'); return; }
  if (ds.addplot) { pushPage('addland', ds.addplot); return; }
  if (ds.voffers !== undefined) { e.stopPropagation(); pushPage('voffers', ds.voffers || ''); return; }
  if (ds.addland !== undefined) { pushPage('sell'); return; }   // «لدي أرض للبيع»: anyone, signed in or not
  if (ds.addfull !== undefined) { if (session.token()) pushPage('addland'); else pushPage('account', 'add'); return; }
  if (ds.olands !== undefined) { pushPage('olands'); return; }
  if (ds.admin !== undefined) { pushPage('admin'); return; }
  if (ds.profile !== undefined) { pushPage('profile'); return; }
  if (ds.news !== undefined) { pushPage('news'); return; }
  if (ds.report !== undefined) { pushPage('report'); return; }
  if (ds.adwant !== undefined && can('design')) { e.stopPropagation(); pushPage('adwant'); return; }
  if (ds.adgen !== undefined && can('design')) { e.stopPropagation(); pushPage('adgen', ds.adgen); return; }
  if (ds.wanted !== undefined) { pushPage('wanted'); return; }
  if (ds.alerts !== undefined) { pushPage('alerts', ds.alerts); return; }
  if (ds.leads !== undefined) { pushPage('leads'); return; }
  if (ds.lead) { pushPage('lead', ds.lead); return; }
  if (ds.pushc !== undefined) { pushPage('apush'); return; }
  if (ds.guide !== undefined) { pushPage('guide'); return; }
  if (ds.contacts !== undefined) { pushPage('contacts'); return; }
  if (ds.book) { setBooking({ id: ds.book, title: ds.btitle || '', ref: ds.bref || '', loc: ds.bloc || '' }); pushPage('book'); return; }
  if (ds.myviews !== undefined) { pushPage('myviews'); return; }
  if (ds.views !== undefined) { pushPage('views'); return; }
  if (ds.staff !== undefined) { pushPage('staff'); return; }
  if (ds.team !== undefined) { pushPage('team'); return; }
  if (ds.audit !== undefined) { pushPage('audit'); return; }
  if (ds.adbatch !== undefined) { pushPage('adbatch', ds.adbatch); return; }
  if (ds.plansoff !== undefined) { (async () => {
    const ps = DATA().projects.filter((p) => p.map); if (!ps.length) { toast('لا توجد مخططات بعد'); return; }
    if (!(await uiConfirm(`سيُحفظ ${ps.length} مخططاً على جهازك (قد يستهلك ذلك بعض بيانات الإنترنت، ويُفضَّل استخدام الواي فاي). بعدها يعمل المخطط و«موقعي على المخطط» دون اتصال.`, { title: 'حفظ المخططات بدون إنترنت', ok: 'حفظ الآن' }))) return;
    const t0 = toast('جارِ حفظ المخططات…');
    const { savePlansOffline } = await import('./planloc.js');
    const n = await savePlansOffline(ps, (i, all, p) => toast(`جارِ حفظ المخططات… ${i} / ${all} · ${p.name}`));
    void t0; toast(n ? `تم حفظ ${n} مخططاً على جهازك ✓` : 'تعذّر الحفظ — تحقق من الاتصال');
  })(); return; }
  if (ds.approvals !== undefined) { pushPage('approvals'); return; }
  if (ds.needmkt !== undefined) { pushPage('needmkt'); return; }
  if (ds.backups !== undefined) { pushPage('backups'); return; }
  if (ds.errs !== undefined) { pushPage('errs'); return; }
  if (ds.calc !== undefined) { pushPage('calc', ds.calc); return; }
  if (ds.prof !== undefined) { if (session.token()) pushPage('uprof', ds.prof); return; }
  if (ds.chat) { if (can('chats')) pushPage('chat', ds.chat); return; }
  if (ds.group !== undefined) { if (session.token()) pushPage('group'); else pushPage('account'); return; }
  if (ds.mychat !== undefined) { pushPage('mychat'); return; }
  if (ds.repad) { reportAd(ds.repad).then((ok) => { if (ok) closeTop(); }); return; }
  if (ds.blockadv) { blockAdv(ds.blockadv).then((ok) => { if (ok) closeTop(); }); return; }
  if (ds.blocked !== undefined) { pushPage('blocked'); return; }
  if (ds.admusers !== undefined) { admTab('users'); pushPage('admin'); return; }
  if (ds.admrep !== undefined) { admTab('reports'); pushPage('admin'); return; }
  if (ds.askad) {
    const o = ownerLands().find((x) => String(x.id) === ds.askad);
    if (!session.token()) { toast('سجّل الدخول لمراسلة الإدارة بخصوص الإعلان'); pushPage('account'); return; }
    if (o) askAbout({ id: o.id, title: o.title });
    closeAll(); showTab('chats'); setTimeout(() => pushPage('mychat'), 50); return;
  }
  if (ds.verify !== undefined) { if (session.token()) pushPage('verify'); else pushPage('account'); return; }
  if (ds.editprofile !== undefined) { pushPage('editprofile'); return; }
  if (ds.brand !== undefined) { pushPage('brand'); return; }
  if (ds.stats) { pushPage('stats', ds.stats); return; }
  if (ds.mystats !== undefined) { pushPage('mystats'); return; }
  if (ds.msgall !== undefined) { pushPage('msgall'); return; }
  if (ds.mailadm !== undefined) { pushPage('mailadm'); return; }
  if (ds.studio !== undefined) { openStudio(); return; }
  if (ds.owndeal) { const ox = ownerLands().find((x) => String(x.id) === ds.owndeal); if (ox) { dealFromOwn(ox); pushPage('wallet'); } return; }
  if (ds.mkopen) { pushPage('market', ds.mkopen); return; }
  if (ds.mkadd !== undefined) { const top = stack[stack.length - 1]; editComp(null, ds.mkadd, () => { const lid = top && top._id; const ll = lid && findLand(lid); if (ll && top.querySelector('.mkcard')) fillMarketCard(top, ll); }); return; }
  if (ds.market !== undefined) { pushPage('market'); return; }
  if (ds.selldeal) { const sl = findLand(ds.selldeal); if (sl) { dealFromLand(sl); pushPage('wallet'); } return; }
  if (ds.wallet !== undefined) { if (session.token()) pushPage('wallet', ds.wallet); else pushPage('account'); return; }
  if (ds.payplan) { const pl = findLand(ds.payplan); if (pl && can('payplan')) openPayPlan(pl); return; }
  if (ds.chkupd !== undefined) { checkUpdate(openExternal, true).then((r) => { if (r === 'latest') toast('أنت على آخر نسخة ✓'); else if (!r) toast('تعذّر التحقق — تأكد من الإنترنت'); }); return; }
  if (ds.advmine !== undefined) { if (session.token()) pushPage('advmine'); else pushPage('account'); return; }
  if (ds.settings !== undefined) { pushPage('settings'); return; }
  if (ds.notifs !== undefined) { pushPage('notifs'); return; }
  if (ds.contactpg !== undefined) { pushPage('contactpg'); return; }
  if (ds.about !== undefined) { pushPage('about'); return; }
  if (ds.mylands !== undefined) { pushPage('mylands'); return; }
  if (ds.invite !== undefined) { pushPage('invite'); return; }
  if (ds.refs !== undefined) { pushPage('refs'); return; }
  if (ds.plotedit !== undefined) { pushPage('plotedit', ds.plotedit); return; }
  if (ds.limport !== undefined) { pushPage('limport'); return; }
  if (ds.saved !== undefined) { pushPage('saved'); return; }
  if (ds.legal) { pushPage('legal', ds.legal); return; }
  if (ds.lang !== undefined) { setLang(isEn() ? 'ar' : 'en'); return; }
  if (ds.logout !== undefined) { doLogout(); return; }
  if (ds.delacc !== undefined) { deleteAccount(); return; }
  if (ds.runsaved !== undefined) { const x = saved.all()[+ds.runsaved]; if (x) { closeAll(); resetFilters(); Object.assign(F, x.f); $('#q').value = F.q || ''; renderLands(); showTab('lands'); } return; }
  if (ds.delsaved !== undefined) { const a = saved.all(); a.splice(+ds.delsaved, 1); saved.put(a); const pg = stack[stack.length - 1]; if (pg) pg.querySelector('.scroller').innerHTML = savedPage(); renderContact(); return; }
  if (ds.aad) { pushPage('aad', ds.aad); return; }
  if (ds.auser) { pushPage('auser', ds.auser); return; }
  if (ds.oland) { pushPage('oland', ds.oland); return; }
  if (ds.changes !== undefined) { pushPage('changes'); const top = myChanges()[0]; if (top) seen.set(top.t); updateBell(); return; }
  if (ds.back !== undefined) return goBack();
  if (ds.tab) {
    if (ds.tab === current && !stack.length) { const sc = $('#' + current + ' .scroller'); sc && sc.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    closeAll(); return showTab(ds.tab);
  }
  if (ds.pview) { const [slug] = ds.pview.split('|'); const pj = DATA().projects.find((x) => x.slug === slug); if (pj && pj.map) return pushPage('plan', ds.pview); }
  if (ds.plan) return openWeb(ds.plan);
  if (ds.web) return openWeb(ds.web);
  if (ds.recentclr !== undefined) { recent.clear(); const rb = $('#recentBox'); if (rb) rb.innerHTML = ''; return; }
  if (ds.reset !== undefined) return resetFilters();
  if (ds.htab) { homeTab = ds.htab; renderHome(); return; }
  if (ds.hcat !== undefined) { e.target.closest('.hs-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.target.closest('[data-hcat]'))); return; }
  if (ds.hgo !== undefined || ds.hf !== undefined) {   // the home search card: the chosen kind → the lands list (a quick filter opens the filter sheet)
    const c = (document.querySelector('.hs-tabs .on') || {}).dataset; resetFilters(); if (c && c.hcat) F.cat = c.hcat; renderLands(); closeAll(); showTab('lands');
    if (ds.hf !== undefined) setTimeout(openSheet, 250);
    return;
  }
  if (ds.go) {
    if (ds.go === 'lands') { resetFilters(); if (ds.sort) F.sort = ds.sort; if (ds.feat) F.feat = true; if (ds.offers) F.offers = true; renderLands(); }
    closeAll(); return showTab(ds.go, { focus: !!ds.focus });
  }
  if (ds.cat !== undefined && !ds.fcat) { resetFilters(); F.cat = ds.cat; renderLands(); closeAll(); return showTab('lands'); }
  if (ds.foffers !== undefined) { F.offers = !F.offers; renderLands(); return; }
  if (ds.fown !== undefined) { F.own = F.own === ds.fown ? '' : ds.fown; renderLands(); return; }
  if (ds.fready !== undefined) { F.ready = !F.ready; renderLands(); return; }
  if (ds.fcat !== undefined) { F.cat = ds.fcat; F.offers = false; renderLands(); return; }
  if (ds.compare !== undefined) { e.stopPropagation(); pushPage('compare', ds.compare); return; }
  if (ds.land) return pushPage('land', ds.land);
  if (ds.project) return pushPage('project', ds.project);
});
/* history.back() is answered later (on iPhone it can take longer than our page animations): a page opened in the
   meantime waits for it — or the late «back» closed the new page instead of the old one (signing in stayed on the form) */
let backPending = 0, backT = 0; const afterBack = [];
function backDone() { backPending = Math.max(0, backPending - 1); if (!backPending) { clearTimeout(backT); afterBack.splice(0).forEach((f) => f()); } }
function closeTop() { if (stack.length) { backPending++; clearTimeout(backT); backT = setTimeout(() => { backPending = 1; backDone(); }, 1500); history.back(); } }
function closeAll() { const n = stack.length; if (n) { stack.splice(0).forEach((p) => p.remove()); if (native) SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {}); history.go(-n); } }

let qT;
$('#q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => { F.q = e.target.value; renderLands(); }, 180); });
$('#filterBtn').addEventListener('click', openSheet);
$('#scrim').addEventListener('click', closeSheet);
$('#applyF').addEventListener('click', applySheet);
$('#alertF').addEventListener('click', () => {
  applySheet();
  pushPage('alerts', JSON.stringify({ project: F.project.split('~')[0], cat: F.cat, maxPrice: +F.maxP || 0, minFt: +F.minA || 0, maxFt: +F.maxA || 0 }));
});
$('#saveF').addEventListener('click', () => {
  applySheet();
  const d = DATA(); const parts = [];
  if (F.q) parts.push(`«${F.q}»`);
  if (F.project) { const [sl, pt] = F.project.split('~'); const p = d.projects.find((x) => x.slug === sl); parts.push(p ? (pt ? (projectParts(p) || []).find((x) => x.letter === pt)?.name || p.name : p.name) : F.project); }
  if (F.cat) parts.push(F.cat);
  if (F.minA || F.maxA) parts.push(`مساحة ${F.minA || 0}–${F.maxA || '∞'} قدم²`);
  if (F.minP || F.maxP) parts.push(`سعر ${F.minP || 0}–${F.maxP || '∞'}`);
  if (F.status !== 'av') parts.push({ res: 'محجوزة', sold: 'مباعة', '': 'كل الحالات' }[F.status] || '');
  const a = saved.all(); a.unshift({ name: parts.filter(Boolean).join(' · ') || 'كل الأراضي المتاحة', f: { ...F }, t: Date.now() }); saved.put(a.slice(0, 20));
  toast('تم حفظ البحث ✓ — تجده في «المزيد ← بحث محفوظ»'); renderContact();
});
$('#resetF').addEventListener('click', () => { resetFilters(); closeSheet(); });

/* pull to refresh on every tab */
document.querySelectorAll('.tab .scroller').forEach((sc) => {
  let y0 = null, dy = 0; const ind = sc.parentElement.querySelector('.ptr');
  sc.addEventListener('touchstart', (e) => { y0 = sc.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  sc.addEventListener('touchmove', (e) => {
    if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0);
    ind.style.transform = `translateY(${Math.min(dy, 90) - 50}px) rotate(${dy * 3}deg)`; ind.style.opacity = Math.min(1, dy / 70);
  }, { passive: true });
  sc.addEventListener('touchend', () => {
    if (y0 !== null && dy > 75) { ind.classList.add('spin'); refresh(true).finally(() => { ind.classList.remove('spin'); ind.style.cssText = ''; }); }
    else ind.style.cssText = '';
    y0 = null;
  });
});

/* ================= boot ================= */
function renderAll() {
  renderHome(); updateBell(); push.render(); renderLands(); renderProjects(); renderContact();
  if (current === 'favs') renderFavs();
}
let loading = null;
/* keep prices and availability live: on coming back to the app and every few minutes while it is open (never while
   someone is typing — the lists re-render) */
let lastFresh = Date.now();
function freshen(minGap = 60e3) {
  if (document.hidden || Date.now() - lastFresh < minGap) return;
  const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  refresh(false);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) freshen(); });
setInterval(() => freshen(170e3), 180e3);
function refresh(force) {
  if (loading) return loading;
  lastFresh = Date.now();
  const hadData = DATA().lands.length > 0;
  let raf = 0;
  loading = loadAll({ force, onPartial: hadData ? null : () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(renderAll); } })
    .then(() => Promise.all([loadChanges().then(() => (isOffice() ? accApi('changes_up').then((j) => addChanges(j.items)) : null)).catch(() => {}), loadOwnerLands(), refreshUnread(), loadNews()]))
    .then(() => { renderAll(); if (!guest()) favToast(); syncFavsDaily(); })
    .catch(() => { if (!DATA().lands.length) { $('#home .content').innerHTML = `<div class="empty">${I.wifi}<p>تعذّر الاتصال بالإنترنت</p><button class="btn ghost" id="retry">إعادة المحاولة</button></div>`; $('#retry').onclick = () => refresh(true); } else toast('تعذّر التحديث — تُعرض آخر بيانات محفوظة'); })
    .finally(() => { loading = null; });
  return loading;
}

initAdvUI({ toast, closeTop: () => closeTop() });
initStats({ toast });
initMailAdm({ toast, esc }); initMsgAll({ toast, esc });
initMarket({ toast, I, projects: () => DATA().projects });
initProjMap({ esc, I, toast, money, projects: () => DATA().projects, isAdmin: () => !!(session.user() || {}).admin, reopen: () => { closeTop(); setTimeout(() => pushPage('map'), 400); } });
initHold({ esc, I, toast, refreshData: () => refresh(false) });
initOps({ esc, I, toast, money, DATA: () => DATA(), refreshData: () => refresh(false) });
initExtras({ esc, I, toast, native, shareFile: (f, t, ti) => shareFile(f, t, ti) });
initSellMod({ esc, toast });
initOffers({ esc, toast, I });
initApply({ esc, toast, I, closeTop: () => closeTop(), openPdf: async (f) => {
  if (native) { const w = await Filesystem.writeFile({ path: f.name, data: b64(f.bytes), directory: Directory.Cache }); await Share.share({ title: f.name, files: [w.uri] }); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([f.bytes], { type: f.type })); a.download = f.name; a.click();
} });
initFavx({ DATA, esc, money, toast, I, findLand: (id) => findLand(id) });
initWallet({ toast, projects: () => DATA().projects, openUrl: (u) => openExternal(u), openWallet: (uid) => pushPage('wallet', String(uid)) });
loadBrand(accApi);
initOwnerUI({ esc, toast, I, money, projName: (s) => (DATA().projects.find((p) => p.slug === s) || {}).name || '', pushPage: (k, id) => pushPage(k, id), closeTop: () => closeTop(), waLink, CONTACT });
initChat({ esc, toast, I, money, pushPage: (k, id) => pushPage(k, id) });
initNews({ esc, toast, I });
initCalc({ esc, toast, I, money, waLink });
initContact({ esc, toast, I, waLink, CONTACT });
initViews({ esc, toast, I, money });
initPlanView({ project: (slug) => DATA().projects.find((x) => x.slug === slug), esc, toast, I, money, canDesign: () => can('design'), canPlots: () => !!session.token() && can('plots'), canOffer: () => canOffer(), pubLine: (l) => pubLine(l), guest: () => glock() });
initAdgen({ money, openDesign: (id) => pushPage('adgen', id), teamEv: (k, id, th) => teamEv(k, id, th), ownerOf: (id) => ownerOf(id), toast, api: accApi, myName: () => (session.user() || {}).name || '', landsOf: (slug) => DATA().lands.concat(naLands()).filter((x) => x.project === slug), openPlan: (slug) => pushPage('plan', slug), isAdmin: () => !!(session.user() || {}).admin, tpls: () => (session.user() || {}).tpl || [] });
initReport({ esc, toast, I, money, findLand: (id) => findLand(id) });
initTeam({ esc, I, toast });
initActs({ esc, toast, pushPage: (k, id) => pushPage(k, id), findLand: (id) => findLand(id), hasProject: (s) => DATA().projects.some((p) => p.slug === s), isPublicAd: (id) => ownerLands().some((x) => String(x.id) === String(id)),
  openDesign: (id, th) => { adgenWant(th); pushPage('adgen', id); }, renderDesign: (l, th, v) => renderDesign(l, DATA().projects, th, v) });
initSafety({ esc, I, toast, refreshData: () => refresh(true), saveFile: async (blob, name) => {   // a backup file: Documents/عمر الياسي on the phone, a download on the web
  if (!native) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); return; }
  const u8 = new Uint8Array(await blob.arrayBuffer());
  try { await Filesystem.writeFile({ path: 'عمر الياسي/' + name, data: b64(u8), directory: Directory.Documents, recursive: true }); toast('تم الحفظ في: المستندات ← عمر الياسي'); }
  catch { await shareFile({ bytes: u8, name, type: 'application/json' }, name, name); }
} });
startErrorReports(typeof __VERSION__ !== 'undefined' ? __VERSION__ : '', native ? Capacitor.getPlatform() : 'web');
const everywhere = () => { renderAll(); refreshOpenPrices(); document.querySelectorAll('.page').forEach((x) => x.dispatchEvent(new Event('oay:refresh'))); };
initPlotEdit({ esc, toast, I, money, DATA: () => DATA(), findLand: (id) => findLand(id), refreshData: () => refresh(true),
  saved: (slug, plot) => { if (patchPlot(slug, plot)) everywhere(); setTimeout(() => refresh(true).then(everywhere).catch(() => {}), 1500); } });
initLandImport({ esc, toast, I, money, DATA: () => DATA(), refreshData: () => refresh(true), reloadOwners: () => reloadOwners() });
initGrowth({ esc, toast, I, money, waLink, APP_URL, findLand: (id) => findLand(id), openExternal: (u) => openExternal(u), quoteToOffice: (t) => quoteToOffice(t), pushPage: (k, id) => pushPage(k, id) });
initCrm({ esc, toast, I, money, waLink, DATA: () => DATA(), pushPage: (k, id) => pushPage(k, id), closeTop: () => closeTop() });
window.__oayPush = push;   // the notification settings page talks to the push service
initMore({ isEn, setLang, esc, toast, I, pushPage: (k, id) => pushPage(k, id), closeTop: () => closeTop(), closeAll: () => closeAll(), waLink, CONTACT, EMBLEM, SITE, LOGO, DATA });
const syncNav = () => {
  const b = document.querySelector('.nwallet'); if (b) b.hidden = !isBroker();
  const g = guest(); document.body.classList.toggle('guest', g);
  const c = document.querySelector('.nav [data-tab="chats"]'); if (c) c.hidden = g;   // guests: a simpler bar (home · projects · more)
  const ln = document.querySelector('.nav [data-tab="lands"]'); if (ln) ln.hidden = glock();
  if (g && (current === 'chats' || (glock() && current === 'lands'))) showTab('home');
};
let wasGuest = guest();
/* after signing in (or out): the open land / project pages show (or hide) prices without reopening */
function refreshOpenPrices() {
  for (const pg of stack) {
    const l = pg._id && findLand(pg._id);
    if (l) { const a = pg.querySelector('.pricebox'); if (a) a.outerHTML = priceboxHTML(l); const b = pg.querySelector('.planbox'); if (b) b.innerHTML = planboxHTML(l); }
    pg.querySelectorAll('.lcard[data-land], .card[data-land]').forEach((c) => { const x = findLand(c.dataset.land); const pr = c.querySelector('.price'); if (x && pr) pr.outerHTML = priceHTML(x); });
  }
}
syncNav();
reloadOwners();
session.subs.add(() => { sendRef(); reloadOwners(); syncNav(); if (wasGuest !== guest()) { wasGuest = guest(); renderAll(); refreshOpenPrices(); document.querySelectorAll('.page').forEach((p) => p.dispatchEvent(new Event('oay:refresh'))); } renderContact(); refreshUnread(); push.link(); push.render(); updateBell(); if (current === 'chats') renderChatsTab($('#chats .content')); });

/* offline: a small bar on top; everything shown comes from what the phone saved last time */
function netState() {
  const off = navigator.onLine === false; const b = document.getElementById('offbar'); if (b) b.hidden = !off;
  document.body.classList.toggle('offline', off);
}
window.addEventListener('online', () => { netState(); refresh(false); loadNews(); refreshUnread(); });
window.addEventListener('offline', netState);
/* a fresh install: nothing of the app saved on this phone yet (read before anything is written at start-up) */
/* the first time the app is opened: a welcome screen over a project photo (new users only) */
function welcome() {
  try { if (!NEW_USER || session.token() || localStorage.getItem('oay:welcome1')) return; localStorage.setItem('oay:welcome1', '1'); } catch { return; }   // new users only: a fresh install, nobody signed in
  const ps = (DATA().projects || []).filter((p) => p.poster).sort((a, b) => b.available - a.available);
  const img = ps.length ? ps[0].poster : 'assets/villa-invest.jpg';
  const el = document.createElement('div'); el.className = 'wlc';
  el.innerHTML = `<img class="wlc-bg" src="${esc(img)}" alt="" onerror="this.src='assets/villa-invest.jpg'"><span class="wlc-shade"></span>
    <div class="wlc-top"><img src="assets/mark.png" alt="" onerror="this.remove()"><b>عمر الياسي للعقارات</b></div>
    <div class="wlc-body"><h1>أرضك في الشارقة…<br>بين يديك</h1><p>تصفّح المشاريع والمخططات التفاعلية، قارن الأسعار وخطط السداد، واحجز معاينتك — كله من مكان واحد.</p>
      <button class="wlc-go" data-wgo>ابدأ <svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button><button class="wlc-in" data-wsign>لديك حساب؟ <b>تسجيل الدخول</b></button></div>`;
  const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 350); };
  el.addEventListener('click', (e) => { if (e.target.closest('[data-wgo]')) close(); else if (e.target.closest('[data-wsign]')) { close(); pushPage('account'); } });
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('in'));
}
async function boot() {
  const spT = Date.now(); const spHide = () => { const sp = document.getElementById('splash'); if (sp && !sp.classList.contains('out')) setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 500); welcome(); }, Math.max(0, 1300 - (Date.now() - spT))); };
  startI18n();
  netState();
  track('open');
  setTimeout(ensureLine, 1500);   // the visitor's sales line, ready before he taps «اتصال»
  renderTicker();
  document.querySelectorAll('[data-i]').forEach((el) => { el.innerHTML = I[el.dataset.i] + el.innerHTML; });
  if (loadFromCache()) renderAll(); else { renderHome(); renderLands(); renderProjects(); renderContact(); }
  showTab('home');
  if (DATA().lands.length) spHide(); else { (loading || Promise.resolve()).finally(spHide); setTimeout(spHide, 6000); }
  // a staff invitation link (…/?inv=CODE): kept for the sign-up form, or used at once by a signed-in account
  {
    // a friend's invitation link (?ref=M…): kept for the sign-up form
    try { const ref = (new URLSearchParams(location.search).get('ref') || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (/^M[A-Z0-9]{6}$/.test(ref)) localStorage.setItem('oay:ref', ref); } catch { /* private mode */ }
    let inv = ''; try { inv = (new URLSearchParams(location.search).get('inv') || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); } catch { inv = ''; }
    if (inv) {
      try { history.replaceState(null, '', location.pathname); } catch { /* ignore */ }
      if (session.token()) {
        setTimeout(async () => { if (!(await uiConfirm('استخدام دعوة الموظف مع حسابك الحالي؟', { ok: 'استخدام الدعوة' }))) return; try { const j = await accApi('invite_redeem', { code: inv }); session.set(session.token(), j.user); toast('تمت إضافتك لفريق عمر الياسي للعقارات ✓'); } catch (e) { toast(e.message); } }, 800);
      } else { try { localStorage.setItem('oay:inv', inv); } catch { /* private mode */ } setTimeout(() => pushPage('account'), 700); }
    }
  }
  if (native) {
    SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});
    App.addListener('backButton', goBack);
    // links from the home-screen widget: com.omaralyassi.realestate://open/news | home | land/<id> | oland/<id>
    const widgetLink = (url) => {
      const sh = /^https:\/\/(?:www\.)?omaralyassirealestate\.com\/l\/([a-z0-9-]+)-([A-Za-z0-9]+)\/?/.exec(url || '');   // a shared plot link opened in the app
      if (sh) { keepRef(url, sh[1] + ':' + sh[2]); setTimeout(() => { closeAll(); refresh(false); openLandId(sh[1] + ':' + sh[2]); }, 400); return; }
      const m = /^com\.omaralyassi\.realestate:\/\/open\/([^/?#]+)(?:\/([^?#]+))?/.exec(url || ''); if (!m) return;
      const id = m[2] ? decodeURIComponent(m[2]) : ''; keepRef(url, m[1] === 'land' ? id : '');
      setTimeout(() => {
        if (m[1] === 'news') { closeAll(); showTab('home'); pushPage('news'); }
        else if (m[1] === 'land' && id) { closeAll(); openLandId(id); }
        else if (m[1] === 'oland' && id) { closeAll(); loadOwnerLands().then(() => pushPage('oland', id)); }
        else { closeAll(); showTab('home'); }
      }, 400);
    };
    App.addListener('appUrlOpen', ({ url }) => widgetLink(url));
    App.getLaunchUrl().then((r) => r && widgetLink(r.url)).catch(() => {});
    App.addListener('resume', () => { freshen(); checkUpdate(openExternal); });
    setTimeout(() => checkUpdate(openExternal), 4000);   // a newer version out? (at most every 30 minutes)
    setTimeout(() => SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {}), 150);
  }
  if (!native) setupWebApp();
  push.init(); push.render();
  if (session.token()) refreshMe().then(() => { renderContact(); loadOffers(); });
  onOffers(() => { updateBell(); renderContact(); refreshUnread(); if (current === 'chats') renderChatsTab($('#chats .content')); });
  setInterval(() => { if (!document.hidden && isBoss()) loadOffers(); }, 120000);
  await refresh(false);
  loadPinfo();
  maybeAskRating();
  if (location.hash === '#notify') { history.replaceState(null, '', location.pathname); setTimeout(() => push.enable(), 1200); }
  const hm = /^#land=(.+)$/.exec(location.hash);
  if (hm) { history.replaceState(null, '', location.pathname); openLandId(decodeURIComponent(hm[1])); }
  if (location.hash === '#news') { history.replaceState(null, '', location.pathname); setTimeout(() => pushPage('news'), 600); }
  if (location.hash === '#chat') { history.replaceState(null, '', location.pathname); showTab('chats'); }
  if (location.hash === '#updates') { history.replaceState(null, '', location.pathname); document.querySelector('[data-changes]')?.click(); }
}

/* Web / iPhone version: offline shell + "Add to Home Screen" hint */
function setupWebApp() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  let seen = false; try { seen = !!localStorage.getItem('oay:a2hs'); } catch { /* ignore */ }
  if (!ios || standalone || seen) return;
  const b = document.createElement('div');
  b.className = 'a2hs';
  b.innerHTML = `<img src="assets/emblem.png" alt=""><div><b>ثبّت التطبيق على جوالك</b><span>اضغط زر المشاركة <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg> في الأسفل ثم «إضافة إلى الشاشة الرئيسية»</span></div><button aria-label="إغلاق">✕</button>`;
  b.querySelector('button').onclick = () => { b.remove(); try { localStorage.setItem('oay:a2hs', '1'); } catch { /* ignore */ } };
  document.body.appendChild(b);
}
boot();
