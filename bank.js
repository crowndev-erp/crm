'use strict';
/* ================= bank tools =================
   1) bank charges: accounts.fees {chqInFix, chqInPct, chqInMin, chqInMax, trInFix, trInPct, trOutFix, trOutPct, trOutMin, trOutMax}
      → a draft payment voucher «مصروفات بنكية» (coa 4304) is created with every collected cheque and every new bank transfer.
   2) a received cheque the customer took back and paid in cash: status cashpaid + cash receipt.
   3) bank reconciliation: upload the bank statement for a period and match it with the system. */
CHQ_ST.cashpaid = ['اتسحب واتحصّل نقدي', 'Withdrawn — paid in cash', 'ok'];
const FEE_K = { chqIn: ['تحصيل شيك مقاصة', 'Cheque clearing'], trIn: ['تحويل وارد', 'Incoming transfer'], trOut: ['تحويل صادر', 'Outgoing transfer'] };
function bankFee(acc, kind, amount) {
  const a = get('accounts', acc), F = a?.fees || {}; if (!a || a.type !== 'bank') return 0;
  let v = (+F[kind + 'Fix'] || 0) + Math.abs(+amount || 0) * (+F[kind + 'Pct'] || 0) / 100;
  if (!v) return 0; if (+F[kind + 'Min']) v = Math.max(v, +F[kind + 'Min']); if (+F[kind + 'Max']) v = Math.min(v, +F[kind + 'Max']);
  return Math.round(v * 100) / 100;
}
async function addFee(t, id, kind) {
  const v = bankFee(t.acc, kind, t.amount); if (!v) return;
  const fid = uid('t'), a = get('accounts', t.acc);
  if (await save('txns', fid, { dir: 'out', cat: 'admin', sub: L('مصروفات بنكية', 'Bank charges'), coa: '4304', amount: v, date: t.date || TODAY, acc: t.acc, pid: t.pid || '', party: a?.name || '', method: 'transfer', note: `${L(...FEE_K[kind])} — ${t.chequeNo || t.doc || t.party || ''} (${N(t.amount)})`, feeOf: id, fee: kind, st: 'draft' }, 'bank-fee'))
    toast(L(`اتعمل سند مصروفات بنكية ${N(v)} (${FEE_K[kind][0]}) — مستني الاعتماد`, `Bank charge ${N(v)} created`));
}
// a bank charge the accountant typed (or cleared) on the voucher form itself; used once, by the next new transfer voucher
let PFEE = null;
async function addFeeAmt(t, id, kind, v) {
  if (!(v > 0)) return; const fid = uid('t'), a = get('accounts', t.acc);
  if (await save('txns', fid, { dir: 'out', cat: 'admin', sub: L('مصروفات بنكية', 'Bank charges'), coa: '4304', amount: Math.round(v * 100) / 100, date: t.date || TODAY, acc: t.acc, pid: t.pid || '', party: a?.name || '', method: 'transfer', note: `${L(...FEE_K[kind])} — ${t.chequeNo || t.doc || t.party || ''} (${N(t.amount)})`, feeOf: id, fee: kind, st: 'draft' }, 'bank-fee'))
    toast(L(`اتعمل سند مصروفات بنكية ${N(v)} — مستني الاعتماد`, `Bank charge ${N(v)} created`));
}
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'txns' && data && ('bfOn' in data || 'bfAmt' in data)) { const { bfOn: _o, bfAmt: _a, ...d } = data; data = d; }
  const isNew = c === 'txns' && !S.txns?.[id], ok = await base(c, id, data, action);
  if (ok && isNew && !S.__bulk && !data.fee && !data.nofee && !data.feeOf && !data.run && data.method === 'transfer' && get('accounts', data.acc)?.type === 'bank' && data.st !== 'cancelled') {
    const kind = data.dir === 'in' ? 'trIn' : 'trOut';
    if (PFEE && Date.now() - PFEE.t < 20000) { const p = PFEE; PFEE = null; if (p.on) await addFeeAmt(data, id, kind, p.amt); }
    else await addFee(data, id, kind);
  }
  return ok;
}; }
// «مصروفات بنكية» on every voucher form that takes a bank and a transfer: ticked and filled from the bank's card, editable
{ const base = modal; modal = function (title, body, actions, onMount) {
  const r = base(title, body, actions, onMount), d = dlg(), f = d?.querySelector('#mf');
  try {
    const acc = f && f.querySelector('select[name=acc]'), amt = f && f.querySelector('[name=amount]'), ok = f && f.querySelector('[data-ok]');
    if (!acc || !amt || !ok || /تعديل|Edit/.test(String(title))) return r;
    const out = /صرف|سداد|دفع|Pay/.test(String(title)) && !/قبض|تحصيل|Receipt/.test(String(title));
    const box = document.createElement('div'); box.className = 'f wide bfee'; box.style.cssText = 'display:none;border:1px dashed var(--line,#ddd);border-radius:10px;padding:8px 10px';
    box.innerHTML = `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="bfOn"> <b>${L('عليه مصروفات بنكية', 'Bank charges apply')}</b> <span class="note">${L('— بيتعمل سند صرف «مصروفات بنكية» منفصل على نفس البنك ويروح للاعتماد', '— a separate bank-charge voucher is created for approval')}</span></label><label class="f" style="max-width:220px;margin-top:6px">${L('قيمة المصروفات', 'Charge amount')}<input type="number" step="0.01" name="bfAmt"></label>`;
    (f.querySelector('.fg') || f.querySelector('.db')).appendChild(box);
    let touched = false;
    const sync = () => {
      const a = get('accounts', acc.value), m = f.querySelector('[name=method]')?.value || (a?.type === 'bank' ? 'transfer' : 'cash');
      const show = a?.type === 'bank' && m === 'transfer'; box.style.display = show ? '' : 'none'; if (!show || touched) return;
      const v = bankFee(acc.value, out ? 'trOut' : 'trIn', +amt.value || 0); box.querySelector('[name=bfAmt]').value = v || ''; box.querySelector('[name=bfOn]').checked = v > 0;
    };
    box.addEventListener('input', () => { touched = true; }); f.addEventListener('change', e => { if (e.target.name !== 'bfOn' && e.target.name !== 'bfAmt') sync(); }); amt.addEventListener('input', sync); sync();
    // a box of one company with a project of the other → say how it will be booked
    const pidS = f.querySelector('[name=pid]');
    if (pidS && typeof accCo === 'function') { const n = document.createElement('p'); n.className = 'note ico-n'; n.style.cssText = 'grid-column:1/-1;color:#8a5a00'; (f.querySelector('.fg') || f.querySelector('.db')).appendChild(n);
      const icoN = () => { const a = get('accounts', acc.value), p = get('projects', pidS.value); if (!a || !p || accCo(a) === coOf(p)) { n.textContent = ''; return; }
        n.textContent = L(`الخزينة تبع «${L(...COMPANIES[accCo(a)])}» والمشروع تبع «${L(...COMPANIES[coOf(p)])}»: السند هيتسجل في الخزينة على «جاري ${L(...COMPANIES[coOf(p)])}» (مش إيراد ولا مصروف للشركة دي)، وهيتعمل قيد يومي منفصل في «${L(...COMPANIES[coOf(p)])}» على المشروع ${p.id} قصاده «جاري ${L(...COMPANIES[accCo(a)])}» — وبيظهر في «الجاري بين الشركات».`, 'Cross-company: booked to the current accounts on both sides automatically.'); };
      f.addEventListener('change', icoN); icoN(); }
    ok.addEventListener('click', () => { PFEE = box.style.display === 'none' ? null : { on: box.querySelector('[name=bfOn]').checked, amt: +box.querySelector('[name=bfAmt]').value || 0, t: Date.now() }; }, true);
  } catch (e) {}
  return r;
}; }
{ const base = ACT.chqMove; ACT.chqMove = async el => {
  const q = get('cheques', el.dataset.id), s = el.dataset.s;
  if (s === 'cashpaid') return ACT.chqCash(el);
  const before = new Set(Object.keys(S.txns || {})); await base(el);
  if (s === 'collected' && q?.dir === 'in') { const nt = Object.entries(S.txns || {}).find(([k, t]) => !before.has(k) && t.chequeNo === q.no && t.dir === 'in'); if (nt) await addFee({ ...nt[1], acc: nt[1].acc || q.acc }, nt[0], 'chqIn'); }
}; }
ACT.chqCash = el => {
  const q = get('cheques', el.dataset.id); if (!q) return;
  const cash = list('accounts').filter(a => a.type === 'cash');
  modal(L('الشيك اتسحب واتحصّل نقدي', 'Cheque withdrawn — paid in cash'), `<p class="sub">${L('العميل سحب الشيك', 'Customer took back cheque')} <b class="num">${esc(q.no || '')}</b> (${M(q.amount)}) ${L('ودفع قيمته كاش. الشيك هيتقفل والقسط هيتعلّم مدفوع وهيتعمل سند قبض نقدي.', 'and paid cash. The cheque closes, the instalment is marked paid and a cash receipt is created.')}</p>
    <div class="fg">${fld('acc', L('الخزينة اللي استلمت الكاش', 'Cash box'), opt([['', '—'], ...cash.map(a => [a.id, a.name])]), 'select')}${fld('date', L('تاريخ الاستلام', 'Date'), TODAY, 'date')}${fld('amount', L('المبلغ المستلم', 'Amount received'), q.amount, 'number')}${fld('doc', L('رقم إيصال الاستلام', 'Receipt no.'), '')}${fld('note', L('ملاحظات', 'Notes'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('تسجيل', 'Record')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.acc || !(+o.amount > 0)) return toast(L('اختار الخزينة واكتب المبلغ', 'Choose the cash box and amount'));
      const { id, by: _b, at: _a, ...d } = q;
      if (!(await save('cheques', id, { ...d, status: 'cashpaid', cashD: o.date, cashAcc: o.acc, note: [d.note, o.note].filter(Boolean).join(' · ') }, 'cheque-cashpaid'))) return;
      if (q.contract) { const c = get('contracts', q.contract); if (c) { const inst = c.inst.map(x => ({ ...x })), k = inst.findIndex(x => x.chq === q.id); if (k >= 0) { inst[k].s = 'paid'; inst[k].pd = o.date; inst[k].pm = 'cash'; inst[k].chqBack = q.no; } const { id: ci, by: _c, at: _e, ...cd } = c; await save('contracts', ci, { ...cd, inst }, 'cheque-cashpaid'); } }
      await save('txns', uid('t'), { date: o.date, dir: 'in', cat: q.dir === 'in' ? 'sales' : 'other', amount: +o.amount, acc: o.acc, pid: q.pid || '', party: q.party || '', method: 'cash', doc: o.doc || '', note: `${L('بدل شيك مسحوب رقم', 'In place of withdrawn cheque')} ${q.no || ''}${o.note ? ' — ' + o.note : ''}`, st: 'draft', contract: q.contract, inst: q.inst });
      dlg().close(); toast(L('اتسجل ✓ — سند القبض النقدي في الاعتمادات', 'Recorded ✓')); render();
    });
};
// cheque register: filters + «paid in cash» for received cheques not collected yet
VIEWS.treasury.chq = function () {
  const f = Q.qf || {}, NEXT = { in: { portfolio: ['deposited', 'cashpaid'], deposited: ['collected', 'bounced', 'cashpaid'], bounced: ['deposited', 'cashpaid'] }, out: { issued: ['cashed', 'cashout', 'bounced'], bounced: ['issued', 'cashout', 'void'] } };
  let qs = list('cheques').sort((a, b) => (a.due || '').localeCompare(b.due || ''));
  if (f.pid) qs = qs.filter(q => q.pid === f.pid); if (f.dir) qs = qs.filter(q => q.dir === f.dir); if (f.st) qs = qs.filter(q => q.status === f.st);
  if (f.from) qs = qs.filter(q => (q.due || '') >= f.from); if (f.to) qs = qs.filter(q => (q.due || '') <= f.to);
  const qq = nS(f.q || ''); if (qq) qs = qs.filter(q => nS(`${q.no} ${q.party} ${q.bank}`).includes(qq));
  const bar = `<div class="bar" style="flex-wrap:wrap"><input class="search" placeholder="${L('بحث برقم الشيك أو الطرف', 'Search no. or party')}" data-inp="qfq" value="${esc(f.q || '')}"><select style="max-width:200px" data-chg="qfPid"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(f.pid)}</select>
    <select style="max-width:140px" data-chg="qfDir">${opt([['', L('وارد وصادر', 'In & out')], ['in', L('وارد', 'In')], ['out', L('صادر', 'Out')]], f.dir)}</select><select style="max-width:190px" data-chg="qfSt"><option value="">${L('كل الحالات', 'Any status')}</option>${optMap(CHQ_ST, f.st)}</select>
    <label class="f" style="max-width:150px">${L('استحقاق من', 'Due from')}<input type="date" value="${esc(f.from || '')}" data-chg="qfFrom"></label><label class="f" style="max-width:150px">${L('إلى', 'To')}<input type="date" value="${esc(f.to || '')}" data-chg="qfTo"></label></div>`;
  return bar + (qs.length ? table([{ h: L('الاتجاه', 'Direction') }, { h: L('رقم الشيك', 'No.') }, { h: L('البنك', 'Bank') }, { h: L('الطرف', 'Party') }, { h: L('المشروع', 'Project') }, { h: L('الاستحقاق', 'Due') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الحالة', 'Status') }, { h: '' }],
    qs.map(q => `<tr>${td(q.dir === 'in' ? L('وارد', 'In') : L('صادر', 'Out'))}${td(`<span class="num">${esc(q.no || '')}</span>`)}${td(esc(q.bank || ''))}${td(esc(q.party || ''))}${td(esc(q.pid || ''))}${td(D(q.due))}${td(M(q.amount), 1)}${td(pill(CHQ_ST, q.status) + (typeof chqLast === 'function' ? chqLast(q) : ''))}
      ${td(((NEXT[q.dir] || {})[q.status] || []).map(s => `<button class="btn sm ${s === 'cashpaid' ? 'ghost' : ''}" data-act="chqMove" data-id="${esc(q.id)}" data-s="${s}" ${CAN.write ? '' : 'disabled'}>${typeof chqBtnLab === 'function' ? chqBtnLab(q, s) : lab(CHQ_ST, s)}</button>`).join(' ') + (typeof chqPrintBtn === 'function' ? chqPrintBtn(q) : '') + (typeof chqCanEdit === 'function' && chqCanEdit(q) ? ` <button class="btn sm ghost" data-act="chqEdit" data-id="${esc(q.id)}">${L('تعديل', 'Edit')}</button>` : ''))}</tr>`),
    `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td('')}${td('')}${td('')}${td(M(sum(qs, q => +q.amount)), 1)}${td('')}${td('')}`, 'stack')
    : empty(L('مفيش شيكات بالفلاتر دي. الشيكات بتتضاف تلقائياً عند تحصيل قسط بشيك أو صرف دفعة بشيك.', 'No cheques match.')));
};
ACT.qfq = null; ['qfPid', 'qfDir', 'qfSt', 'qfFrom', 'qfTo'].forEach(k => ACT[k] = el => { Q.qf = { ...(Q.qf || {}), [k.slice(2).toLowerCase()]: el.value }; render(); });
document.addEventListener('input', e => { if (e.target?.dataset?.inp === 'qfq') { Q.qf = { ...(Q.qf || {}), q: e.target.value }; } });
// fees on the account card
{ const base = ACT.editAcc; ACT.editAcc = el => {
  base(el); const a = get('accounts', el.dataset.id) || {}, F = a.fees || {}, g = dlg().querySelector('.fg'); if (!g) return;
  const n = (k, lab) => fld('fee_' + k, lab, F[k] ?? '', 'number');
  g.insertAdjacentHTML('beforeend', `<h3 style="grid-column:1/-1;margin:10px 0 0">${L('المصروفات البنكية (للبنوك بس — سيبها فاضية لو مفيش)', 'Bank charges (banks only)')}</h3>
    ${n('chqInFix', L('تحصيل شيك: مبلغ ثابت', 'Cheque clearing: fixed'))}${n('chqInPct', L('تحصيل شيك: نسبة %', 'Cheque clearing: %'))}${n('chqInMin', L('تحصيل شيك: حد أدنى', 'min'))}${n('chqInMax', L('تحصيل شيك: حد أقصى', 'max'))}
    ${n('trInFix', L('تحويل وارد: مبلغ ثابت', 'Incoming transfer: fixed'))}${n('trInPct', L('تحويل وارد: نسبة %', 'Incoming transfer: %'))}
    ${n('trOutFix', L('تحويل صادر: مبلغ ثابت', 'Outgoing transfer: fixed'))}${n('trOutPct', L('تحويل صادر: نسبة %', 'Outgoing transfer: %'))}${n('trOutMin', L('تحويل صادر: حد أدنى', 'min'))}${n('trOutMax', L('تحويل صادر: حد أقصى', 'max'))}`);
  const ok = dlg().querySelector('[data-ok]'); if (!ok) return;
  ok.onclick = async () => { const o = readForm(dlg().querySelector('form')); if (!o.name) return; const fees = {}; Object.keys(o).filter(k => k.startsWith('fee_')).forEach(k => { if (o[k] !== '' && o[k] != null && +o[k]) fees[k.slice(4)] = +o[k]; delete o[k]; }); const { id: _i, by: _b, at: _at, ...keep } = a; if (await save('accounts', a.id || uid('acc'), { ...keep, ...o, fees })) dlg().close(); };
}; }
/* ---------- bank reconciliation ---------- */
const BR = { rows: null, file: '', map: {} };
const BR_F = { dc: ['مدين/دائن', 'مدين / دائن', 'دائن/مدين', 'نوع الحركه', 'dr/cr', 'cr/dr', 'debit/credit', 'd/c'], date: ['تاريخ الحركه', 'تاريخ القيد', 'تاريخ', 'التاريخ', 'value date', 'posting date', 'transaction date', 'date'], desc: ['البيان', 'وصف الحركه', 'الوصف', 'وصف', 'التفاصيل', 'الشرح', 'description', 'narrative', 'details', 'particulars'], ref: ['رقم الشيك', 'المرجع', 'مرجع', 'reference', 'ref', 'cheque', 'check'], debit: ['مدين', 'سحب', 'مسحوبات', 'خصم', 'منصرف', 'debit', 'withdrawal', 'withdrawals', 'dr'], credit: ['دائن', 'ايداع', 'إيداع', 'ايداعات', 'اضافه', 'وارد', 'credit', 'deposit', 'deposits', 'cr'], amount: ['المبلغ', 'القيمه', 'amount'], balance: ['الرصيد', 'balance'] };
const BR_MON = [['ينا', 'jan'], ['فبر', 'feb'], ['مار', 'mar'], ['ابر', 'apr'], ['ماي', 'may'], ['يون', 'jun'], ['يول', 'jul'], ['اغس', 'aug'], ['سبت', 'sep'], ['اكت', 'oct'], ['نوف', 'nov'], ['ديس', 'dec']];
const bMonDate = v => { const m = normA(AR_DIG(String(v || ''))).match(/^(\d{1,2})\s*([^\d\s]+)\s*(\d{4})/); if (!m) return null; const k = BR_MON.findIndex(([a, e]) => m[2].startsWith(a) || m[2].startsWith(e)); return k < 0 ? null : `${m[3]}-${pad(k + 1)}-${pad(m[1])}`; };
const bDate = v => { const d = pDate(v) || bMonDate(v); if (d) return d; const t = Date.parse(String(v || '')); return isNaN(t) ? null : iso(new Date(t)); };
ACT.brFile = async el => {
  const file = el.files?.[0]; if (!file) return;
  await loadXLSX(); let wb;
  try { const buf = await file.arrayBuffer(); wb = /\.(csv|txt|tsv)$/i.test(file.name) ? XLSX.read(new TextDecoder('utf-8').decode(buf), { type: 'string', raw: true }) : XLSX.read(buf, { type: 'array', cellDates: false }); } catch (e) { return toast(L('الملف مش مقروء', 'Could not read the file')); }
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  let hi = -1, best = 0;
  aoa.slice(0, 40).forEach((r, i) => { const n = r.filter(c => Object.values(BR_F).some(sy => sy.some(s => normA(c) === normA(s) || (normA(s).length > 3 && normA(c).includes(normA(s)))))).length; if (n > best) { best = n; hi = i; } });
  if (hi < 0 || best < 2) return toast(L('مش لاقي صف العناوين (التاريخ / مدين / دائن) في الملف', 'Header row not found'));
  const H = aoa[hi].map(normA), map = {};
  for (const [k, sy] of Object.entries(BR_F)) { let bi = -1, bs = 0; H.forEach((h, i) => { if (Object.values(map).includes(i)) return; sy.forEach(s => { const n = normA(s); const sc = h === n ? 3 : n.length > 1 && h.includes(n) ? 2 : 0; if (sc > bs) { bs = sc; bi = i; } }); }); if (bi >= 0) map[k] = bi; }
  BR.head = aoa[hi]; BR.map = map; BR.file = file.name;
  const raw = [], need = aoa[hi].filter(c => String(c).trim()).length;
  for (const r0 of aoa.slice(hi + 1)) {
    const r = r0.slice(); while (r.length && String(r[r.length - 1]).trim() === '') r.pop();
    const prev = raw[raw.length - 1];
    if (prev && prev._short && !bDate(r[map.date])) { const j = prev.slice(0, -1).concat([String(prev[prev.length - 1]) + ' ' + String(r[0] || '')], r.slice(1)); j._short = j.filter(c => String(c).trim()).length < need - 1; raw[raw.length - 1] = j; continue; }
    r._short = r.length > 0 && r.length < need - 1 && !!bDate(r[map.date]); raw.push(r);
  }
  BR.raw = raw; brParse(); render();
};
function brParse() {
  const m = BR.map, g = (r, k) => m[k] == null ? '' : r[m[k]];
  BR.rows = (BR.raw || []).map((r, i) => {
    const date = bDate(g(r, 'date')); if (!date) return null;
    let cr = pNum(g(r, 'credit')) || 0, dr = pNum(g(r, 'debit')) || 0;
    if (!cr && !dr && m.amount != null) { const a = pNum(g(r, 'amount')) || 0, dc = normA(g(r, 'dc'));
      if (dc && /^(دائن|cr|credit|c)(\s|$)/.test(dc)) cr = Math.abs(a); else if (dc && /^(مدين|dr|debit|d)(\s|$)/.test(dc)) dr = Math.abs(a); else if (a > 0) cr = a; else dr = -a; }
    cr = Math.abs(cr); dr = Math.abs(dr); if (!cr && !dr) return null;
    return { i, date, desc: String(g(r, 'desc') || ''), ref: String(g(r, 'ref') || ''), dir: cr ? 'in' : 'out', amount: cr || dr, bal: pNum(g(r, 'balance')) };
  }).filter(Boolean);
  if (BR.rows.length > 1 && BR.rows[0].date > BR.rows[BR.rows.length - 1].date) BR.rows.reverse();   // كشف الأهلي: الأحدث فوق
}
ACT.brMap = el => { BR.map[el.dataset.k] = el.value === '' ? undefined : +el.value; brParse(); render(); };
['brAcc', 'brFrom', 'brTo', 'brTol'].forEach(k => ACT[k] = el => { Q[k] = el.value; render(); });
ACT.brClear = () => { BR.rows = null; BR.raw = null; BR.file = ''; render(); };
function brMatch(acc, from, to, tol) {
  const sys = list('txns').filter(t => t.acc === acc && t.st !== 'cancelled' && t.st !== 'rejected' && t.date >= addD(from, -tol) && t.date <= addD(to, tol));
  const bank = (BR.rows || []).filter(r => r.date >= from && r.date <= to), used = new Set(), pairs = [];
  const digits = s => (String(s || '').match(/\d{4,}/g) || []);
  // pass 1: same amount + direction + cheque/ref number in the description; pass 2: same amount + direction, closest date within tolerance
  for (const pass of [1, 2]) for (const b of bank) {
    if (b.m) continue;
    const cands = sys.filter(t => !used.has(t.id) && t.dir === b.dir && Math.abs(+t.amount - b.amount) < 0.01 && Math.abs(pvDays(t.date, b.date)) <= tol);
    let t = null;
    if (pass === 1) { const ds = new Set([...digits(b.desc), ...digits(b.ref)]); t = cands.find(x => [x.chequeNo, x.doc, x.sn].some(v => v && ds.has(String(v).replace(/\D/g, '')))); }
    else t = cands.sort((a, c) => Math.abs(pvDays(a.date, b.date)) - Math.abs(pvDays(c.date, b.date)))[0];
    if (t) { used.add(t.id); b.m = t.id; pairs.push({ b, t }); }
  }
  bank.forEach(b => { if (!pairs.some(p => p.b === b)) delete b.m; });
  const onlyBank = bank.filter(b => !b.m), onlySys = sys.filter(t => !used.has(t.id) && t.date >= from && t.date <= to);
  return { bank, sys, pairs, onlyBank, onlySys };
}
VIEWS.treasury.rec = function () {
  const banks = list('accounts').filter(a => a.type !== 'cash'), acc = Q.brAcc && get('accounts', Q.brAcc) ? Q.brAcc : banks[0]?.id || '';
  const from = Q.brFrom || TODAY.slice(0, 8) + '01', to = Q.brTo || TODAY, tol = +(Q.brTol ?? 5);
  const top = `<div class="card"><p class="sub">${L('نزّل كشف الحساب من البنك (Excel أو CSV) للفترة، واختار الحساب اللي على السيستم. النظام بيطابق كل حركة بالمبلغ والاتجاه والتاريخ (وبرقم الشيك لو موجود في البيان)، ويطلعلك الفرق: حركات في البنك مش على السيستم، وحركات على السيستم لسه ما نزلتش في البنك.', 'Upload the bank statement and compare it with the system account.')}</p>
    <div class="bar" style="flex-wrap:wrap;gap:8px"><label class="f" style="max-width:240px">${L('الحساب على السيستم', 'System account')}<select data-chg="brAcc">${opt(banks.map(a => [a.id, a.name]), acc)}</select></label>
      <label class="f" style="max-width:160px">${L('من', 'From')}<input type="date" value="${esc(from)}" data-chg="brFrom"></label><label class="f" style="max-width:160px">${L('إلى', 'To')}<input type="date" value="${esc(to)}" data-chg="brTo"></label>
      <label class="f" style="max-width:150px">${L('سماح التاريخ (أيام)', 'Date tolerance (days)')}<input type="number" min="0" value="${esc(tol)}" data-chg="brTol"></label>
      <label class="f" style="max-width:320px">${L('كشف البنك', 'Bank statement')}<input type="file" accept=".xlsx,.xls,.csv,.txt" data-file="br"></label>${BR.file ? `<span class="pill">${esc(BR.file)} · ${N((BR.rows || []).length)} ${L('حركة', 'lines')}</span> <button class="btn sm ghost" data-act="brClear">${L('ملف تاني', 'Another file')}</button>` : ''}</div>
    ${BR.head ? `<details><summary>${L('الأعمدة اللي اتقرت من الملف (غيّرها لو غلط)', 'Columns detected (change if wrong)')}</summary><div class="fg">${Object.keys(BR_F).map(k => `<label class="f">${{ dc: L('عمود مدين/دائن (لو المبلغ في عمود واحد)', 'Dr/Cr column'), date: L('التاريخ', 'Date'), desc: L('البيان', 'Description'), ref: L('المرجع / رقم الشيك', 'Reference'), debit: L('مدين (سحب)', 'Debit'), credit: L('دائن (إيداع)', 'Credit'), amount: L('مبلغ بإشارة (لو مفيش مدين/دائن)', 'Signed amount'), balance: L('الرصيد', 'Balance') }[k]}<select data-chg="brMap" data-k="${k}"><option value="">—</option>${BR.head.map((h, i) => `<option value="${i}" ${BR.map[k] === i ? 'selected' : ''}>${esc(h || L('عمود', 'col') + ' ' + (i + 1))}</option>`).join('')}</select></label>`).join('')}</div></details>` : ''}</div>`;
  if (!acc) return top + empty(L('ضيف حساب البنك الأول من «الخزائن والبنوك»', 'Add the bank account first'));
  const a = get('accounts', acc), all = list('txns').filter(t => t.acc === acc && t.st !== 'cancelled' && t.st !== 'rejected');
  const bal = d => (+a.opening || 0) + sum(all.filter(t => t.date <= d), t => (t.dir === 'in' ? 1 : -1) * t.amount);
  const sysOpen = bal(addD(from, -1)), sysIn = sum(all.filter(t => t.date >= from && t.date <= to && t.dir === 'in'), t => +t.amount), sysOut = sum(all.filter(t => t.date >= from && t.date <= to && t.dir === 'out'), t => +t.amount), sysClose = sysOpen + sysIn - sysOut;
  if (!BR.rows) return top + `<div class="kpis">${kpi(L('رصيد السيستم أول المدة', 'System opening'), M(sysOpen))}${kpi(L('إيداعات', 'In'), M(sysIn))}${kpi(L('مسحوبات', 'Out'), M(sysOut))}${kpi(L('رصيد السيستم آخر المدة', 'System closing'), M(sysClose), a.name, true)}</div>` + empty(L('ارفع كشف البنك عشان تبدأ المطابقة', 'Upload the statement to start'));
  const R = brMatch(acc, from, to, tol), bIn = sum(R.bank.filter(b => b.dir === 'in'), b => b.amount), bOut = sum(R.bank.filter(b => b.dir === 'out'), b => b.amount);
  const withBal = R.bank.filter(b => b.bal != null), bClose = withBal.length ? withBal[withBal.length - 1].bal : null, bOpen = withBal.length ? withBal[0].bal - (withBal[0].dir === 'in' ? 1 : -1) * withBal[0].amount : null;
  const diff = bClose == null ? null : bClose - sysClose;
  const oB = R.onlyBank, oS = R.onlySys, sgn = x => (x.dir === 'in' ? 1 : -1) * x.amount;
  const bankRow = b => `<tr>${td(D(b.date))}${td(esc(b.desc))}${td(`<span class="num">${esc(b.ref)}</span>`)}${td(b.dir === 'in' ? M(b.amount) : '', 1)}${td(b.dir === 'out' ? M(b.amount) : '', 1)}${td(CAN.write ? `<button class="btn sm" data-act="brAdd" data-i="${b.i}">${L('سجّل سند', 'Record voucher')}</button>` : '')}</tr>`;
  const sysRow = t => `<tr>${td(D(t.date))}${td(`${cat(t.cat)}${t.sub ? ' · ' + esc(t.sub) : ''} — ${esc(t.party || '')}`)}${td(`<span class="num">${esc(t.chequeNo || t.sn || t.doc || '')}</span>`)}${td(t.dir === 'in' ? M(t.amount) : '', 1)}${td(t.dir === 'out' ? M(t.amount) : '', 1)}${td(stPill(t.st, t))}</tr>`;
  const H6 = [{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Description') }, { h: L('المرجع', 'Ref') }, { h: L('إيداع', 'In'), n: 1 }, { h: L('سحب', 'Out'), n: 1 }, { h: '' }];
  return top + `<div class="kpis">${kpi(L('رصيد البنك آخر المدة', 'Bank closing'), bClose == null ? '—' : M(bClose), bOpen == null ? L('الكشف ما فيهوش عمود رصيد', 'No balance column') : `${L('أول المدة', 'opening')} ${M(bOpen)}`)}${kpi(L('رصيد السيستم آخر المدة', 'System closing'), M(sysClose), `${L('أول المدة', 'opening')} ${M(sysOpen)}`)}${kpi(L('الفرق (البنك − السيستم)', 'Difference (bank − system)'), diff == null ? '—' : `<span class="${Math.abs(diff) > 0.5 ? 'bad' : ''}">${M(diff)}</span>`, diff == null ? '' : Math.abs(diff) < 0.5 ? L('متطابق ✓', 'Reconciled ✓') : diff > 0 ? L('زيادة في البنك عن السيستم', 'Bank higher than system') : L('عجز في البنك عن السيستم', 'Bank lower than system'), true)}${kpi(L('حركات متطابقة', 'Matched'), `${N(R.pairs.length)} / ${N(R.bank.length)}`, `${L('إيداعات البنك', 'bank in')} ${M(bIn)} · ${L('مسحوبات', 'out')} ${M(bOut)}`)}</div>
    <div class="card"><h2>${L('تسوية الفرق', 'Explaining the difference')}</h2>${table([{ h: '' }, { h: L('المبلغ', 'Amount'), n: 1 }], [
      `<tr>${td(L('رصيد السيستم آخر المدة', 'System closing'))}${td(M(sysClose), 1)}</tr>`,
      `<tr>${td(L('+ إيداعات في البنك مش متسجلة على السيستم', '+ Bank deposits not in the system'))}${td(M(sum(oB.filter(b => b.dir === 'in'), b => b.amount)), 1)}</tr>`,
      `<tr>${td(L('− مسحوبات / مصروفات في البنك مش متسجلة (عمولات، مصاريف…)', '− Bank withdrawals / charges not in the system'))}${td(M(sum(oB.filter(b => b.dir === 'out'), b => b.amount)), 1)}</tr>`,
      `<tr>${td(L('− قبض على السيستم لسه ما نزلش البنك (شيكات تحت التحصيل…)', '− System receipts not yet in the bank'))}${td(M(sum(oS.filter(t => t.dir === 'in'), t => +t.amount)), 1)}</tr>`,
      `<tr>${td(L('+ صرف على السيستم لسه ما اتخصمش من البنك (شيكات صادرة…)', '+ System payments not yet in the bank'))}${td(M(sum(oS.filter(t => t.dir === 'out'), t => +t.amount)), 1)}</tr>`,
      `<tr>${td(`<b>${L('الرصيد المتوقع في البنك', 'Expected bank balance')}</b>`)}${td(`<b>${M(sysClose + sum(oB, sgn) - sum(oS, sgn))}</b>`, 1)}</tr>`,
      ...(bClose != null ? [`<tr>${td(`<b>${L('فرق غير مفسَّر', 'Unexplained difference')}</b>`)}${td(`<b class="${Math.abs(bClose - (sysClose + sum(oB, sgn) - sum(oS, sgn))) > 0.5 ? 'bad' : ''}">${M(bClose - (sysClose + sum(oB, sgn) - sum(oS, sgn)))}</b>`, 1)}</tr>`] : [])], '', 'stack')}
      <p class="note">${L('الفرق غير المفسَّر لو مش صفر: غالباً رصيد افتتاحي ناقص على السيستم، أو حركة قبل بداية الفترة، أو مبلغ اتسجل بقيمة مختلفة.', 'A non-zero unexplained difference usually means a missing opening balance or a different amount.')}</p></div>
    <div class="card"><h2>${L('في البنك ومش على السيستم', 'In the bank, not in the system')} <span class="note">(${N(oB.length)})</span></h2>${oB.length ? table(H6, oB.map(bankRow), '', 'stack') : empty(L('مفيش ✓', 'None ✓'))}</div>
    <div class="card"><h2>${L('على السيستم ومش في البنك', 'In the system, not in the bank')} <span class="note">(${N(oS.length)})</span></h2>${oS.length ? table([...H6.slice(0, 5), { h: L('الحالة', 'Status') }], oS.map(sysRow), '', 'stack') : empty(L('مفيش ✓', 'None ✓'))}</div>
    <details class="card"><summary><b>${L('الحركات المتطابقة', 'Matched')}</b> (${N(R.pairs.length)})</summary>${table([{ h: L('تاريخ البنك', 'Bank date') }, { h: L('بيان البنك', 'Bank description') }, { h: L('تاريخ السيستم', 'System date') }, { h: L('السند', 'Voucher') }, { h: L('المبلغ', 'Amount'), n: 1 }], R.pairs.map(({ b, t }) => `<tr>${td(D(b.date))}${td(esc(b.desc))}${td(D(t.date) + (t.date !== b.date ? ` <span class="pill warn">${pvDays(t.date, b.date) > 0 ? '+' : ''}${pvDays(t.date, b.date)}</span>` : ''))}${td(`${esc(t.sn || t.doc || '')} · ${esc(t.party || '')}`)}${td(`${b.dir === 'in' ? '+' : '−'}${M(b.amount)}`, 1)}</tr>`), '', 'stack')}</details>`;
};
ACT.brAdd = el => {
  const b = (BR.rows || []).find(r => r.i === +el.dataset.i); if (!b) return;
  const acc = Q.brAcc || list('accounts').find(a => a.type === 'bank')?.id, fee = /عمول|مصاري|مصروف|رسوم|fee|charge|commission|ضريب|دمغ/i.test(b.desc);
  modal(b.dir === 'in' ? L('سند قبض من كشف البنك', 'Receipt from statement') : L('سند صرف من كشف البنك', 'Payment from statement'), `<p class="sub">${D(b.date)} · ${esc(b.desc)} · <b>${M(b.amount)}</b></p><div class="fg">
    ${fld('cat', L('البند', 'Item'), optMap(CATS, b.dir === 'in' ? 'other' : 'admin'), 'select')}${fld('sub', L('البند الفرعي', 'Sub-item'), fee && b.dir === 'out' ? L('مصروفات بنكية', 'Bank charges') : '')}
    ${fld('pid', L('المشروع / مركز التكلفة', 'Project'), projOpts(), 'select')}${fld('party', L('الطرف', 'Party'), fee ? get('accounts', acc)?.name || '' : '')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ كمسودة', 'Save as draft')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      if (await save('txns', uid('t'), { dir: b.dir, cat: o.cat, sub: o.sub || '', ...(/مصروفات بنكية/.test(o.sub || '') ? { coa: '4304', fee: 'stmt' } : {}), amount: b.amount, date: b.date, acc, pid: o.pid || '', party: o.party || '', method: 'transfer', nofee: 1, doc: b.ref || '', note: `${L('من كشف البنك', 'From bank statement')}: ${b.desc}`, st: 'draft' }, 'bank-rec')) { dlg().close(); toast(L('اتسجل كمسودة ✓', 'Saved ✓')); render(); }
    });
};
document.addEventListener('change', e => { if (e.target?.dataset?.file === 'br') ACT.brFile(e.target); });
