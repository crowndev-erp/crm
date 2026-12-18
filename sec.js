'use strict';
/* ================= companies · per-project access · security log · notifications · internal chat ================= */
/* ---------- more companies (besides partner projects and Crown) ---------- */
const CO_BASE = new Set(Object.keys(COMPANIES));
function coLoad() { for (const k of Object.keys(COMPANIES)) if (!CO_BASE.has(k)) delete COMPANIES[k]; (S.settings?.companies?.list || []).forEach(x => { if (x.k && !CO_BASE.has(x.k)) COMPANIES[x.k] = [x.ar, x.en || x.ar]; }); }
ACT.coAdd = el => {
  if (!((ACCESS.base || CAN).owner)) return toast(L('إضافة شركة للمالك بس', 'Owner only'));
  const cur = (S.settings?.companies?.list || []).find(x => x.k === el.dataset.k) || {};
  modal(cur.k ? L('تعديل شركة', 'Edit company') : L('شركة جديدة', 'New company'), `<div class="fg">${fld('ar', L('اسم الشركة', 'Company name'), cur.ar || '', 'text', 'req')}${fld('en', L('الاسم بالإنجليزي', 'English name'), cur.en || '')}${fld('pre', L('حرف قبل أرقام السندات (مثلاً ن)', 'Voucher number prefix'), cur.pre || '')}</div>
    <p class="note">${L('بعد الإضافة: اختار الشركة دي في كل خزينة / بنك وفي كل مشروع تابع لها، وحدد في كل مستخدم الشركات اللي يدخل عليها.', 'Then set it on its cash boxes, banks and projects, and on each user.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.ar) return toast(L('اكتب اسم الشركة', 'Enter the name'));
      const ls = [...(S.settings?.companies?.list || [])], k = cur.k || 'co' + (ls.length + 1) + Math.random().toString(36).slice(2, 4), it = { k, ar: o.ar.trim(), en: (o.en || '').trim(), pre: (o.pre || '').trim().slice(0, 2) };
      const i = ls.findIndex(x => x.k === k); i >= 0 ? ls[i] = it : ls.push(it);
      if (await save('settings', 'companies', { list: ls }, 'company-add')) { coLoad(); dlg().close(); toast(L('اتحفظت ✓', 'Saved ✓')); render(); }
    });
};
function coCard() {
  if (!((ACCESS.base || CAN).owner)) return '';
  return `<div class="card"><h2>${L('الشركات', 'Companies')}</h2>${table([{ h: L('الشركة', 'Company') }, { h: L('مشروعات', 'Projects'), n: 1 }, { h: L('خزائن وبنوك', 'Cash & banks'), n: 1 }, { h: L('موظفين', 'Staff'), n: 1 }, { h: '' }],
    Object.entries(COMPANIES).map(([k, v]) => { const off = coLocked().includes(k); return `<tr class="${off ? 'bad' : ''}">${td(`<b>${esc(L(...v))}</b>${off ? ` <span class="pill bad">🔒 ${L('مقفولة', 'Closed')}</span>` : ''}${k === hrCoDef() ? ` <span class="pill mut">${L('الموظفين الافتراضي', 'Default HR')}</span>` : ''}`)}${td(N(Object.values(S.projects || {}).filter(p => coOf(p) === k).length), 1)}${td(N(Object.values(S.accounts || {}).filter(a => accCo(a) === k).length), 1)}${td(N(Object.values(S.employees || {}).filter(e => e.active !== false && empCo(e) === k).length), 1)}${td(`<button class="btn sm ${off ? 'pri' : ''}" data-act="coLock" data-k="${esc(k)}">${off ? L('🔓 افتح الشركة', '🔓 Open') : L('🔒 اقفل الشركة', '🔒 Close')}</button>${CO_BASE.has(k) ? '' : ` <button class="btn sm ghost" data-act="coAdd" data-k="${esc(k)}">${L('تعديل', 'Edit')}</button>`}`)}</tr>`; }), '', 'stack')}
    <p class="note">${L('«اقفل الشركة» بيقفلها عن كل المستخدمين مرة واحدة (ما عداك): مش هيشوفوا أي بيانات منها ولا يسجلوا فيها، واللي شغال عليها بس بيظهرله «النظام غير متاح». صلاحياتهم بتفضل زي ما هي، ولما تفتحها كله يرجع.', 'Closing a company hides it from every user except you, at once.')}</p>
    <div class="bar"><label class="f" style="max-width:300px">${L('الموظفين اللي مش متحدد شركتهم تبع', 'Employees with no company belong to')}<select data-chg="hrCoSet">${opt(Object.keys(COMPANIES).map(k => [k, L(...COMPANIES[k])]), hrCoDef())}</select></label><span class="grow"></span><button class="btn" data-act="coAdd">${L('+ شركة جديدة', '+ New company')}</button></div></div>${coIcoCard()}`;
}
ACT.coLock = async el => {
  if (!((ACCESS.base || CAN).owner)) return toast(L('للمالك بس', 'Owner only'));
  const k = el.dataset.k, ls = coLocked(), off = ls.includes(k), nm = L(...COMPANIES[k]);
  if (!(await askYesNo(off ? L(`فتح «${nm}» لكل المستخدمين؟ كل واحد هيرجع يشتغل بصلاحياته.`, `Open ${nm}?`) : L(`<b>قفل «${nm}» عن كل المستخدمين؟</b><br>محدش غيرك هيشوف أي بيانات منها أو يسجل فيها لحد ما تفتحها. ده بيتطبق على السيرفر كمان.`, `Close ${nm} for everyone?`)))) return;
  const list_ = off ? ls.filter(x => x !== k) : [...ls, k];
  if (await save('settings', 'colock', { list: list_, at: new Date().toISOString(), by: ME.id || '' }, off ? 'company-open' : 'company-close')) { toast(off ? L('اتفتحت ✓', 'Opened ✓') : L('اتقفلت ✓', 'Closed ✓')); render(); }
};
ACT.hrCoSet = async el => { if (!((ACCESS.base || CAN).owner)) return; if (await save('settings', 'hrco', { def: el.value }, 'hr-company')) { toast(L('اتحفظ ✓', 'Saved ✓')); render(); } };
// what each company owes the other: money one company's box received / paid for another company's project, minus clearing transfers
function coIcoCard() {
  const pr = {}, add = (a, b, v) => { if (a === b || !v) return; const [x, y] = [a, b].sort(), k = x + '|' + y; pr[k] = (pr[k] || 0) + (a === x ? v : -v); };   // + = x owes y
  Object.entries(S.txns || {}).map(([id, d]) => ({ id, ...d })).filter(t => posted(t)).forEach(t => {
    const v = egp(t);
    if (t.cat === 'ico') { if (t.dir !== 'out') return; const p = S.txns?.[t.pair]; const A = accCo(S.accounts?.[t.acc]), B = p ? accCo(S.accounts?.[p.acc]) : null; if (B) add(B, A, v); return; }   // A sent to B: B owes A
    const ic = typeof icoOf === 'function' ? icoOf(t) : null; if (!ic) return;
    if (t.dir === 'in') add(ic.ac, ic.pc, v); else add(ic.pc, ic.ac, v);
  });
  const rows = Object.entries(pr).filter(([, v]) => Math.abs(v) > 0.5);
  return `<div class="card"><h2>${L('الجاري بين الشركات', 'Inter-company balances')}</h2><p class="sub">${L('أي تحصيل لمشروع شركة دخل خزينة شركة تانية، أو مصروف لمشروعها اتدفع من خزينة شركة تانية، بيتسجل على «جاري» الشركة التانية بقيد منفصل في الشركتين — ومش بيبان إيراد أو مصروف في الشركة اللي استلمت أو دفعت. التسويات بين الشركتين بتقفل الرصيد ده.', 'Money one company handled for another is booked to the current account between them.')}</p>
    ${rows.length ? table([{ h: L('الشركة', 'Company') }, { h: L('مستحق عليها لـ', 'Owes') }, { h: L('المبلغ', 'Amount'), n: 1 }], rows.map(([k, v]) => { const [x, y] = k.split('|'), [a, b] = v > 0 ? [x, y] : [y, x]; return `<tr>${td(`<b>${esc(L(...(COMPANIES[a] || [a, a])))}</b>`)}${td(esc(L(...(COMPANIES[b] || [b, b]))))}${td(M(Math.abs(v)), 1)}</tr>`; }), '', 'stack') : `<p class="note">${L('مفيش أرصدة بين الشركات ✓', 'No balances ✓')}</p>`}
    <div class="bar"><span class="grow"></span><button class="btn sm" data-act="icoTx">${L('تسوية بين شركتين', 'Inter-company clearing')}</button></div></div>`;
}
{ const base = VIEWS.users.render; VIEWS.users.render = function () { return base.apply(this, arguments) + coCard() + secCard(); }; }
/* ---------- per-project access: a user limited to some projects sees only their records ---------- */
const myPids = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner || !window.ACCESS || !ACCESS.on()) return null; const m = ACCESS.me(); return m && Array.isArray(m.pids) && m.pids.length ? new Set(m.pids) : null; };
const PJ_COLS = new Set(['projects', 'txns', 'units', 'contracts', 'certs', 'boq', 'phases', 'cheques', 'stock', 'leases', 'budgets', 'liabs', 'vpay', 'customers', 'invoices', 'cam', 'deals', 'tickets', 'purch', 'acts']);
{ const inner = window.ACLF; window.ACLF = (c, a) => {
  const b = inner ? inner(c, a) : a, P = myPids(); if (!P || !PJ_COLS.has(c)) return b;
  if (c === 'projects') return b.filter(x => P.has(x.id));
  if (c === 'customers') { const ok = new Set(Object.values(S.contracts || {}).filter(k => P.has(k.pid)).map(k => k.cust)); return b.filter(x => ok.has(x.id) || (x.pid && P.has(x.pid)) || (!x.pid && x.owner === ME.id)); }
  if (c === 'invoices') return b.filter(x => P.has(S.leases?.[x.lease]?.pid || x.pid));
  if (c === 'stock') return b.filter(x => P.has(x.pid) || P.has(x.to));
  return b.filter(x => x.pid && P.has(x.pid));
}; }
/* ---------- security log: screens opened without permission, unknown accounts ---------- */
const SEC = { seen: new Set() };
async function secLog(type, info) {
  const k = type + '|' + (info.h || ''); if (SEC.seen.has(k) || !db) return; SEC.seen.add(k);
  try { await db.collection('seclog').doc(uid('sl')).set({ type, uid: ME.id || '', name: ME.name || '', ...info, at: new Date().toISOString() }); } catch (e) { }
}
function secCard() {
  if (!((ACCESS.base || CAN).owner)) return '';
  const L0 = list('seclog').sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 60);
  const T = { denied: L('فتح شاشة مش من صلاحيته', 'Opened a screen without permission'), unknown: L('حساب مش متضاف حاول يدخل', 'Unknown account tried to enter'), suspended: L('مستخدم موقوف حاول يدخل', 'Suspended user tried to enter'), newuser: L('مستخدم جديد فعّل حسابه — حدد صلاحياته من «+ مستخدم»', 'New user activated — set his access'), locked: L('دخول والنظام مقفول', 'Entry while locked'), mfareset: L('اتصفّر التحقق بخطوتين للمستخدم ده', '2-step verification reset'), newdevice: L('دخول من جهاز / متصفح جديد', 'Sign-in from a new device'), mfaenroll: L('موبايل جديد اتربط بالتحقق بخطوتين', '2-step device enrolled'), test: L('رسالة تجربة لتنبيهات الإيميل', 'E-mail alert test') };
  return `<div class="card"><h2>${L('سجل الأمان', 'Security log')} ${L0.filter(x => !x.seen).length ? `<span class="pill bad">${N(L0.filter(x => !x.seen).length)} ${L('جديد', 'new')}</span>` : ''}</h2>
    ${L0.length ? table([{ h: L('الوقت', 'Time') }, { h: L('المستخدم', 'User') }, { h: L('الحدث', 'Event') }, { h: L('الشاشة', 'Screen') }], L0.map(x => `<tr>${td(`<span class="num">${esc(String(x.at).replace('T', ' ').slice(0, 16))}</span>`)}${td(esc(x.name || uname(x.uid) || x.uid || '—'))}${td(`<span class="pill ${x.type === 'denied' || x.type === 'newuser' || x.type === 'newdevice' || x.type === 'test' ? 'warn' : 'bad'}">${T[x.type] || esc(x.type)}</span>`)}${td(esc(x.h || ''))}</tr>`), '', 'stack') + `<div class="bar"><span class="grow"></span><button class="btn sm" data-act="secSeen">${L('تم الاطلاع', 'Mark as seen')}</button></div>` : empty(L('مفيش محاولات دخول مرفوضة ✓', 'No denied attempts ✓'))}
    <p class="note">${L('بيتسجل هنا: أي حد يفتح لينك شاشة مش من صلاحيته، أو حساب مش متضاف في المستخدمين يحاول يدخل، أو مستخدم موقوف. وبيظهرلك تنبيه في الجرس فوق.', 'Denied screens, unknown or suspended accounts are logged here and shown on the bell.')}</p></div>`;
}
ACT.secSeen = async () => { S.__bulk = 1; try { for (const x of list('seclog').filter(x => !x.seen)) { const { id, by: _b, at: _a, ...d } = x; await save0('seclog', id, { ...d, at: x.at, seen: 1 }, 'sec-seen'); } } finally { delete S.__bulk; } render(); };
{ const base = window.render; window.render = function () {
  try { coLoad(); } catch (e) { }
  const r = base.apply(this, arguments);
  try {
    if (window.ACCESS && ACCESS.on?.() && LOADED.has('members')) {
      const m = ACCESS.me(), h = (location.hash || '#dash').split('?')[0];
      if (!m && ME.id && !(ACCESS.base || CAN).owner && window.DOMAIN) { if (!Object.values(S.seclog || {}).some(x => x.type === 'newuser' && x.uid === ME.id)) secLog('newuser', { h: '#admin/users' }); }
      else if (!m && ME.id && !(ACCESS.base || CAN).owner) { secLog('unknown', { h }); document.body.classList.add('locked'); document.title = 'ERP'; const v = document.getElementById('view'); if (v) v.innerHTML = `<div class="card" style="text-align:center;padding:48px 20px;max-width:520px;margin:60px auto"><h2>${L('لا يمكن الدخول بهذا الحساب', 'This account cannot sign in')}</h2><p class="sub">${L('برجاء التأكد من الحساب أو التواصل مع الدعم', 'Please check the account or contact support')}</p>${LOCK().phone ? `<p class="num" style="font-size:22px;font-weight:700">${esc(LOCK().phone)}</p>` : ''}</div>`; }
      else if (m && m.active === false) { secLog('suspended', { h }); document.body.classList.add('locked'); document.title = 'ERP'; }
      else if (document.querySelector('#view h2')?.innerText?.includes('مفيش صلاحية') || document.querySelector('#view h2')?.innerText?.includes('No access')) secLog('denied', { h });
      else if (typeof isLocked === 'function' && isLocked()) { secLog('locked', { h }); document.title = 'ERP'; }
    }
    notifPaint(); chatPaint();
  } catch (e) { console.error(e); }
  return r;
}; }
/* ---------- notifications bell (computed from the data: nothing extra to keep in sync) ---------- */
function notifs() {
  const out = [], me = ME.id, b = (window.ACCESS && ACCESS.base) || CAN, m = window.ACCESS?.me?.(), emp = m?.emp;
  const fin = typeof canFin === 'function' ? canFin() : b.approve, pm = typeof canPm === 'function' && canPm();
  if (fin) { const n = list('txns').filter(t => t.st === 'draft' && !t.imp).length; if (n) out.push(['💰', L(`${N(n)} سند مستني اعتماد المدير المالي`, `${n} vouchers awaiting finance`), '#finance/appr']); }
  if (pm) { const n = list('txns').filter(t => t.st === 'pending_pm').length; if (n) out.push(['🏗', L(`${N(n)} سند مستني اعتماد مدير المشروع`, `${n} vouchers awaiting PM`), '#finance/appr']); const s = list('stock').filter(x => x.st === 'pending_pm').length; if (s) out.push(['📦', L(`${N(s)} حركة مخازن مستنية اعتمادك`, `${s} store moves awaiting you`), '#projects/stock']); }
  if (typeof isHR === 'function' && isHR()) { const n = list('leaves').filter(l => l.st === 'pending').length; if (n) out.push(['🗓', L(`${N(n)} طلب إجازة / مأمورية عند شؤون العاملين`, `${n} leave requests for HR`), '#hr/main']); }
  if (emp) { const n = list('leaves').filter(l => l.st === 'mgr' && S.employees?.[l.emp]?.mgr === emp).length; if (n) out.push(['🗓', L(`${N(n)} طلب من فريقك مستني موافقتك`, `${n} team requests awaiting you`), '#me/main']); }
  if (b.owner) { const n = list('seclog').filter(x => !x.seen).length; if (n) out.push(['🛡', L(`${N(n)} تنبيه أمان`, `${n} security alerts`), '#admin/users']); }
  if (typeof crmDue === 'function') { const n = crmDue(); if (n) out.push(['📞', L(`${N(n)} متابعة عملاء النهارده`, `${n} follow-ups today`), '#sales/crm']); }
  if (typeof purchNotifs === 'function') out.push(...purchNotifs());
  const un = chatUnread(); if (un) out.push(['💬', L(`${N(un)} رسالة جديدة`, `${un} new messages`), 'chat']);
  return out;
}
let NOTIF_N = -1;
function notifPaint() {
  const host = document.getElementById('who'); if (!host || !db || OFFLINE) return;
  const ns = notifs(), n = ns.length;
  let bell = document.getElementById('bellBtn');
  if (!bell) { host.insertAdjacentHTML('afterbegin', `<button class="btn sm ghost" id="chatBtn" title="${L('الدردشة', 'Chat')}" style="position:relative">💬<span class="nb" id="chatN"></span></button><button class="btn sm ghost" id="bellBtn" title="${L('الإشعارات', 'Notifications')}" style="position:relative">🔔<span class="nb" id="bellN"></span></button>`); bell = document.getElementById('bellBtn'); bell.onclick = notifOpen; document.getElementById('chatBtn').onclick = () => chatOpen(); }
  const bn = document.getElementById('bellN'); bn.textContent = n ? n : ''; bn.style.display = n ? '' : 'none';
  if (NOTIF_N >= 0 && n > NOTIF_N) toast('🔔 ' + ns[0][1]);
  NOTIF_N = n;
}
function notifOpen() {
  const ns = notifs();
  modal(L('الإشعارات', 'Notifications'), ns.length ? `<div style="display:grid;gap:8px">${ns.map(([i, t, h]) => `<button class="btn ghost" style="justify-content:flex-start;text-align:start" data-go="${esc(h)}">${i} ${esc(t)}</button>`).join('')}</div>` : empty(L('مفيش إشعارات ✓', 'Nothing new ✓')), '', f => f.querySelectorAll('[data-go]').forEach(x => x.onclick = () => { dlg().close(); if (x.dataset.go === 'chat') chatOpen(); else location.hash = x.dataset.go; }));
}
/* ---------- internal chat (everyone with an account; messages to a person or to all) ---------- */
const CHAT = { with: 'all', open: false };
const chatSeen = () => { try { return JSON.parse(localStorage.getItem('crown-chat-seen') || '{}'); } catch (e) { return {}; } };
const chatMine = () => list('msgs').filter(x => x.to === 'all' || x.to === ME.id || x.from === ME.id);
function chatUnread() { const s = chatSeen(); return chatMine().filter(x => x.from !== ME.id && String(x.at) > String(s[x.to === 'all' ? 'all' : x.from] || '')).length; }
function chatPaint() {
  const n = chatUnread(), el = document.getElementById('chatN'); if (el) { el.textContent = n || ''; el.style.display = n ? '' : 'none'; }
  if (CHAT.open) chatBody();
}
function chatPeople() { return Object.keys(S.members || {}).filter(k => k !== ME.id && S.members[k].active !== false).map(k => [k, uname(k) || k]); }
function chatOpen(w) {
  CHAT.with = w || CHAT.with; CHAT.open = true;
  let p = document.getElementById('chatPane');
  if (!p) { p = document.createElement('div'); p.id = 'chatPane'; p.style.cssText = 'position:fixed;bottom:12px;inset-inline-start:12px;width:min(420px,94vw);height:min(560px,80vh);background:var(--card,#fff);border:1px solid var(--line,#E6D9DE);border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.18);z-index:9000;display:flex;flex-direction:column;overflow:hidden'; document.body.appendChild(p); }
  p.innerHTML = `<div style="display:flex;gap:8px;align-items:center;padding:10px;border-bottom:1px solid var(--line,#E6D9DE)"><b>💬 ${L('الدردشة الداخلية', 'Team chat')}</b><span class="grow" style="flex:1"></span><button class="btn sm ghost" id="chX">✕</button></div>
    <div style="display:flex;flex:1;min-height:0"><div id="chPeople" style="width:130px;border-inline-end:1px solid var(--line,#E6D9DE);overflow:auto"></div><div style="flex:1;display:flex;flex-direction:column;min-width:0"><div id="chMsgs" style="flex:1;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:6px"></div>
    <form id="chF" style="display:flex;gap:6px;padding:8px;border-top:1px solid var(--line,#E6D9DE)"><input name="t" autocomplete="off" placeholder="${L('اكتب رسالة…', 'Type a message…')}" style="flex:1"><button class="btn pri sm">${L('إرسال', 'Send')}</button></form></div></div>`;
  p.querySelector('#chX').onclick = () => { CHAT.open = false; p.remove(); };
  p.querySelector('#chF').onsubmit = async e => { e.preventDefault(); const i = e.target.t, t = i.value.trim(); if (!t) return; i.value = ''; try { await db.collection('msgs').doc(uid('m')).set({ from: ME.id || '', to: CHAT.with, t: t.slice(0, 2000), at: new Date().toISOString() }); } catch (x) { toast(L('الرسالة ما اتبعتتش', 'Not sent')); } };
  chatBody(); setTimeout(() => p.querySelector('[name=t]')?.focus(), 50);
}
function chatBody() {
  const p = document.getElementById('chatPane'); if (!p) return;
  const s = chatSeen(), all = chatMine(), unr = k => all.filter(x => x.from !== ME.id && (k === 'all' ? x.to === 'all' : x.from === k && x.to === ME.id) && String(x.at) > String(s[k] || '')).length;
  p.querySelector('#chPeople').innerHTML = [['all', L('الكل', 'Everyone')], ...chatPeople()].map(([k, n]) => `<button class="btn sm ${CHAT.with === k ? 'pri' : 'ghost'}" data-w="${esc(k)}" style="width:100%;justify-content:flex-start;margin:2px 0;border-radius:8px">${esc(n)}${unr(k) ? ` <span class="pill bad">${unr(k)}</span>` : ''}</button>`).join('');
  p.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { CHAT.with = b.dataset.w; chatBody(); });
  const ms = all.filter(x => CHAT.with === 'all' ? x.to === 'all' : (x.from === CHAT.with && x.to === ME.id) || (x.from === ME.id && x.to === CHAT.with)).sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-200);
  const box = p.querySelector('#chMsgs'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.innerHTML = ms.length ? ms.map(x => `<div style="align-self:${x.from === ME.id ? 'flex-start' : 'flex-end'};max-width:85%;background:${x.from === ME.id ? '#F8F1F3' : 'var(--bg,#f4f4f4)'};border-radius:12px;padding:6px 10px"><div class="note">${esc(x.from === ME.id ? L('أنا', 'Me') : uname(x.from) || '')} · ${esc(String(x.at).slice(11, 16))}</div><div style="white-space:pre-wrap">${esc(x.t)}</div></div>`).join('') : `<p class="note">${L('مفيش رسايل لسه', 'No messages yet')}</p>`;
  if (atEnd || !box.dataset.init) { box.scrollTop = box.scrollHeight; box.dataset.init = 1; }
  const last = ms.filter(x => x.from !== ME.id).pop(); if (last) { s[CHAT.with] = last.at; try { localStorage.setItem('crown-chat-seen', JSON.stringify(s)); } catch (e) { } const el = document.getElementById('chatN'), n = chatUnread(); if (el) { el.textContent = n || ''; el.style.display = n ? '' : 'none'; } }
}
document.head.insertAdjacentHTML('beforeend', `<style>.nb{position:absolute;top:-4px;inset-inline-end:-4px;background:#B42318;color:#fff;border-radius:10px;font-size:10px;min-width:16px;height:16px;line-height:16px;padding:0 3px;display:none}body.locked aside.spine,body.locked .top,body.locked #status{display:none!important}body.locked main,body.locked .main{margin:0!important;max-width:none!important}</style>`);
