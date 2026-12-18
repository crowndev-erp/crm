'use strict';
/* ================= Crown ERP — domain edition: screens that only exist on the domain =================
   • «خروج» button next to the bell
   • on «المستخدمون والصلاحيات»: the list of e-mails allowed to enter (owner adds / stops them);
     after the person activates his account with that e-mail he appears in «+ مستخدم» to get his role */
(function () {
  if (!window.DOMAIN) return;
  // logout button
  const paint = () => {
    const host = document.getElementById('who'); if (!host || host.querySelector('[data-dlogout]')) return;
    host.insertAdjacentHTML('beforeend', `<button class="btn sm ghost" data-dlogout title="${L('تسجيل الخروج', 'Sign out')}">${L('خروج', 'Sign out')}</button>`);
    host.querySelector('[data-dlogout]').onclick = async () => { if (await askYesNo(L('تسجيل الخروج من السيستم؟', 'Sign out?'))) domainLogout(); };
  };
  new MutationObserver(paint).observe(document.documentElement, { childList: true, subtree: true });

  // allowed e-mails
  const isOwner = () => DOMAIN_USERS.me().role === 'owner';
  { const base = VIEWS.users.render; VIEWS.users.render = function () {
    const P = DOMAIN_USERS.list().sort((a, b) => (b.role === 'owner') - (a.role === 'owner') || a.email.localeCompare(b.email));
    return `<div class="card"><h2>${L('الإيميلات المسموح لها تدخل السيستم', 'E-mails allowed to sign in')} <small>${N(P.length)}</small> ${S.settings?.srvsec?.v >= 2 ? `<span class="pill ok">🛡 ${L('الصلاحيات مقفولة على السيرفر', 'Server-side access on')}</span>` : `<span class="pill warn">${L('حماية السيرفر لسه ماتشغّلتش', 'Server-side access not installed')}</span>`} ${S.settings?.mfa?.v >= 1 ? `<span class="pill ok">🔐 ${L('التحقق بخطوتين إجباري', '2-step verification required')}</span>` : `<span class="pill warn">${L('التحقق بخطوتين لسه مش مقفول على السيرفر', '2-step not enforced on server')}</span>`} ${S.settings?.mailbk?.at ? `<span class="pill ${(Date.now() - new Date(S.settings.mailbk.at)) / 864e5 > 8 ? 'bad' : 'ok'}">✉️ ${L('آخر نسخة على الإيميل', 'Last e-mail backup')}: ${esc(String(S.settings.mailbk.at).slice(0, 10))}</span>` : `<span class="pill mut">${L('النسخة الأسبوعية على الإيميل لسه ما اتفعّلتش', 'Weekly e-mail backup not set up')}</span>`}</h2>
      <p class="sub">${L('1) ضيف إيميل الموظف هنا. 2) يفتح عنوان السيستم ويدوس «أول مرة؟ فعّل حسابك» ويعمل كلمة سر بنفسه ويأكد الإيميل. 3) بعدها يظهر في «+ مستخدم» تحت، وتحدد دوره وصلاحياته. محدش يقدر يدخل بإيميل مش في القايمة دي، وأي إيميل تعمله «إيقاف» بيتقفل عليه السيستم فوراً.', '1) Add the e-mail. 2) The person activates the account. 3) Then give the role below.')}</p>
      ${isOwner() ? `<div class="bar" style="flex-wrap:wrap"><label class="f" style="max-width:260px">${L('الإيميل', 'E-mail')}<input id="duE" type="email" dir="ltr"></label><label class="f" style="max-width:220px">${L('الاسم', 'Name')}<input id="duN"></label><button class="btn pri" data-act="duAdd">${L('إضافة', 'Add')}</button></div>` : ''}
      ${table([{ h: L('الإيميل', 'E-mail') }, { h: L('الاسم', 'Name') }, { h: L('الحالة', 'Status') }, { h: '' }],
        P.map(p => `<tr>${td(`<span dir="ltr">${esc(p.email)}</span>${p.role === 'owner' ? ` <span class="pill">${L('مسئول النظام', 'Owner')}</span>` : ''}`)}${td(esc(p.name || ''))}${td(!p.active ? `<span class="pill bad">${L('موقوف', 'Stopped')}</span>` : p.user_id ? `<span class="pill ok">${L('مفعّل', 'Active')}</span>` : `<span class="pill mut">${L('لسه ما فعّلش حسابه', 'Not activated yet')}</span>`)}${td(isOwner() && p.email !== DOMAIN_USERS.me().email ? `<button class="btn sm" data-act="duAct" data-e="${esc(p.email)}" data-v="${p.active ? '0' : '1'}">${p.active ? L('إيقاف', 'Stop') : L('تفعيل', 'Allow')}</button> <button class="btn sm ghost" data-act="duRole" data-e="${esc(p.email)}" data-v="${p.role === 'owner' ? 'member' : 'owner'}">${p.role === 'owner' ? L('شيل صلاحية مسئول النظام', 'Remove owner') : L('اجعله مسئول نظام', 'Make owner')}</button>${p.user_id ? ` <button class="btn sm ghost" data-act="duMfa" data-e="${esc(p.email)}" title="${L('لو غيّر موبايله أو مسح التطبيق', 'If he changed or lost his phone')}">${L('تصفير التحقق بخطوتين', 'Reset 2-step')}</button>` : ''}` : '')}</tr>`), '', 'stack')}</div>` + base.apply(this, arguments);
  }; }
  const run = async (fn, ok) => { try { await fn(); toast(ok); render(); } catch (e) { toast(L('ماتنفذش: ', 'Failed: ') + esc(e.message || e)); } };
  ACT.duAdd = () => {
    const e = document.getElementById('duE').value.trim().toLowerCase(), n = document.getElementById('duN').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast(L('اكتب إيميل صحيح', 'Enter a valid e-mail'));
    run(() => DOMAIN_USERS.add(e, n), L('اتضاف ✓ — قوله يفتح السيستم ويدوس «أول مرة؟ فعّل حسابك»', 'Added ✓'));
  };
  ACT.duAct = async el => { if (el.dataset.v === '0' && !(await askYesNo(L(`إيقاف ${el.dataset.e}؟ مش هيقدر يدخل السيستم خالص.`, 'Stop this user?')))) return; run(() => DOMAIN_USERS.setActive(el.dataset.e, el.dataset.v === '1'), L('اتحفظ ✓', 'Saved ✓')); };
  ACT.duRole = async el => { if (!(await askYesNo(el.dataset.v === 'owner' ? L(`${el.dataset.e} هيبقى مسئول نظام: يشوف ويعدّل كل حاجة ويضيف ويوقف مستخدمين. متأكد؟`, 'Make owner?') : L('شيل صلاحية مسئول النظام؟', 'Remove owner?')))) return; run(() => DOMAIN_USERS.setRole(el.dataset.e, el.dataset.v), L('اتحفظ ✓', 'Saved ✓')); };

  ACT.duMfa = async el => { if (!(await askYesNo(L(`تصفير التحقق بخطوتين لـ ${el.dataset.e}؟ استخدمها بس لو غيّر موبايله أو ضاع منه. أول ما يدخل تاني هيصوّر كود جديد.`, 'Reset 2-step verification?')))) return; run(() => DOMAIN_USERS.resetMfa(el.dataset.e), L('اتصفّر ✓ — هيفعّله من جديد أول ما يدخل', 'Reset ✓')); };

  // auto-lock after 10 minutes without use (any tab counts; waits for pending saves)
  { const IDLE = window.CROWN_IDLE_MS || 10 * 60 * 1000, K = 'crown-last-use';
    const now = () => Date.now(), get = () => { try { return +localStorage.getItem(K) || now(); } catch (e) { return now(); } };
    let mark = 0, warned = false;
    // a move or click after a long break (laptop asleep, tab left open) must lock first — not count as «still using it»
    const touch = () => { const t = now(); if (window.DOMAIN_IN && t - get() >= IDLE) { check(); return; } if (t - mark < 5000) return; mark = t; warned = false; try { localStorage.setItem(K, String(t)); } catch (e) {} };
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => addEventListener(ev, touch, { passive: true, capture: true }));
    const check = () => {
      if (!window.DOMAIN_IN) { touch(); return; }   // still on the sign-in screen
      const gone = now() - get();
      if (gone >= IDLE) {
        const st = document.getElementById('saveChip')?.dataset.st;
        if (st === 'saving' || st === 'pending') return;   // let the last save finish first
        try { localStorage.removeItem(K); } catch (e) {}
        domainLogout();
      } else if (gone >= IDLE - 60000 && !warned) { warned = true; toast(L('السيستم هيتقفل خلال دقيقة لعدم الاستخدام — حرّك الماوس عشان يفضل مفتوح', 'Locking in 1 minute for inactivity')); }
    };
    // a tab reopened long after its last use: sign out before the data shows
    if (now() - get() >= IDLE) { try { localStorage.removeItem(K); } catch (e) {} domainLogout(); }
    else touch();
    setInterval(check, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    addEventListener('focus', check); addEventListener('pageshow', check);
  }
})();
/* backup files kept in the system open through a short-lived signed link */
document.addEventListener('click', async e => {
  const a = e.target.closest?.('a[href^="/_blob/"]'); if (!a || !window.DOMAIN) return;
  e.preventDefault(); const id = decodeURIComponent(a.getAttribute('href').slice(7));
  try { const as = await claude.use('assets'); const u = await as.url(id); if (u) window.open(u, '_blank', 'noopener'); else toast(L('الملف مش موجود', 'File not found')); } catch (err) { toast(L('تعذر فتح الملف', 'Could not open the file')); }
}, true);
