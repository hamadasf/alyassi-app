/* App Review walkthrough: drives the real app inside the iPhone simulator while it is screen-recorded.
   Only the review-video workflow adds this file to the build; the App Store build never contains it. */
(function () {
  if (window.__RVTOUR) return; window.__RVTOUR = 1;
  var CFG = window.__RV || {};
  var HOST = 'http://127.0.0.1:8765';
  function ping(p) { try { fetch(HOST + p, { cache: 'no-store' }).catch(function () {}); } catch (e) { /* ignore */ } }
  function log(m) { ping('/log?m=' + encodeURIComponent(m)); }
  function shot(n) { ping('/shot?n=' + encodeURIComponent(n)); }
  var sleep = function (s) { return new Promise(function (r) { setTimeout(r, s * 1000); }); };

  // ---- overlay: caption bar + tap marker ----
  var css = document.createElement('style');
  css.textContent = '#rvcap{position:fixed;left:10px;right:10px;top:calc(env(safe-area-inset-top) + 60px);z-index:2147483647;' +
    'background:rgba(15,23,42,.88);color:#fff;font:600 15px/1.35 -apple-system,system-ui,sans-serif;padding:10px 14px;border-radius:12px;' +
    'direction:ltr;text-align:left;pointer-events:none;transition:opacity .3s}#rvcap small{display:block;font-weight:400;opacity:.8;font-size:12px;margin-top:2px}' +
    '.rvdot{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(239,68,68,.45);border:3px solid #ef4444;' +
    'z-index:2147483647;pointer-events:none;transition:transform .5s,opacity .5s}';
  document.head.appendChild(css);
  var cap = document.createElement('div'); cap.id = 'rvcap'; cap.style.opacity = '0';
  function caption(t, sub) { cap.innerHTML = t + (sub ? '<small>' + sub + '</small>' : ''); cap.style.opacity = '1'; log('caption: ' + t); }
  function dot(x, y) {
    var d = document.createElement('div'); d.className = 'rvdot'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.body.appendChild(d);
    setTimeout(function () { d.style.transform = 'scale(1.6)'; d.style.opacity = '0'; }, 350); setTimeout(function () { d.remove(); }, 1000);
  }

  // ---- finding and using elements ----
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; }
  function all(sel, text) {
    return Array.prototype.filter.call(document.querySelectorAll(sel), function (el) {
      return visible(el) && (!text || (el.textContent || '').indexOf(text) >= 0) && !el.closest('#rvcap');
    });
  }
  async function find(sel, text, secs) {
    for (var i = 0; i < (secs || 12) * 4; i++) { var a = all(sel, text); if (a.length) return a[a.length - 1]; await sleep(0.25); }
    throw new Error('not found: ' + sel + (text ? ' «' + text + '»' : ''));
  }
  // a tap like a finger's: the element under the point gets the click, found again right before it (lists re-render)
  async function tap(el, pause, text) {
    var sel = typeof el === 'string' ? el : null;
    if (sel) el = await find(sel, text);
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await sleep(0.8);
    if (sel && !el.isConnected) el = await find(sel, text);
    var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 90);
    dot(x, y); await sleep(0.45);
    var hit = document.elementFromPoint(x, y);
    var tg = hit && el.contains(hit) ? hit : el;
    tg.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y }));
    await sleep(pause == null ? 1.6 : pause);
  }
  async function type(el, text, secret) {
    if (typeof el === 'string') el = await find(el);
    el.scrollIntoView({ block: 'center', behavior: 'smooth' }); await sleep(0.4);
    var r = el.getBoundingClientRect(); dot(r.left + r.width / 2, r.top + r.height / 2); el.focus(); el.value = '';
    for (var i = 0; i < text.length; i++) { el.value += text[i]; el.dispatchEvent(new Event('input', { bubbles: true })); await sleep(secret ? 0.05 : 0.07); }
    el.dispatchEvent(new Event('change', { bubbles: true })); el.blur(); await sleep(0.5);
  }
  async function scrollBy(sel, dy, secs) {
    var el = await find(sel); var n = Math.max(1, Math.round((secs || 2) * 30));
    for (var i = 0; i < n; i++) { el.scrollTop += dy / n; await sleep(1 / 30); }
  }
  async function back() { var b = all('[data-back]'); if (b.length) await tap(b[b.length - 1]); else { history.back(); await sleep(1.5); } }
  async function step(name, fn) { log('step: ' + name); try { await fn(); log('ok: ' + name); } catch (e) { log('FAIL ' + name + ': ' + e.message); shot('fail-' + name); } }
  function tab(t) { return '.nav [data-tab="' + t + '"]'; }

  async function run() {
    log('tour start, demo e-mail set: ' + (CFG.email ? 'yes' : 'no') + ', demo password set: ' + (CFG.pass ? 'yes' : 'no'));
    for (var i = 0; i < 60 && !all('#home [data-project], #home .card').length; i++) await sleep(0.5);   // the first launch downloads the projects
    await sleep(1.5); document.body.appendChild(cap);
    caption('Omar Al Yassi Real Estate', 'App Review walkthrough · recorded on the iPhone simulator');
    await sleep(2.5);
    await step('welcome', async function () { var w = all('[data-wgo]'); if (w.length) { await sleep(2); await tap(w[0]); } });
    await step('home', async function () {
      caption('Home', 'Sharjah land projects, available plots and real-estate news');
      await sleep(1.5); await scrollBy('#home .scroller', 900, 3); await sleep(1); await scrollBy('#home .scroller', -900, 1.5); shot('01-home');
    });
    await step('project', async function () {
      caption('Projects', 'Each project has photos, prices and an interactive plot plan');
      await tap(tab('projects')); await sleep(2.5); await tap('#projects [data-project] .ph', 3); shot('02-project');
      caption('Interactive plot plan', 'Tap a plot to see its status and price');
      await tap('.btn[data-plan]', 7); shot('03-plan');
      await back(); await back();
    });
    await step('signup-form', async function () {
      caption('Sign up', 'More → Sign in / New account');
      await tap(tab('contact')); await tap('.mprof[data-account]', 2.5);
      await tap('[data-accmode="register"]');
      caption('Sign up', 'Name, e-mail, mobile and password. A 6-digit code is then e-mailed to confirm the address.');
      var f = await find('#accForm');
      await type(f.querySelector('[name=name]'), 'Review Demo');
      await type(f.querySelector('[name=email]'), 'new.member@example.com');
      var ph = f.querySelector('[name=phone]'); if (ph && visible(ph)) await type(ph, '501234567');
      await type(f.querySelector('[name=password]'), 'Example-Pass-1', true);
      var t = await find('.terms-ok'); t.scrollIntoView({ block: 'center', behavior: 'smooth' }); await sleep(1);
      caption('Sign up', 'Signing up accepts the Terms and Privacy Policy, which have zero tolerance for abusive content or users.');
      await sleep(4); shot('04-signup');
    });
    if (!CFG.email || !CFG.pass) { caption('End of walkthrough', 'Signed-in parts need the demo account'); await sleep(3); return; }
    await step('login', async function () {
      caption('Sign in', 'Using the demo account given in the review notes');
      await tap('[data-accmode="login"]');
      var f = await find('#accForm');
      await type(f.querySelector('[name=email]'), CFG.email);
      await type(f.querySelector('[name=password]'), CFG.pass, true);
      await tap('#accGo', 1);
      for (var i = 0; i < 40 && !localStorage.getItem('oay:acc_token'); i++) await sleep(0.25);
      if (!localStorage.getItem('oay:acc_token')) { var e = all('#accErr'); throw new Error('no session: ' + (e.length ? e[0].textContent : '')); }
      await sleep(2); shot('05-signed-in');
      var b = all('[data-back]'); if (b.length) await back();
    });
    var blockedSomeone = false;
    await step('group-report-block', async function () {
      caption('Member group chat', 'Every message from another member has Report and Block');
      await tap(tab('chats'), 2); await tap('[data-group]', 3);
      var rep = await find('[data-grep]', '', 15); rep.scrollIntoView({ block: 'center', behavior: 'smooth' }); await sleep(2); shot('06-group');
      await tap(rep, 2);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // keep the keyboard from covering the dialog
      caption('Report a message', 'The report goes to the moderators and is reviewed within 24 hours; the message is hidden at once');
      await sleep(4); shot('07-report');
      await tap('.odlg-card [data-no]', 1.5);   // cancelled in this recording, so no real report is filed
      caption('Block a member', 'Hides all of that member’s messages and listings');
      await tap('[data-gblock]', 2); shot('08-block-ask');
      await tap('.odlg-card [data-ok]', 2.5); blockedSomeone = true; shot('09-blocked');
      await back();
    });
    await step('unblock', async function () {
      caption('Blocked members', 'More → Settings → Blocked users, with Unblock');
      await tap(tab('contact')); await tap('[data-settings]', 2); await tap('[data-blocked]', 3); shot('10-blocked-list');
      if (blockedSomeone) { await tap('[data-unblock]', 2.5); shot('11-unblocked'); }
      await back();
    });
    await step('delete-account', async function () {
      caption('Delete account', 'More → Settings → Delete account');
      await tap('[data-delacc]', 2); shot('12-delete-1');
      caption('Delete account', 'Two confirmations, then the account and all its listings are deleted');
      await tap('.odlg-card [data-ok]', 2.5); shot('13-delete-2');
      caption('Delete account', 'Cancelled here only so the demo account stays available for your review');
      await sleep(3); await tap('.odlg-card [data-no]', 1.5);
      await back();
    });
    await step('logout', async function () {
      caption('Sign out'); await tap(tab('contact')); await tap('[data-logout]', 2.5); shot('14-signed-out');
    });
    caption('End of walkthrough'); await sleep(3);
  }
  function start() { run().catch(function (e) { log('FAIL tour: ' + e.message); }).then(function () { ping('/done'); }); }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
