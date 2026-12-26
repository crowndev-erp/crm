'use strict';
/* ================= Crown ERP — domain edition (Supabase) =================
   Gives the app the same services it has elsewhere — claude.use('db' | 'user' | 'assets' | 'downloads') —
   backed by the company's own Supabase project:
     db        → table public.records (col, id, data) with live updates for everyone
     user      → Supabase Auth (e-mail + password); who may enter is the list public.app_users
     assets    → private storage bucket «attachments» (opened through short-lived signed links)
     downloads → files saved by the browser
   Nothing of the system is shown before a successful login: the page stays hidden behind the login form. */
(function () {
  const CFG = window.CROWN_CFG || {};
  window.DOMAIN = true;
  const sb = supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
  window.SB = sb;

  /* ---------- the page stays hidden until login ---------- */
  document.documentElement.classList.add('crown-locked');
  const st = document.createElement('style');
  st.textContent = `html.crown-locked body>*:not(.crown-lock){visibility:hidden!important}html.crown-locked body{background:#2A0314!important}
  .crown-lock{position:fixed;inset:0;z-index:9999;background:linear-gradient(180deg,#720F39 0%,#4A0824 60%,#2A0314 100%);display:flex;align-items:center;justify-content:center;font-family:Plex,sans-serif;direction:rtl}
  .crown-lock form,.crown-lock .bx{background:#fff;border-radius:14px;padding:24px 26px;width:min(380px,92vw);display:grid;gap:10px;color:#2A1A20}
  .crown-lock input{padding:10px;border:1px solid #E6D9DE;border-radius:8px;font-size:16px;font-family:inherit}
  .crown-lock button{padding:10px;border-radius:8px;border:0;background:#720F39;color:#fff;font:inherit;font-size:15px;cursor:pointer}
  .crown-lock button.lnk{background:none;color:#720F39;padding:2px;font-size:13px;text-decoration:underline}
  .crown-lock .msg{min-height:18px;font-size:13px}.crown-lock .bad{color:#b42318}.crown-lock .ok{color:#0f7a3d}
  .crown-lock .t{color:#720F39;font-size:20px;font-weight:700}.crown-lock .s{color:#7A6870;font-size:13px}`;
  document.head.appendChild(st);

  let box = null;
  const lock = html => {
    document.documentElement.classList.add('crown-locked');
    if (!box) { box = document.createElement('div'); box.className = 'crown-lock'; (document.body || document.documentElement).appendChild(box); }
    box.innerHTML = html; setTimeout(() => box?.querySelector('input')?.focus(), 50); return box;
  };
  const unlock = () => { box?.remove(); box = null; document.documentElement.classList.remove('crown-locked'); };
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const back = location.origin + location.pathname;
  const ar = e => { const m = String(e?.message || e || ''); return /Invalid login/i.test(m) ? 'الإيميل أو كلمة السر غلط' : /Email not confirmed/i.test(m) ? 'لسه ما أكدتش الإيميل — افتح رسالة التأكيد اللي وصلتك' : /rate limit|too many/i.test(m) ? 'محاولات كتير — استنى شوية وجرّب تاني' : /least 8|weak|short/i.test(m) ? 'كلمة السر ضعيفة — 8 حروف على الأقل وفيها أرقام وحروف' : /already registered/i.test(m) ? 'الإيميل ده ليه حساب بالفعل — ادخل بيه أو استخدم «نسيت كلمة السر»' : /fetch|network/i.test(m) ? 'مفيش اتصال بالإنترنت' : m; };

  // تنبيهات الأمان من صفحة الدخول (الإيميل بيوصل للمالك؛ الـ function بتتجاهل الإيميلات المش مسجّلة وبتحدد عدد الرسائل)
  const pubAlert = (type, email) => { try { fetch(String(CFG.url || '').replace(/\/$/, '') + '/functions/v1/security-alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, email: email || '', ua: navigator.userAgent }) }).catch(() => {}); } catch (e) {} };
  const bump = k => { let n = 0; try { n = +(sessionStorage.getItem(k) || 0) + 1; sessionStorage.setItem(k, String(n)); } catch (e) {} return n; };
  let ready, readyOk; ready = new Promise(r => { readyOk = r; });
  const me = { id: '', email: '', name: '', role: '' };
  let people = [];                                  // public.app_users (for names and the users screen)

  function loginForm(note) {
    const b = lock(`<form><span class="t">تسجيل الدخول</span><span class="s">Crown Developments</span>
      <input name="e" type="email" placeholder="الإيميل" autocomplete="username" dir="ltr">
      <input name="p" type="password" placeholder="كلمة السر" autocomplete="current-password" dir="ltr">
      <span class="msg ${note?.ok ? 'ok' : 'bad'}">${E(note?.t || '')}</span><button>دخول</button>
      <div style="display:flex;justify-content:space-between"><button type="button" class="lnk" data-fg>نسيت كلمة السر؟</button><button type="button" class="lnk" data-su>أول مرة؟ فعّل حسابك</button></div></form>`);
    const f = b.querySelector('form'), msg = f.querySelector('.msg');
    f.onsubmit = async e => { e.preventDefault(); msg.className = 'msg'; msg.textContent = 'جاري الدخول…';
      const { error } = await sb.auth.signInWithPassword({ email: f.e.value.trim().toLowerCase(), password: f.p.value });
      if (error) { msg.className = 'msg bad'; msg.textContent = ar(error); f.p.value = ''; const em = f.e.value.trim().toLowerCase(); if (/Invalid login/i.test(error.message || '') && bump('crown-bad|' + em) % 3 === 0) pubAlert('badpass', em); } };
    f.querySelector('[data-fg]').onclick = () => forgotForm(f.e.value);
    f.querySelector('[data-su]').onclick = () => signupForm(f.e.value);
  }
  function forgotForm(email) {
    const b = lock(`<form><span class="t">نسيت كلمة السر</span><span class="s">هيوصلك إيميل فيه لينك تعمل منه كلمة سر جديدة.</span>
      <input name="e" type="email" placeholder="الإيميل" dir="ltr" value="${E(email || '')}"><span class="msg"></span><button>ابعت اللينك</button><button type="button" class="lnk" data-bk>رجوع للدخول</button></form>`);
    const f = b.querySelector('form'), msg = f.querySelector('.msg');
    f.querySelector('[data-bk]').onclick = () => loginForm();
    f.onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.resetPasswordForEmail(f.e.value.trim().toLowerCase(), { redirectTo: back });
      msg.className = 'msg ' + (error ? 'bad' : 'ok'); msg.textContent = error ? ar(error) : 'لو الإيميل مسجّل عندنا، هيوصلك لينك خلال دقايق (بص في الـ Spam كمان).'; };
  }
  function signupForm(email) {
    const b = lock(`<form><span class="t">تفعيل حسابك</span><span class="s">للي مسئول النظام ضاف إيميله. اكتب إيميلك واعمل كلمة سر، وهيوصلك إيميل تأكيد.</span>
      <input name="e" type="email" placeholder="الإيميل" dir="ltr" value="${E(email || '')}"><input name="p" type="password" placeholder="كلمة سر جديدة (8 حروف على الأقل)" autocomplete="new-password" dir="ltr">
      <input name="p2" type="password" placeholder="اكتبها تاني" autocomplete="new-password" dir="ltr"><span class="msg"></span><button>تفعيل</button><button type="button" class="lnk" data-bk>رجوع للدخول</button></form>`);
    const f = b.querySelector('form'), msg = f.querySelector('.msg');
    f.querySelector('[data-bk]').onclick = () => loginForm();
    f.onsubmit = async e => { e.preventDefault();
      if (f.p.value.length < 8) { msg.className = 'msg bad'; msg.textContent = 'كلمة السر لازم 8 حروف على الأقل'; return; }
      if (f.p.value !== f.p2.value) { msg.className = 'msg bad'; msg.textContent = 'كلمتين السر مش زي بعض'; return; }
      const { error } = await sb.auth.signUp({ email: f.e.value.trim().toLowerCase(), password: f.p.value, options: { emailRedirectTo: back } });
      if (error) { msg.className = 'msg bad'; msg.textContent = ar(error); return; }
      loginForm({ ok: 1, t: 'وصلك إيميل تأكيد — افتحه ودوس على اللينك، وبعدين ادخل من هنا.' }); };
  }
  function newPassForm() {
    const b = lock(`<form><span class="t">كلمة سر جديدة</span><input name="p" type="password" placeholder="كلمة السر الجديدة (8 حروف على الأقل)" autocomplete="new-password" dir="ltr">
      <input name="p2" type="password" placeholder="اكتبها تاني" autocomplete="new-password" dir="ltr"><span class="msg"></span><button>حفظ</button></form>`);
    const f = b.querySelector('form'), msg = f.querySelector('.msg');
    f.onsubmit = async e => { e.preventDefault();
      if (f.p.value.length < 8 || f.p.value !== f.p2.value) { msg.className = 'msg bad'; msg.textContent = f.p.value.length < 8 ? 'كلمة السر لازم 8 حروف على الأقل' : 'كلمتين السر مش زي بعض'; return; }
      const { error } = await sb.auth.updateUser({ password: f.p.value }); if (error) { msg.className = 'msg bad'; msg.textContent = ar(error); return; }
      enter(); };
  }
  function blocked(email) {
    pubAlert('blocked', email);
    lock(`<div class="bx"><span class="t">حسابك لسه مش متفعّل</span><span class="s">الإيميل <b dir="ltr">${E(email)}</b> مش في قايمة المستخدمين المسموح لهم، أو اتوقف. كلّم مسئول النظام يضيفك من «المستخدمون والصلاحيات».</span><button data-out>خروج</button></div>`)
      .querySelector('[data-out]').onclick = () => sb.auth.signOut();
  }

  /* ---------- التحقق بخطوتين (كود من تطبيق على الموبايل بيتغير كل 30 ثانية) ---------- */
  const codeIn = `<input name="c" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="الكود (6 أرقام)" dir="ltr" style="text-align:center;font-size:22px;letter-spacing:6px">`;
  const out = b => { const x = b.querySelector('[data-out]'); if (x) x.onclick = () => sb.auth.signOut(); };
  function mfaCode(factorId) {
    const b = lock(`<form><span class="t">كود التحقق</span><span class="s">افتح تطبيق التحقق على موبايلك (Google Authenticator / Microsoft Authenticator) واكتب الكود اللي ظاهر قدام «Crown ERP».</span>
      ${codeIn}<span class="msg"></span><button>تأكيد</button><button type="button" class="lnk" data-out>خروج</button></form>`);
    const f = b.querySelector('form'), msg = f.querySelector('.msg'); out(b);
    f.c.oninput = () => { f.c.value = f.c.value.replace(/\D/g, ''); if (f.c.value.length === 6) f.requestSubmit(); };
    f.onsubmit = async e => { e.preventDefault(); if (f.c.value.length !== 6) return;
      msg.className = 'msg'; msg.textContent = 'جاري التأكيد…';
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: f.c.value });
      if (error) { msg.className = 'msg bad'; msg.textContent = /invalid|expired/i.test(error.message || '') ? 'الكود غلط أو خلص وقته — اكتب الكود الجديد' : ar(error); f.c.value = ''; if (bump('crown-badc') % 3 === 0) sb.auth.getUser().then(r => pubAlert('badcode', r?.data?.user?.email || '')); return; }
      enter(); };
  }
  async function mfaEnroll() {
    const { data: fs } = await sb.auth.mfa.listFactors();
    for (const x of (fs?.all || []).filter(x => x.status !== 'verified')) { try { await sb.auth.mfa.unenroll({ factorId: x.id }); } catch (e) {} }
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Crown ERP ' + new Date().toISOString().slice(0, 10) + ' ' + Math.random().toString(36).slice(2, 8), issuer: 'Crown ERP' });
    if (error) { lock(`<div class="bx"><span class="t">تعذّر تفعيل التحقق بخطوتين</span><span class="s bad">${E(ar(error))}</span><button data-re>حاول تاني</button><button type="button" class="lnk" data-out>خروج</button></div>`); out(box); box.querySelector('[data-re]').onclick = () => location.reload(); return; }
    let qr = String(data.totp.qr_code || ''); const i = qr.indexOf('<svg'); if (i >= 0) qr = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr.slice(i));
    const b = lock(`<form><span class="t">فعّل التحقق بخطوتين</span>
      <span class="s">مرة واحدة بس: 1) نزّل على موبايلك <b>Google Authenticator</b> أو <b>Microsoft Authenticator</b>. 2) من التطبيق دوس <b>+</b> وصوّر الكود ده. 3) اكتب الـ 6 أرقام اللي هتظهر.</span>
      <img src="${E(qr)}" alt="QR" style="width:190px;height:190px;margin:auto;background:#fff">
      <span class="s" style="text-align:center">مش عارف تصوّر؟ اكتب الكود ده في التطبيق يدوي:<br><b dir="ltr" style="font-family:monospace;user-select:all">${E(data.totp.secret)}</b></span>
      ${codeIn}<span class="msg"></span><button>تفعيل</button><button type="button" class="lnk" data-out>خروج</button></form>`);
    const f = b.querySelector('form'), msg = f.querySelector('.msg'); out(b);
    f.c.oninput = () => { f.c.value = f.c.value.replace(/\D/g, ''); };
    f.onsubmit = async e => { e.preventDefault(); if (f.c.value.length !== 6) { msg.className = 'msg bad'; msg.textContent = 'اكتب الـ 6 أرقام'; return; }
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: f.c.value });
      if (error) { msg.className = 'msg bad'; msg.textContent = 'الكود غلط — اتأكد إن ساعة الموبايل مظبوطة واكتب الكود الجديد'; f.c.value = ''; return; }
      // تنبيه للمالك: موبايل جديد اتربط بالحساب ده (لو مش صاحب الحساب اللي عمله، المالك يصفّره على طول)
      try { const u = (await sb.auth.getUser())?.data?.user; if (u) sb.from('records').insert({ col: 'seclog', id: 'mf' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data: { type: 'mfaenroll', uid: u.id, name: u.email, ua: navigator.userAgent.slice(0, 200), h: 'login', at: new Date().toISOString() } }).then(() => {}, () => {}); } catch (e) {}
      enter(); };
  }

  let entered = false, recovering = /type=recovery/.test(location.hash);
  let entering = false;
  async function enter() {
    if (entered || entering) return;      // SIGNED_IN and INITIAL_SESSION can both fire: run once
    entering = true;
    try { return await enter0(); } finally { entering = false; }
  }
  async function enter0() {
    const { data: { user } } = await sb.auth.getUser(); if (!user) return loginForm();
    const { data: ok, error } = await sb.rpc('link_me');
    if (error) return loginForm({ t: ar(error) });
    if (!ok) return blocked(user.email);
    // التحقق بخطوتين إجباري: من غيره السيرفر مش بيبعت أي بيانات
    if (sb.auth.mfa) {
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel !== 'aal2') {
        const { data: fs } = await sb.auth.mfa.listFactors();
        const t = (fs?.totp || []).find(f => f.status === 'verified');
        return t ? mfaCode(t.id) : await mfaEnroll();
      }
    }
    const { data: ps } = await sb.from('app_users').select('email,user_id,name,role,active');
    people = ps || []; const mine = people.find(p => p.user_id === user.id) || {};
    Object.assign(me, { id: user.id, email: user.email, name: mine.name || user.email, role: mine.role || 'member' });
    entered = true; window.DOMAIN_IN = true; unlock(); readyOk();
    // أول دخول من الجهاز / المتصفح ده → تنبيه للمالك
    try { const dk = 'crown-dev-' + user.id; if (!localStorage.getItem(dk)) { localStorage.setItem(dk, new Date().toISOString()); sb.from('records').insert({ col: 'seclog', id: 'nd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data: { type: 'newdevice', uid: user.id, name: me.name, ua: navigator.userAgent.slice(0, 200), h: 'login', at: new Date().toISOString() } }).then(() => {}, () => {}); } } catch (e) {}
  }
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') { recovering = true; return newPassForm(); }
    if (ev === 'SIGNED_OUT') { if (entered) location.reload(); else loginForm(); return; }
    if (session && !recovering && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION')) setTimeout(enter, 0);
    if (!session && ev === 'INITIAL_SESSION') loginForm();
  });
  window.domainLogout = () => sb.auth.signOut();

  /* ---------- db: collections kept in memory, filled from public.records and kept live ---------- */
  const mem = {}, subs = {}, loaded = {};
  const col = c => (mem[c] = mem[c] || new Map());
  const snapOf = (c, q) => {
    let docs = [...col(c).entries()].map(([id, d]) => ({ id, data: () => d, _d: d }));
    if (q.ob) { const [f, dir] = q.ob; docs.sort((a, b) => String(a._d[f] ?? '').localeCompare(String(b._d[f] ?? '')) * (dir === 'desc' ? -1 : 1)); }
    if (q.lim) docs = docs.slice(0, q.lim);
    return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
  };
  const notify = c => { clearTimeout(notify[c]); notify[c] = setTimeout(() => (subs[c] || []).forEach(s => { try { s.cb(snapOf(c, s.q)); } catch (e) { console.error(e); } }), 30); };
  async function loadCol(c, q) {
    if (loaded[c]) return loaded[c];
    return (loaded[c] = (async () => {
      const m = col(c), page = 1000;
      if (q.ob && q.lim) {                         // newest N only (the audit log)
        const { data, error } = await sb.from('records').select('id,data').eq('col', c).order('data->>' + q.ob[0], { ascending: q.ob[1] !== 'desc' }).limit(q.lim);
        if (error) throw error; data.forEach(r => m.set(r.id, r.data)); return;
      }
      for (let from = 0; ; from += page) {
        const { data, error } = await sb.from('records').select('id,data').eq('col', c).order('id').range(from, from + page - 1);
        if (error) throw error; data.forEach(r => m.set(r.id, r.data)); if (data.length < page) break;
      }
    })());
  }
  // one live channel for the whole table; every change goes to its collection
  let live = null;
  const startLive = () => { if (live) return; live = sb.channel('records-live').on('postgres_changes', { event: '*', schema: 'public', table: 'records' }, p => {
    const r = p.eventType === 'DELETE' ? p.old : p.new; if (!r?.col) return;
    if (p.eventType === 'DELETE') col(r.col).delete(r.id); else col(r.col).set(r.id, r.data);
    notify(r.col);
  }).subscribe(); };
  // writes are grouped (up to 400 rows per request) so big imports don't send thousands of requests
  let wq = [], wt = 0;
  const flush = async () => {
    wt = 0; const batch = wq.splice(0, 400); if (!batch.length) return;
    const rows = new Map(); batch.forEach(b => rows.set(b.c + '\u0001' + b.id, { col: b.c, id: b.id, data: b.data }));
    let { error } = await sb.from('records').upsert([...rows.values()], { onConflict: 'col,id' });
    // the sign-in token ran out (laptop asleep, tab left open): renew it once and send again
    if (error && (/jwt|token|expired|PGRST30/i.test((error.message || '') + ' ' + (error.code || '')) || error.status === 401)) {
      try { await sb.auth.refreshSession(); } catch (e) {}
      ({ error } = await sb.from('records').upsert([...rows.values()], { onConflict: 'col,id' }));
    }
    if (error) try { console.warn('[crown] save refused:', error.code || '', error.message || error); } catch (e) {}
    if (error && rows.size > 1) {   // one refused row must not sink the others: retry them one by one
      for (const b of batch) { const { error: e1 } = await sb.from('records').upsert({ col: b.c, id: b.id, data: b.data }, { onConflict: 'col,id' }); e1 ? b.no(Object.assign(new Error(e1.message), { code: /row-level security|backdate|locked|overdraft|overpay/i.test(e1.message) ? 'rls_denied' : (e1.code || 'db') })) : b.ok(); }
    } else batch.forEach(b => error ? b.no(Object.assign(new Error(error.message), { code: /row-level security|backdate|locked|overdraft|overpay/i.test(error.message) ? 'rls_denied' : (error.code || 'db') })) : b.ok());
    if (wq.length) wt = setTimeout(flush, 0);
  };
  const query = (c, q = {}) => ({
    orderBy: (f, dir = 'asc') => query(c, { ...q, ob: [f, dir] }),
    limit: n => query(c, { ...q, lim: n }),
    where: () => query(c, q),
    doc: id => ({
      id,
      async get() { await ready; await loadCol(c, {}); const d = col(c).get(id); return { id, exists: !!d, data: () => d }; },
      async set(data) {
        await ready; const d = JSON.parse(JSON.stringify(data));
        await new Promise((ok, no) => { wq.push({ c, id, data: d, ok, no }); if (!wt) wt = setTimeout(flush, wq.length >= 400 ? 0 : 40); });
        col(c).set(id, d); notify(c);
      },
      async delete() {
        await ready; const { error } = await sb.from('records').delete().match({ col: c, id });
        if (error) throw Object.assign(new Error(error.message), { code: error.code || 'db' });
        col(c).delete(id); notify(c);
      }
    }),
    async get() { await ready; await loadCol(c, q); return snapOf(c, q); },
    onSnapshot(cb, err) {
      const s = { cb, q }; (subs[c] = subs[c] || []).push(s);
      ready.then(() => loadCol(c, q)).then(() => { startLive(); cb(snapOf(c, q)); }).catch(e => err && err({ code: e?.code || 'db', message: String(e?.message || e) }));
      return () => { subs[c] = (subs[c] || []).filter(x => x !== s); };
    }
  });
  const db = { collection: c => query(c) };

  /* ---------- user ---------- */
  const prof = p => p ? { id: p.user_id, name: p.name || p.email, email: p.email } : null;
  const refreshPeople = async () => { const { data } = await sb.from('app_users').select('email,user_id,name,role,active'); if (data) people = data; return people; };
  const user = {
    id: async () => { await ready; return me.id; },
    me: async () => { await ready; return { id: me.id, name: me.name, email: me.email }; },
    isOwner: async () => { await ready; return me.role === 'owner'; },
    canEdit: async () => { await ready; return true; },
    can: async () => { await ready; return true; },
    profiles: async ids => { await ready; return Object.fromEntries((ids || []).map(id => [id, prof(people.find(p => p.user_id === id))]).filter(([, p]) => p)); },
    search: async q => { await ready; await refreshPeople(); q = String(q || '').trim().toLowerCase(); return people.filter(p => p.user_id && p.active && (!q || (p.name || '').toLowerCase().includes(q) || p.email.includes(q))).map(prof); }
  };

  /* ---------- attachments and downloads ---------- */
  const assets = {
    async upload(file) {
      await ready; const ext = (String(file.name || '').match(/\.[A-Za-z0-9]{1,6}$/) || [''])[0].toLowerCase();
      const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}${ext}`;
      const { error } = await sb.storage.from('attachments').upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (error) throw error; return { id: path, contentType: file.type || '' };
    },
    async url(id) { await ready; const { data, error } = await sb.storage.from('attachments').createSignedUrl(id, 3600); return error ? '' : data.signedUrl; }
  };
  const downloads = { async save({ filename, data }) { const b = data instanceof Blob ? data : new Blob([data], { type: /\.json$/i.test(filename) ? 'application/json' : 'application/octet-stream' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); return true; } };

  window.claude = { use: async k => ({ db, user, assets, downloads })[k] || null };

  /* ---------- for the users screen: the list of e-mails allowed in (owner only can change it) ---------- */
  window.DOMAIN_USERS = {
    me: () => ({ ...me }), list: () => people.slice(), refresh: refreshPeople,
    async add(email, name) { email = String(email || '').trim().toLowerCase(); const { error } = await sb.from('app_users').upsert({ email, name: name || '', active: true }, { onConflict: 'email' }); if (error) throw error; return refreshPeople(); },
    async resetMfa(email) { const { data, error } = await sb.rpc('reset_mfa', { e: email }); if (error) throw error; return data; },
    async setActive(email, active) { const { error } = await sb.from('app_users').update({ active }).eq('email', email); if (error) throw error; return refreshPeople(); },
    async setRole(email, role) { const { error } = await sb.from('app_users').update({ role }).eq('email', email); if (error) throw error; return refreshPeople(); }
  };
})();
