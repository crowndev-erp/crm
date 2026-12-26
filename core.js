'use strict';
/* ---------- language & formatting ---------- */
let LANG = 'ar';
try { LANG = localStorage.getItem('crown-lang') || 'ar'; } catch (e) {}
const L = (ar, en) => (LANG === 'en' ? en : ar);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const N = v => nf.format(Math.round(+v || 0));
const M = v => `<span class="num">${N(v)}</span>`;
const Mm = v => (Math.abs(v) >= 1e6 ? nf2.format(v / 1e6) + L(' م', 'M') : N(v));
const P = v => nf2.format(+v || 0) + '%';
const cur = () => L('ج.م', 'EGP');
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = iso(new Date());
const parseD = s => { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addM = (s, n) => { const d = parseD(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
const addD = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d); };
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const D = s => (s ? `<span class="num">${esc(s.split('-').reverse().join('/'))}</span>` : '');
const fmtT = (s, sec) => { if (!s) return ''; const d = new Date(s); if (isNaN(d)) return String(s); return `${iso(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}${sec ? ':' + pad(d.getSeconds()) : ''}`; };
const ym = s => String(s || '').slice(0, 7);
const uid = p => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const sum = (a, f) => a.reduce((t, x) => t + (+(f ? f(x) : x) || 0), 0);
const by = (a, f) => a.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});

/* ---------- vocabularies ---------- */
const CATS = {
  land: ['شراء الأرض', 'Land purchase'], partners: ['الشركاء', 'Partners'], sales: ['المبيعات', 'Sales collections'],
  commission: ['عمولات البيع', 'Sales commissions'], salesExp: ['مصروفات مبيعات', 'Marketing expenses'],
  construction: ['مصروفات إنشائية', 'Construction'], rent: ['إيجارات وخدمات المول', 'Mall rent & services'],
  tax: ['ضرائب', 'Taxes'], loan: ['قروض والتزامات', 'Loans & obligations'], admin: ['مصروفات إدارية', 'Admin expenses'],
  interco: ['تسويات بين المشروعات', 'Inter-project'], xfer: ['تحويل بين الخزائن', 'Treasury transfer'], ico: ['تسويات بين الشركتين', 'Inter-company clearing'], trade: ['تمويل وتجارة الخامات', 'Materials financing & trade'], deposit: ['ودائع وتأمينات', 'Deposits'], other: ['أخرى', 'Other']
};
const cat = k => (CATS[k] ? L(...CATS[k]) : esc(k));
const CONS_SUBS = ['حفر', 'اعمال جسات', 'اعمال بناء', 'تاجير معدات', 'عزل', 'مواد بناء', 'تراخيص', 'نثريات', 'عرب', 'اعمال كهرباء', 'خامات', 'عمال', 'اعمال احلال', 'محطة خرسانة', 'مقاول', 'خرسانات', 'حديد وأسمنت', 'مصنعيات'];
const SECTORS = { res: ['سكني', 'Residential'], mall: ['مول تجاري', 'Commercial mall'], admin: ['إداري / إيجار', 'Admin / rental'], hq: ['الإدارة العامة للشركة (HQ)', 'Head office (HQ)'] };
// partnership type of a project (filter before choosing projects)
const PTYPES = { partners: ['شراكة مستثمرين', 'Investor partnership'], land: ['مشاركة مع مالك أرض', 'Landowner share'], crown: ['ملك كراون بالكامل', 'Fully Crown-owned'], lease: ['تأجير / مول', 'Leasing / mall'] };
// the list grows with types the user adds (saved in settings/ptypes)
const ptypeList = () => { (S.settings?.ptypes?.items || []).forEach(([k, n]) => { if (k && n) PTYPES[k] = [n, n]; }); return PTYPES; };
const ptypeOf = p => p?.ptype || (p?.sector === 'hq' ? 'crown' : ['mall', 'admin'].includes(p?.sector) ? 'lease' : p?.lo ? 'land' : 'partners');
// the two companies kept apart in the books
const COMPANIES = { p: ['مشاريع الشركاء والعملاء', 'Partner projects & clients'], c: ['كراون — الحسابات الداخلية', 'Crown — internal accounts'] };
const coOf = p => p?.co || (['mall', 'admin', 'hq'].includes(p?.sector) ? 'c' : 'p');
const UNIT_ST = { available: ['متاح', 'Available', ''], reserved: ['محجوز مبدئياً', 'Reserved (EOI)', 'warn'], sold: ['مباع', 'Sold', 'br'], leased: ['مؤجر', 'Leased', 'ok'] };
const KINDS = { down: ['مقدم', 'Down payment'], payment: ['دفعة', 'Payment'], quarterly: ['قسط ربع سنوي', 'Quarterly'], monthly: ['قسط شهري', 'Monthly'], annual: ['دفعة سنوية', 'Annual'], delivery: ['دفعة استلام', 'Delivery'], maintenance: ['وديعة صيانة', 'Maintenance deposit'], variation: ['فرق تعديل', 'Variation'] };
const METHODS = { cash: ['نقدي', 'Cash'], transfer: ['تحويل بنكي', 'Bank transfer'], cheque: ['شيك', 'Cheque'] };
const INSTR = { cheque: ['شيك', 'Cheque'], note: ['إيصال أمانة', 'Promissory note'], none: ['بدون', 'None'] };
const CHQ_ST = { portfolio: ['في الحافظة', 'In portfolio', 'mut'], deposited: ['تحت التحصيل', 'Under collection', 'warn'], collected: ['محصّل', 'Collected', 'ok'], bounced: ['مرتد', 'Bounced', 'bad'], issued: ['صادر', 'Issued', 'mut'], cashed: ['منصرف', 'Cashed', 'ok'] };
const ACC_T = { bank: ['بنك', 'Bank'], cash: ['خزينة', 'Cash box'], custody: ['عهدة', 'Custody'], escrow: ['حساب ضمان', 'Escrow'] };
const LIAB_T = { land: ['أقساط أراضي', 'Land installments'], loan: ['قروض وتسهيلات', 'Bank loans'], lease: ['تأجير تمويلي', 'Finance lease'], operational: ['عقود تشغيلية', 'Operating contracts'], rent: ['إيجارات', 'Rent'], partner: ['مسحوبات شركاء', 'Partner draws'] };
const LEASE_M = { fixed: ['إيجار ثابت', 'Fixed rent'], share: ['نسبة من المبيعات', 'Revenue share'], greater: ['الأكبر منهما', 'Greater of the two'], usufruct: ['حق انتفاع', 'Usufruct'], kiosk: ['كشك / إعلان قصير الأجل', 'Kiosk / short ad'] };
const VEND_T = { contractor: ['مقاول', 'Contractor'], supplier: ['مورد', 'Supplier'], other: ['أخرى', 'Other'] };
const lab = (map, k) => (map[k] ? L(map[k][0], map[k][1]) : esc(k || '—'));
const pill = (map, k) => `<span class="pill ${map[k]?.[2] || ''}">${lab(map, k)}</span>`;

/* ---------- store ---------- */
const COLS = ['projects', 'partners', 'units', 'customers', 'contracts', 'txns', 'vendors', 'certs', 'boq', 'accounts', 'cheques', 'leases', 'invoices', 'cam', 'liabs', 'vpay', 'settings', 'imports', 'audit', 'members', 'stock', 'deals', 'employees', 'attm', 'leaves', 'hrx', 'payruns', 'slips', 'msgs', 'seclog', 'brokers', 'acts', 'purch', 'tickets', 'cashcount', 'finx', 'pdist'];
const S = {}; COLS.forEach(c => (S[c] = {}));
const LOADED = new Set();
let db = null, U = null, ME = { id: null, name: '' }, CAN = { write: false, approve: false, owner: false }, OFFLINE = false;
// ACLF (users.js) hides treasuries and their vouchers from users who are not assigned to them
const list = c => { const a = Object.entries(S[c] || {}).map(([id, d]) => ({ id, ...d })); return window.ACLF ? ACLF(c, a) : a; };
const get = (c, id) => (id && S[c][id] ? { id, ...S[c][id] } : null);
let renderQueued = false;
const schedule = () => { if (S.__bulk) { clearTimeout(schedule.t); schedule.t = setTimeout(schedule, 400); return; } if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); };

async function initDb() {
  const t = setTimeout(() => { if (!LOADED.size) { OFFLINE = true; status(L('تعذر الوصول لقاعدة البيانات حتى الآن. سجّل الدخول أو انتظر قليلاً.', "The database can't be reached yet. Sign in or wait a moment."), true); } }, 10000);
  db = await claude.use('db');
  U = await claude.use('user');
  if (!db) { clearTimeout(t); OFFLINE = true; status(L('قاعدة البيانات غير متاحة في هذا العرض. افتح الصفحة وأنت مسجّل الدخول.', 'The database is not available in this view. Open the page while signed in.'), true); render(); return; }
  if (U) {
    try { ME.id = await U.id(); } catch (e) {}
    try { const me = await U.me(); ME.name = me?.name || ''; } catch (e) {}
    try { CAN.owner = !!(await U.isOwner()); CAN.approve = CAN.owner || !!(await U.canEdit()); const w = await U.can('data.write'); CAN.write = w === null ? true : !!w || CAN.approve; } catch (e) { CAN.write = true; }
  } else CAN.write = true;
  COLS.forEach(c => {
    let q = db.collection(c);
    if (c === 'audit') q = q.orderBy('at', 'desc').limit(400);
    q.onSnapshot(snap => {
      const m = {}; snap.docs.forEach(d => { m[d.id] = d.data(); }); S[c] = m; if (window.SYNC) SYNC.overlay(c);
      if (!snap.metadata.fromCache) LOADED.add(c);
      if (LOADED.size) { clearTimeout(t); if (OFFLINE) { OFFLINE = false; status(''); } }
      schedule();
    }, e => { clearTimeout(t); status(L('انقطع الاتصال بقاعدة البيانات: ', 'Lost the database connection: ') + esc(e.code), true); });
  });
  render();
}
function status(msg, bad) { const el = document.getElementById('status'); el.innerHTML = msg ? `<div class="banner ${bad ? 'bad' : ''}">${msg}</div>` : ''; }

/* ---------- save indicator & exit prompt (all editions) ---------- */
const SAVE = { n: 0, at: null, err: false };
const hhmm = d => d ? d.toTimeString().slice(0, 5) : '';
function saveView() {
  if (window.SYNC) return SYNC.view();
  if (SAVE.n) return ['saving', L('جاري الحفظ…', 'Saving…')];
  if (SAVE.err) return ['err', L('لم يتم الحفظ', 'Not saved')];
  return SAVE.at ? ['ok', `${L('تم الحفظ', 'Saved')} ${hhmm(SAVE.at)}`] : ['ok', L('محفوظ أونلاين', 'Saved online')];
}
function paintSave() {
  const el = document.getElementById('saveChip'); if (!el) return; const [st, txt] = saveView();
  const ic = { ok: '✓', saving: '⟳', pending: '●', err: '⚠' }[st] || '';
  if (el.dataset.st !== st || el.textContent !== ic + ' ' + txt) { el.dataset.st = st; el.textContent = ic + ' ' + txt; if (st === 'ok') { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); } }
  el.title = window.SYNC ? SYNC.detail() : L('كل تعديل بيتحفظ فوراً في قاعدة البيانات', 'Every change is saved to the database immediately');
}
const askExit = () => { try { return localStorage.getItem('crown-askExit') === '1'; } catch (e) { return true; } };
window.addEventListener('beforeunload', e => { const busy = SAVE.n > 0 || (window.SYNC && SYNC.busy()); if (busy || askExit()) { if (window.SYNC) SYNC.flush(); e.preventDefault(); e.returnValue = ''; return ''; } });
setInterval(paintSave, 30000);
const LOCK_OK = ['approve', 'approve-pm', 'unapprove', 'reverse', 'reject', 'attach'];
function nextSerial(r) {
  const p = typeof snPrefix === 'function' ? snPrefix(r.dir, recCo('txns', r)) : r.dir === 'in' ? 'ق' : 'ص', y = String(r.date || TODAY).slice(0, 4), pre = `${p}-${y}-`;
  const n = Math.max(nextSerial.r[pre] || 0, ...Object.values(S.txns || {}).map(t => String(t.sn || '')).filter(s => s.startsWith(pre)).map(s => +s.slice(pre.length) || 0)) + 1;
  nextSerial.r[pre] = n; return pre + String(n).padStart(5, '0');
}
function diffRec(a, b) {
  const out = {}, skip = new Set(['by', 'at', 'cat0', 'cby']);
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !skip.has(k)).forEach(k => { const x = JSON.stringify(a[k] ?? ''), y = JSON.stringify(b[k] ?? ''); if (x !== y) out[k] = [x.slice(0, 80), y.slice(0, 80)]; });
  return Object.fromEntries(Object.entries(out).slice(0, 15));
}
nextSerial.r = {};
// next voucher number, shown in forms before saving (not reserved)
function peekSerial(dir, date) {
  const p = typeof snPrefix === 'function' ? snPrefix(dir, curCo() === 'c' ? 'c' : 'p') : dir === 'in' ? 'ق' : 'ص', y = String(date || TODAY).slice(0, 4), pre = `${p}-${y}-`;
  const n = Math.max(nextSerial.r[pre] || 0, ...Object.values(S.txns || {}).map(t => String(t.sn || '')).filter(s => s.startsWith(pre)).map(s => +s.slice(pre.length) || 0)) + 1;
  return pre + String(n).padStart(5, '0');
}
const snFld = dir => (typeof attFld === 'function' ? attFld('txns') : '') + `<label class="f">${L('رقم السند (تلقائي)', 'Voucher no. (automatic)')}<input value="${dir ? peekSerial(dir) : L('يتولد عند الحفظ', 'Set on save')}" disabled style="font-weight:600;color:var(--brand,#720F39);direction:ltr;text-align:right"></label>`;
async function save0(c, id, data, action) {
  if (typeof isLocked === 'function' && isLocked()) { toast(L('النظام مقفول للصيانة — مفيش تسجيل دلوقتي', 'The system is locked for maintenance')); return false; }
  if (!db) { toast(L('لا يوجد اتصال بقاعدة البيانات', 'No database connection')); return false; }
  if (!CAN.write) { toast(L('صلاحيتك للعرض فقط', 'You have view-only access')); return false; }
  const old = S[c]?.[id];
  // approved financial records are locked: corrections go through a reversing voucher
  if (old && ['txns', 'certs', 'vpay'].includes(c) && (old.st === 'approved' || (c === 'txns' && old.imp && posted(old))) && !LOCK_OK.includes(action) && !(['link-project', 'reclassify', 'merge-customer'].includes(action) && CAN.owner)) { toast(L('المستند معتمد ولا يمكن تعديله — استخدم «قيد عكسي» للتصحيح', 'This record is approved and locked — use a reversing voucher')); return false; }
  const rec = { ...data, ...(old?.cby ? { cby: old.cby } : {}), by: ME.id || '', at: new Date().toISOString() };
  if (c === 'txns' && !old && !rec.sn && !rec.imp) rec.sn = nextSerial(rec);
  if (c === 'txns' && !old && rec.sn && !String(rec.doc || '').trim()) rec.doc = rec.sn;
  if (!old) { rec.cby = ME.id || ''; rec.cat0 = rec.at; }
  Object.keys(rec).forEach(k => rec[k] === undefined && delete rec[k]);
  const chg = old ? diffRec(old, rec) : null;
  SAVE.n++; paintSave();
  try {
    await db.collection(c).doc(id).set(rec);
    SAVE.n--; SAVE.at = new Date(); paintSave();
    S[c] = { ...S[c], [id]: rec }; schedule();
    if (c !== 'audit') log(action || 'save', c, id, rec, chg);
    return true;
  } catch (e) {
    if (e?.code === 'invalid_argument') { CAN.write = false; toast(L('تم رفض الحفظ: صلاحيتك لا تسمح بالتعديل', 'Save refused: your access does not allow changes')); }
    else if (e?.code === 'rls_denied') { const m = String(e.message || '').match(/(?:backdate|locked|overdraft|overpay):\s*([^\n]+)/); toast(m ? L('السيرفر رفض: ', 'Server refused: ') + m[1] : L('السيرفر رفض الحفظ: ده خارج صلاحياتك (خزنة أو مشروع مش متخصص لك، أو شهر مقفول)', 'The server refused: outside your access')); }
    else if (e?.code === 'quota_exceeded') toast(L('امتلأت مساحة قاعدة البيانات', 'The database is full'));
    else toast(L('لم يتم الحفظ، حاول مرة أخرى', 'Not saved, please try again') + (e?.message ? ' — ' + String(e.message).slice(0, 140) : ''), 'bad');
    SAVE.n = Math.max(0, SAVE.n - 1); SAVE.err = true; paintSave();
    return false;
  }
}// a new voucher / cash box that looks like one already entered asks before saving
function lookAlike(c, id, data) {
  if (S[c]?.[id] || data.pair || data.rev) return null;
  if (c === 'txns') {
    const d0 = parseD(data.date || TODAY);
    return Object.entries(S.txns || {}).map(([k, t]) => ({ id: k, ...t })).find(t => t.st !== 'cancelled' && t.st !== 'rejected' && t.dir === data.dir && +t.amount === +data.amount && t.acc === data.acc &&
      String(t.party || '').trim() === String(data.party || '').trim() && (t.pid || '') === (data.pid || '') && Math.abs(parseD(t.date || TODAY) - d0) <= 3 * 864e5) || null;
  }
  if (c === 'accounts') { const n = nS(data.name || ''); return n ? Object.entries(S.accounts || {}).map(([k, a]) => ({ id: k, ...a })).find(a => nS(a.name || '') === n) || null : null; }
  return null;
}
async function save(c, id, data, action) {
  const like = !action && lookAlike(c, id, data);
  if (like && !(await askYesNo(c === 'txns'
    ? `${L('في حركة شبه دي متسجلة قبل كده:', 'A similar voucher already exists:')}<br><b>${esc(like.sn || like.doc || '')}</b> · ${D(like.date)} · ${N(like.amount)} · ${esc(like.party || '')}<br>${L('عايز تسجلها تاني فعلاً؟', 'Record it again?')}`
    : `${L('في خزينة / حساب بنفس الاسم:', 'An account with the same name exists:')} <b>${esc(like.name)}</b><br>${L('عايز تضيف واحدة تانية؟', 'Add another one?')}`, L('أيوه، سجّلها', 'Yes, save it'), L('لأ، إلغاء', 'No, cancel')))) { window.BUSYBTN?.release(); return false; }
  if (data && ('matNew' in data || 'matU' in data || data.mat === '__new')) { const { matNew: _m, matU: _u, ...r } = data; data = { ...r, ...(r.mat === '__new' ? { mat: '' } : {}) }; }
  if (typeof attFromForm === 'function') { data = await attFromForm(c, id, data, action); if (!data) { window.BUSYBTN?.release(); return false; } }
  const ok = await save0(c, id, data, action);
  window.BUSYBTN?.release();
  // a new receipt or payment opens right after saving so it can be checked or printed
  if (ok && c === 'txns' && !action && !data.imp && typeof ACT.viewTx === 'function' && !S.__bulk) { clearTimeout(save.pv); save.pv = setTimeout(() => { if (!document.querySelector('dialog[open]') && S.txns?.[id]) ACT.viewTx({ dataset: { id: data.pair && data.dir === 'in' ? data.pair : id } }); }, 700); }
  // a treasury transfer is two vouchers (out of one box, into another) approved or rejected together
  if (ok && c === 'txns' && data.pair && ['approve', 'approve-pm', 'reject', 'unapprove'].includes(action)) {
    const p = S.txns?.[data.pair];
    if (p && p.st !== data.st) { const { by: _b, at: _a, ...pd } = p; if (action === 'unapprove') { delete pd.ap; pd.unap = data.unap; } await save0('txns', data.pair, { ...pd, st: data.st, ...(data.ap ? { ap: data.ap } : {}), ...(data.rej ? { rej: data.rej } : {}) }, action + '-pair'); }
  }
  return ok;
}

async function remove(c, id) {
  const r = get(c, id);
  const rejOk = c === 'txns' && r?.st === 'rejected' && !(r?.unap || []).length; // a rejected voucher never moved money: it may go
  if (!rejOk && (r?.st === 'approved' || (r?.unap || []).length || (['txns', 'certs', 'vpay', 'stock', 'leaves', 'payruns'].includes(c) && r?.ap && Object.keys(r.ap).some(k => r.ap[k]?.by && !r.ap[k]?.self)))) { toast(L('المستند ده اتعتمد قبل كده ومينفعش يتمسح — اعمل «قيد عكسي» أو «إلغاء»', 'This record was approved before and cannot be deleted — reverse or cancel it')); return false; }
  try { await db.collection(c).doc(id).delete(); const m = { ...S[c] }; delete m[id]; S[c] = m; schedule(); log('delete', c, id, r || {}); if (c === 'txns') for (const [k, x] of Object.entries(S.txns || {})) if (x.feeOf === id && !posted(x)) await remove('txns', k); return true; } catch (e) { toast(L('لم يتم الحذف', 'Not deleted')); return false; }
}
function log(action, col, id, data, chg) {
  if (!db) return;
  const s = data?.name || data?.doc || data?.code || data?.party || data?.tenant || (data?.amount ? N(data.amount) : '') || '';
  db.collection('audit').doc(uid('a')).set({ at: new Date().toISOString(), by: ME.id || '', action, col, ref: id, s: String(s).slice(0, 120), ...(chg && Object.keys(chg).length ? { chg } : {}) }).catch(() => {});
}
async function setStatus(c, id, st) {
  const r = get(c, id); if (!r) return;
  if (st === 'approved' && !CAN.approve) return toast(L('الاعتماد للمراجع / المحرر فقط', 'Only reviewers (Editors) can approve'));
  if (st === 'draft' && !CAN.owner) return toast(L('فك الاعتماد للمدير المالي (المالك) فقط', 'Only the finance manager (owner) can unapprove'));
  const { id: _i, by: _b, at: _a, ...d } = r;
  await save(c, id, { ...d, st }, st === 'approved' ? 'approve' : 'unapprove');
}

/* ---------- UI helpers ---------- */
// messages at the top centre: green = done, red = problem, burgundy = info. Shown above open dialogs.
const TOAST_BAD = /(مطلوب|تعذر|غلط|خطأ|مينفعش|ما ينفعش|لا يمكن|لا يوجد|مفيش|مش من صلاحيتك|صلاحيتك|اختار|اكتب|راجع|أكبر من|غير صحيح|غير منطقي|موقوف|ممنوع|مقفول|required|could not|invalid|not allowed|cannot|error|failed)/i;
const TOAST_OK = /(✓|اتحفظ|تم |تمت|اتبعت|اتضاف|اتنزل|اتمسح|اتلغى|اترفض|اتعتمد|saved|added|done|sent|downloaded)/i;
function toast(m, kind) {
  kind = kind || (/لم يتم|لم تتم|ماتبعتش|ما اتبعتش|ما اتحفظش|تعذّر|تعذر|not saved|failed/i.test(m) ? 'bad' : TOAST_OK.test(m) ? 'ok' : TOAST_BAD.test(m) ? 'bad' : 'info');
  if (kind === 'bad' && window.BUSYBTN) BUSYBTN.release();
  document.querySelectorAll('.toast').forEach(x => { try { x.hidePopover?.(); } catch (e) {} x.remove(); });
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.setAttribute('role', kind === 'bad' ? 'alert' : 'status'); t.textContent = m;
  (document.querySelector('dialog[open]') || document.body).appendChild(t);
  try { t.popover = 'manual'; t.showPopover(); } catch (e) {}
  setTimeout(() => { try { t.hidePopover?.(); } catch (e) {} t.remove(); }, kind === 'bad' ? 4200 : 2800);
}
// one click = one save: a second click on the same button is ignored until the save finishes or a problem is shown
window.BUSYBTN = {
  el: null, t: 0,
  hold(b) { this.release(); this.el = b; b.dataset.busy = '1'; b.classList.add('busy'); clearTimeout(this.t); this.t = setTimeout(() => this.release(), 8000); },
  release() { if (this.el) { delete this.el.dataset.busy; this.el.classList.remove('busy'); } this.el = null; clearTimeout(this.t); }
};
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-ok],[data-busyguard]'); if (!b) return;
  if (b.dataset.busy) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  BUSYBTN.hold(b);
}, true);
// yes / no question shown above everything (window.confirm is blocked inside the page)
function askYesNo(msg, yes, no) {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'ask';
    w.innerHTML = `<div class="askb" role="alertdialog"><p>${msg}</p><div class="df"><button class="btn pri" data-y>${yes || L('أيوه، كمّل', 'Yes, continue')}</button><button class="btn" data-n>${no || L('لأ، ارجع', 'No, go back')}</button></div></div>`;
    // inside an open dialog the rest of the page is inert, so the question must live inside the dialog
    (document.querySelector('dialog[open]') || document.body).appendChild(w); try { w.popover = 'manual'; w.showPopover(); } catch (e) {}
    const done = v => { try { w.hidePopover?.(); } catch (e) {} w.remove(); res(v); };
    w.querySelector('[data-y]').onclick = () => done(true); w.querySelector('[data-n]').onclick = () => done(false);
    setTimeout(() => w.querySelector('[data-n]').focus(), 30);
  });
}
const dlg = () => document.getElementById('dlg');
function modal(title, body, actions, onMount) {
  const d = dlg(); d.classList.remove('wide');
  d.innerHTML = `<div class="dh"><h3>${title}</h3><button class="btn ghost sm" data-x aria-label="close">✕</button></div><form method="dialog" id="mf"><div class="db">${body}</div><div class="df">${actions || ''}<button class="btn" value="cancel" data-x type="button">${L('إغلاق', 'Close')}</button></div></form>`;
  d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => d.close());
  if (!d.open) d.showModal();
  const f = d.querySelector('#mf');
  f.addEventListener('submit', e => e.preventDefault());
  onMount && onMount(f, d);
  return f;
}
const opt = (pairs, v) => pairs.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
const optMap = (map, v) => opt(Object.keys(map).map(k => [k, L(map[k][0], map[k][1])]), v);
function fld(name, label, v, type = 'text', extra = '') {
  if (type === 'select') return `<label class="f ${extra.includes('wide') ? 'wide' : ''}">${label}<select name="${name}">${v}</select></label>`;
  if (type === 'textarea') return `<label class="f wide">${label}<textarea name="${name}">${esc(v)}</textarea></label>`;
  const num = type === 'number' ? ' step="any" inputmode="decimal"' : '';
  return `<label class="f ${extra.includes('wide') ? 'wide' : ''}">${label}<input name="${name}" type="${type}" value="${esc(v ?? '')}"${num} ${extra.includes('req') ? 'required' : ''}></label>`;
}
function readForm(f) {
  const o = {}; new FormData(f).forEach((v, k) => { o[k] = v; });
  f.querySelectorAll('input[type=number], input[data-num]').forEach(i => { if (i.name) o[i.name] = i.value === '' ? 0 : +i.value; });
  return o;
}
const projOpts = (v, filter) => opt(list('projects').filter(p => !filter || filter(p)).sort((a, b) => a.id.localeCompare(b.id)).map(p => [p.id, `${p.id} — ${p.name}`]), v);
const accOpts = v => opt(list('accounts').map(a => [a.id, `${a.name} (${a.cur || 'EGP'})`]), v);
const pname = id => esc(get('projects', id)?.name || id || '—');
const empty = (msg, btn) => `<div class="empty">${msg}${btn ? `<div style="margin-top:10px">${btn}</div>` : ''}</div>`;
const stPill = (st, r) => st === 'approved' ? `<span class="pill ok">${L('معتمد', 'Approved')}</span>` : st === 'pending_pm' ? `<span class="pill warn">${L('بانتظار مدير المشروع', 'Awaiting project manager')}</span>` : st === 'rejected' ? `<span class="pill bad">${L('مرفوض', 'Rejected')}</span>` : st === 'cancelled' ? `<span class="pill mut">${L('ملغي', 'Cancelled')}</span>` : r?.imp ? `<span class="pill ok">${L('معتمد (تاريخي)', 'Approved (history)')}</span>` : `<span class="pill warn">${L('بانتظار المدير المالي', 'Awaiting finance')}</span>`;
function table(cols, rows, foot, cls = '') {
  if (!rows.length) return '';
  return `<div class="tw"><table class="${cls}"><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${c.h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot ? `<tfoot><tr>${foot}</tr></tfoot>` : ''}</table></div>`;
}
const td = (v, n) => `<td class="${n ? 'n' : ''}">${v ?? ''}</td>`;
function dueList(items) {
  if (!items.length) return '';
  return `<div class="dl">${items.map(x => { const late = x.d < TODAY, days = Math.abs(daysBetween(TODAY, x.d));
    return `<div class="r ${late ? 'late' : ''}"><div class="d">${D(x.d)}<small>${late ? L(`متأخر ${days} يوم`, `${days} days late`) : days === 0 ? L('اليوم', 'Today') : L(`بعد ${days} يوم`, `in ${days} days`)}</small></div>
    <div class="t">${x.t}${x.s ? `<small>${x.s}</small>` : ''}</div><div class="a num">${N(x.a)}<small>${cur()}</small></div></div>`; }).join('')}</div>`;
}
function kpi(l, v, s, hero) { return `<div class="kpi ${hero ? 'hero' : ''}"><div class="l">${l}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`; }
function bars(items, max) {
  max = max || Math.max(1, ...items.map(i => Math.max(i.a || 0, i.b || 0)));
  return `<div class="rows">${items.map(i => `<div class="row"><div class="h"><span>${i.label}</span><span class="num">${i.right || ''}</span></div>
  <div class="track"><i style="width:${Math.min(100, (i.a || 0) / max * 100)}%"></i></div>${i.b != null ? `<div class="track" style="margin-top:3px"><i class="g" style="width:${Math.min(100, (i.b || 0) / max * 100)}%"></i></div>` : ''}</div>`).join('')}</div>`;
}

/* ---------- calculations ---------- */
/* a voucher affects balances only once approved; imported history counts as approved */
const posted = t => !!t && t.st !== 'cancelled' && t.st !== 'rejected' && t.st !== 'pending_pm' && (t.st === 'approved' || !!t.imp);
// all approved vouchers (balances and analysis must not depend on who is looking)
const PTX = () => Object.entries(S.txns || {}).map(([id, d]) => ({ id, ...d })).filter(t => posted(t) && (typeof coOK !== 'function' || coOK('txns', t)));
const accBal = a => {
  const tx = PTX().filter(t => t.acc === a.id);
  return (+a.opening || 0) + sum(tx.filter(t => t.dir === 'in'), t => t.amount) - sum(tx.filter(t => t.dir === 'out'), t => t.amount);
};
const fx = acc => (acc && acc.cur && acc.cur !== 'EGP' ? (+acc.rate || 1) : 1);
const egp = t => (+t.amount || 0) * fx(get('accounts', t.acc));
function projectFlows(pid) {
  const tx = PTX().filter(t => t.cat !== 'xfer' && t.cat !== 'ico' && (!pid || t.pid === pid));
  const rows = {};
  tx.forEach(t => { const r = rows[t.cat] = rows[t.cat] || { cat: t.cat, in: 0, out: 0 }; r[t.dir === 'in' ? 'in' : 'out'] += egp(t); });
  const all = Object.values(rows);
  return { rows: all, in: sum(all, r => r.in), out: sum(all, r => r.out), net: sum(all, r => r.in - r.out) };
}
/* VAT on rent: 1% before Aug-2026, 14% from 1 Aug 2026 */
const vatRate = d => (String(d || TODAY).slice(0, 7) < '2026-08' ? .01 : .14);
function instStatus(i) {
  if (i.s === 'paid') return 'paid';
  if (i.s === 'cheque') return 'cheque';
  return i.d < TODAY ? 'overdue' : 'due';
}
const INST_ST = { paid: ['تم التحصيل', 'Collected', 'ok'], cheque: ['شيك تحت التحصيل', 'Cheque pending', 'warn'], overdue: ['متأخر', 'Overdue', 'bad'], due: ['لم يُحصّل', 'Not due yet', 'mut'] };
function contractStats(c) {
  const comp = sum((c.inst || []).filter(i => i.k === 'comp'), i => +i.a || 0);   // compensation credited to the customer: settles, but isn't money collected
  const ins = (c.inst || []).filter(i => i.k !== 'maintenance' && i.k !== 'penalty' && i.k !== 'comp');
  const paid = sum(ins.filter(i => i.s === 'paid'), i => i.a);
  const dueNow = sum(ins.filter(i => i.d <= TODAY), i => i.a);
  const overdue = sum(ins.filter(i => instStatus(i) === 'overdue'), i => i.a);
  const total = +c.price || sum(ins, i => i.a) + comp;
  const cm = total * (+c.cm || 0) / 100;
  const cmEarned = paid * (+c.cm || 0) / 100;
  const cmPaid = sum(PTX().filter(t => t.contract === c.id && t.cat === 'commission'), t => (t.dir === 'out' ? 1 : -1) * t.amount);
  const maint = (c.inst || []).filter(i => i.k === 'maintenance' || i.k === 'penalty');
  const maintOk = maint.every(i => i.s === 'paid');
  const canDeliver = c.status !== 'cancelled' && overdue === 0 && sum(ins.filter(i => i.d <= TODAY && i.s !== 'paid'), i => i.a) === 0 && maintOk;
  return { paid, comp, dueNow, overdue, total, rest: total - paid - comp, cm, cmEarned, cmPaid, canDeliver, rate: dueNow ? paid / dueNow * 100 : 100 };
}
function vendorStats(v) {
  const cs = list('certs').filter(c => c.vendor === v.id && c.st === 'approved');
  const gross = (+v.og || 0) + sum(cs, c => c.gross);
  const wht = sum(cs, c => c.whtA);
  const ret = sum(cs, c => c.retA);
  const adv = sum(cs, c => c.advA);
  const paidTx = sum(PTX().filter(t => t.vendor === v.id && t.dir === 'out'), t => t.amount);
  const paidNC = sum(list('vpay').filter(p => p.vendor === v.id), p => p.amount);
  const paid = (+v.op || 0) + paidTx + paidNC;
  const qty = (+v.oq || 0) + sum(cs, c => c.qty);
  return { gross, paid, wht, ret, adv, qty, net: paid + wht - gross };
}
/* ---------- company policy: management / marketing fee and head-office cost allocation ---------- */
const POLICY = () => ({ alloc: 'none', pct: {}, ...(get('settings', 'policy') || {}) });
const ALLOC = { none: ['لا تُحمَّل — تفضل على حساب الشركة', 'Not allocated — stays with the company'], collections: ['حسب نسبة متحصلات كل مشروع', 'By each project’s share of collections'], contracts: ['حسب قيمة التعاقدات', 'By contracted sales value'], equal: ['بالتساوي على المشروعات النشطة', 'Equally across active projects'], manual: ['نسب يدوية لكل مشروع', 'Manual % per project'] };
const isHQproj = pid => !pid || get('projects', pid)?.sector === 'hq';
const HQ_CATS = ['admin', 'other', 'rent', 'salesExp'];
function hqCosts(from, to) { return PTX().filter(t => t.dir === 'out' && isHQproj(t.pid) && HQ_CATS.includes(t.cat) && (!from || t.date >= from) && (!to || t.date <= to)); }
function allocWeights() {
  const pol = POLICY(), ps = list('projects').filter(p => p.sector !== 'hq'), w = {};
  if (pol.alloc === 'collections') ps.forEach(p => { w[p.id] = sum(PTX().filter(t => t.pid === p.id && t.cat === 'sales' && t.dir === 'in'), egp); });
  else if (pol.alloc === 'contracts') ps.forEach(p => { w[p.id] = sum(list('contracts').filter(c => c.pid === p.id && c.status !== 'cancelled'), c => +c.price || 0); });
  else if (pol.alloc === 'equal') ps.filter(p => PTX().some(t => t.pid === p.id)).forEach(p => { w[p.id] = 1; });
  else if (pol.alloc === 'manual') ps.forEach(p => { w[p.id] = +pol.pct?.[p.id] || 0; });
  const tot = Object.values(w).reduce((a, b) => a + b, 0); if (!tot) return {};
  return Object.fromEntries(Object.entries(w).filter(([, v]) => v > 0).map(([k, v]) => [k, v / tot]));
}
const hqAlloc = pid => { const f = allocWeights()[pid] || 0; return f ? sum(hqCosts(), egp) * f : 0; };
/* company commission on a project's collections (marketing / management) */
const feePct = pid => +get('projects', pid)?.feePct || 0;
function projectFee(pid) { const pc = feePct(pid); if (!pc) return 0; return sum(PTX().filter(t => t.pid === pid && t.cat === 'sales' && t.dir === 'in'), egp) * pc / 100; }
function companyFees() { return sum(list('projects'), p => projectFee(p.id)); }
function partnerRows(pid) {
  const p = get('projects', pid); if (!p) return [];
  const tx = PTX().filter(t => t.pid === pid);
  const opNet = sum(tx.filter(t => t.cat !== 'partners'), t => (t.dir === 'in' ? 1 : -1) * egp(t)) - projectFee(pid) - hqAlloc(pid);
  const lo = (+p.loPct || 0) / 100;
  const distributable = opNet * (1 - lo);
  const ids = new Set((p.shares || []).map(s => s.partner)); const extra = [...new Set(tx.filter(t => t.cat === 'partners' && t.partner && !ids.has(t.partner)).map(t => t.partner))].map(partner => ({ partner, pct: 0 }));
  return [...(p.shares || []), ...extra].map(s => {
    const mine = tx.filter(t => t.cat === 'partners' && t.partner === s.partner);
    const dep = sum(mine.filter(t => t.dir === 'in'), egp), wd = sum(mine.filter(t => t.dir === 'out'), egp);
    const share = distributable * (+s.pct || 0) / 100;
    return { partner: s.partner, pct: +s.pct || 0, dep, wd, share, bal: share + dep - wd };
  });
}
function liabItems() {
  const out = [];
  list('liabs').forEach(l => (l.sched || []).forEach((s, i) => out.push({ l, s, i, amt: (+s.p || 0) + (+s.i || 0) })));
  return out;
}
function forecast(months = 6) {
  const start = TODAY.slice(0, 8) + '01';
  const keys = Array.from({ length: months }, (_, i) => ym(addM(start, i)));
  const F = keys.map(k => ({ k, in: 0, out: 0 }));
  const idx = k => keys.indexOf(k);
  const bucket = (d, f, v) => { const k = d < start ? keys[0] : ym(d); const i = idx(k); if (i >= 0) F[i][f] += v; };
  list('contracts').filter(c => c.status !== 'cancelled').forEach(c => (c.inst || []).forEach(i => { if (i.s !== 'paid') bucket(i.d, 'in', +i.a || 0); }));
  list('cheques').forEach(q => { if (q.dir === 'out' && q.status === 'issued') bucket(q.due, 'out', +q.amount || 0); });
  liabItems().forEach(x => { if (!x.s.paid) bucket(x.s.d, 'out', x.amt); });
  list('leases').filter(l => l.active !== false).forEach(l => keys.forEach((k, i) => { if ((!l.end || l.end >= k) && (!l.start || ym(l.start) <= k)) { if (l.dir === 'in') F[i].out += (+l.rent || 0); else F[i].in += (+l.rent || 0) * 1.14; } }));
  return F;
}
function aging() {
  const rows = [];
  list('contracts').filter(c => c.status !== 'cancelled').forEach(c => (c.inst || []).forEach(i => {
    if (instStatus(i) !== 'overdue') return;
    const days = daysBetween(i.d, TODAY);
    rows.push({ c, i, days, b: days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3, pen: (+i.a || 0) * (+c.pen || 0) / 100 * Math.floor(days / 30) });
  }));
  list('invoices').filter(v => v.status !== 'paid' && v.due && v.due < TODAY).forEach(v => {
    const days = daysBetween(v.due, TODAY); const l = get('leases', v.lease);
    rows.push({ inv: v, l, days, b: days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3, pen: 0 });
  });
  return rows;
}
