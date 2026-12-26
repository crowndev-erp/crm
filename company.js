'use strict';
/* ================= Two companies in one system + system lock =================
   p = partner projects & clients, c = Crown internal (official / tax) accounts.
   Every cash box and every project belongs to one company; vouchers follow their cash box. */
const CO_KEY = 'crown-co';
// companies this user may open: owner / finance manager both; others as set on their user
function myCos() {
  const b = (window.ACCESS && ACCESS.base) || CAN;
  const ALL = Object.keys(COMPANIES), off = new Set(coLocked());
  if (b.owner || !window.ACCESS || !ACCESS.on()) return b.owner ? ALL : ALL.filter(x => !off.has(x));
  const m = ACCESS.me(); if (!m) return ALL.filter(x => !off.has(x));
  const cs = Array.isArray(m.cos) && m.cos.length ? m.cos : ALL;
  return cs.filter(x => COMPANIES[x] && !off.has(x));
}
// the company shown now: 'p', 'c' or 'all' (both, only for users who may open both)
function curCo() {
  const mine = myCos(); let v = ''; try { v = localStorage.getItem(CO_KEY) || ''; } catch (e) {}
  if (v === 'all' && mine.length > 1) return 'all';
  if (mine.includes(v)) return v;
  return mine.length > 1 ? 'all' : mine[0] || 'p';
}
const accCo = a => (a?.co && COMPANIES[a.co] ? a.co : 'p');
// companies closed by the owner for everybody (settings.colock.list) — the owner still sees them
const coLocked = () => (S?.settings?.colock?.list || []).filter(k => COMPANIES[k]);
// HR: every employee belongs to one company (default = settings.hrco.def, else Crown internal)
const hrCoDef = () => (S?.settings?.hrco?.def && COMPANIES[S.settings.hrco.def] ? S.settings.hrco.def : 'c');
const empCo = e => (e?.co && COMPANIES[e.co] ? e.co : hrCoDef());
// which company a record belongs to (null = shared, e.g. customers and vendors)
// customers and leads follow their project; a customer with a contract follows the contract's project; tenants follow their lease
let CUSTCO = { k: '', m: null };
function custCo(x) {
  const key = Object.keys(S.contracts || {}).length + '|' + Object.keys(S.leases || {}).length + '|' + Object.keys(S.projects || {}).length;
  if (CUSTCO.k !== key) {
    const m = {};
    Object.values(S.contracts || {}).forEach(k => { const p = S.projects?.[k.pid]; if (k.cust && p) (m[k.cust] = m[k.cust] || new Set()).add(coOf(p)); });
    Object.values(S.leases || {}).forEach(l => { const t = l.cust || l.tenant; if (t) (m[t] = m[t] || new Set()).add(l.pid && S.projects?.[l.pid] ? coOf(S.projects[l.pid]) : 'c'); });
    CUSTCO = { k: key, m };
  }
  if (x.pid && S.projects?.[x.pid]) return coOf(S.projects[x.pid]);
  const s = CUSTCO.m[x.id]; if (!s) return null;
  return s.size === 1 ? [...s][0] : null; // a customer of both companies shows in both
}
function recCo(c, x) {
  if (!x) return null;
  if (c === 'employees') return empCo(x);
  if (['attm', 'leaves', 'hrx', 'slips'].includes(c)) { const e = S.employees?.[x.emp]; return e ? empCo(e) : null; }
  if (c === 'payruns') return x.co && COMPANIES[x.co] ? x.co : hrCoDef();
  if (c === 'cashcount') { const a = x.acc && S.accounts?.[x.acc]; return a ? accCo(a) : null; }
  if (c === 'partners') { const ks = new Set(Object.values(S.projects || {}).filter(p => (p.shares || []).some(s => s.partner === x.id)).map(coOf)); if (!ks.size) return null; const k = curCo(); return k === 'all' ? null : ks.has(k) ? k : [...ks][0]; }   // a partner shows in every company he has a share in
  if (c === 'customers') return custCo(x);
  if (c === 'projects') return coOf(x);
  if (c === 'accounts') return accCo(x);
  if (c === 'txns' || c === 'cheques') { const a = x.acc && S.accounts?.[x.acc]; if (a) return accCo(a); const p = x.pid && S.projects?.[x.pid]; return p ? coOf(p) : 'p'; }
  if (x.pid) { const p = S.projects?.[x.pid]; return p ? coOf(p) : null; }
  return null;
}
// a voucher shows under the company of the box it was paid from AND under the company that owns its project
// (e.g. an Abu Dhabi project of «ريد كراون» paid from a Crown bank → its cost shows in both; the gap is «الجاري بين الشركات»)
const coOK0 = (c, x) => { const k = curCo(); if (k === 'all') return true; const r = recCo(c, x); if (r == null || r === k) return true;
  if ((c === 'txns' || c === 'cheques') && x?.pid) { const p = S.projects?.[x.pid]; return !!p && coOf(p) === k; } return false; };
// a cash box assigned to the user by name stays visible (with its vouchers and balance) whatever company is open
const coOK = (c, x) => { if (coOK0(c, x)) return true; if (!['accounts', 'txns', 'cheques'].includes(c) || !window.ACCESS || !ACCESS.on()) return false; const s = ACCESS.myAccs(); return !!s && s.has(c === 'accounts' ? x.id : x.acc); };
const CO_COLS = new Set(['customers', 'projects', 'accounts', 'txns', 'cheques', 'units', 'contracts', 'certs', 'boq', 'phases', 'leases', 'invoices', 'liabs', 'vpay', 'budgets',
  'employees', 'attm', 'leaves', 'hrx', 'slips', 'payruns', 'partners', 'cashcount', 'deals', 'tickets', 'purch', 'acts', 'cam', 'stock']);
// chain the company filter in front of the per-user treasury filter
(function () {
  const inner = window.ACLF;
  window.ACLF = (c, a) => { const b = CO_COLS.has(c) ? a.filter(x => coOK(c, x)) : a; return inner ? inner(c, b) : b; };
})();
ACT.setCo = el => { try { localStorage.setItem(CO_KEY, el.value); } catch (e) {} render(); };
function coSwitch() {
  const mine = myCos(), k = curCo();
  if (mine.length < 2) return `<span class="cochip">${L(...COMPANIES[mine[0] || 'p'])}</span>`;
  return `<label class="cosel" title="${L('الشركة المعروضة', 'Company shown')}"><select data-chg="setCo">${opt([['all', Object.keys(COMPANIES).length > 2 ? L('كل الشركات', 'All companies') : L('الشركتين معاً', 'Both companies')], ...mine.map(x => [x, L(...COMPANIES[x])])], k)}</select></label>`;
}

/* ---------- voucher numbers: each company has its own unbroken sequence ---------- */
// partner company keeps ق- / ص- ; Crown internal uses كق- / كص-
const snPrefix = (dir, co) => (co === 'c' ? 'ك' : co && co !== 'p' ? (S.settings?.companies?.list || []).find(x => x.k === co)?.pre || co.toUpperCase() : '') + (dir === 'in' ? 'ق' : 'ص');

/* ---------- inter-company clearing: money that moves between the two companies ---------- */
ACT.icoTx = () => {
  if (window.ACCESS && !ACCESS.fullFin()) return toast(L('التسويات بين الشركتين للمدير المالي', 'Finance manager only'));
  const all = Object.entries(S.accounts || {}).map(([id, a]) => ({ id, ...a }));
  const lab = a => `${a.name} — ${L(...COMPANIES[accCo(a)])} — ${N(accBal(a))} ${a.cur || 'EGP'}`;
  modal(L('تسوية بين الشركتين', 'Inter-company clearing'), `<p class="sub">${L('لما خزينة شركة تدفع أو تستلم فلوس تخص الشركة التانية. بتتسجل على حساب «جاري تسويات بين الشركتين» ومش بتظهر إيراد أو مصروف في أي شركة. بتروح للاعتماد الأول.', 'When one company’s box pays or receives money that belongs to the other. Booked to the inter-company clearing account, never as income or expense. Goes for approval first.')}</p><div class="fg">
    ${fld('from', L('من خزينة', 'From'), opt(all.map(a => [a.id, lab(a)])), 'select', 'wide')}${fld('to', L('إلى خزينة (في الشركة التانية)', 'To (other company)'), opt([['', L('— اختر —', '— choose —')], ...all.map(a => [a.id, lab(a)])]), 'select', 'wide')}
    ${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('pid', L('المشروع اللي تخصه (اختياري)', 'Related project (optional)'), opt([['', '—'], ...Object.keys(S.projects || {}).map(p => [p, p])]), 'select')}
    ${fld('note', L('السبب / البيان', 'Reason'), '', 'textarea')}</div>`,
    `<button class="btn pri" data-ok>${L('إرسال للاعتماد', 'Send for approval')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), A = S.accounts?.[o.from], B = S.accounts?.[o.to];
      if (!A || !B) return toast(L('اختار الخزينتين', 'Choose both boxes'));
      if (accCo(A) === accCo(B)) return toast(L('الخزينتين في نفس الشركة — استخدم «تحويل بين الخزائن»', 'Same company — use a treasury transfer'));
      if (!(o.amount > 0)) return toast(L('المبلغ مطلوب', 'Amount required'));
      if ((A.cur || 'EGP') !== (B.cur || 'EGP')) return toast(L('الخزينتين بعملتين مختلفتين', 'Different currencies'));
      const a = uid('t'), b = uid('t'), base = { date: o.date, cat: 'ico', amount: o.amount, method: 'transfer', st: 'draft', note: o.note || '', ref: o.pid || '' };
      if (await save('txns', a, { ...base, dir: 'out', acc: o.from, party: L(...COMPANIES[accCo(B)]) + ' · ' + B.name, sub: L('تسوية إلى ', 'Clearing to ') + L(...COMPANIES[accCo(B)]), pair: b }) &&
          await save('txns', b, { ...base, dir: 'in', acc: o.to, party: L(...COMPANIES[accCo(A)]) + ' · ' + A.name, sub: L('تسوية من ', 'Clearing from ') + L(...COMPANIES[accCo(A)]), pair: a })) { dlg().close(); toast(L('التسوية اتبعتت للاعتماد', 'Sent for approval')); }
    });
};
// what each company owes the other through the clearing account (approved only)
function icoBalance() {
  const out = { p: 0, c: 0 };
  Object.values(S.txns || {}).filter(t => t.cat === 'ico' && posted(t)).forEach(t => { const k = accCo(S.accounts?.[t.acc]); out[k] += t.dir === 'in' ? +t.amount : -t.amount; });
  return out; // positive = this company received more than it paid = it owes the other company
}

/* ---------- system lock / maintenance mode ---------- */
const LOCK = () => get('settings', 'lock') || {};
// the whole system, or every company this user works on, closed by the owner
const isLocked = () => { const own = !!((window.ACCESS && ACCESS.base) || CAN).owner; if (own) return false; if (LOCK().on) return true;
  if (!coLocked().length || !window.ACCESS || !ACCESS.on()) return false; const m = ACCESS.me(); if (!m) return false;
  const cs = Array.isArray(m.cos) && m.cos.length ? m.cos : Object.keys(COMPANIES); return cs.filter(k => COMPANIES[k]).every(k => coLocked().includes(k)); };
ACT.sysLock = () => {
  const l = LOCK();
  if (!((window.ACCESS && ACCESS.base) || CAN).owner) return toast(L('قفل النظام للمدير العام بس', 'Only the general manager can lock the system'));
  modal(l.on ? L('فتح النظام', 'Unlock the system') : L('قفل النظام / وضع الصيانة', 'Lock the system'), l.on
    ? `<p>${L('النظام مقفول من', 'Locked since')} ${D((l.at || '').slice(0, 10))} — ${esc(l.msg || '')}</p><p class="sub">${L('لما تفتحه كل المستخدمين يرجعوا يشتغلوا بصلاحياتهم.', 'Everyone gets their permissions back.')}</p>`
    : `<p class="sub">${L('كل المستخدمين ما عدا المدير العام هيشوفوا رسالة الصيانة ومش هيقدروا يشوفوا أو يسجلوا أي حاجة لحد ما تفتحه. صلاحياتهم محفوظة زي ما هي.', 'Everyone except the general manager sees the maintenance message and cannot view or record anything until you unlock. Their permissions are kept.')}</p>${fld('msg', L('الرسالة اللي هتظهر لهم', 'Message shown to them'), L('النظام مقفول مؤقتاً للمراجعة والصيانة.', 'The system is temporarily locked for review.'), 'text', 'wide')}${fld('phone', L('رقم الدعم اللي يظهر للمستخدمين (اختياري)', 'Support number shown to users (optional)'), LOCK().phone || '16926')}`,
    `<button class="btn pri" data-ok>${l.on ? L('افتح النظام', 'Unlock') : L('اقفل النظام', 'Lock')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      if (await save('settings', 'lock', l.on ? { on: false, at: new Date().toISOString(), by: ME.id || '' } : { on: true, msg: o.msg || '', phone: o.phone || '', at: new Date().toISOString(), by: ME.id || '' }, l.on ? 'unlock' : 'lock')) { dlg().close(); toast(l.on ? L('اتفتح النظام ✓', 'Unlocked ✓') : L('اتقفل النظام ✓', 'Locked ✓')); }
    });
};
