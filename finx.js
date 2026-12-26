'use strict';
/* ================= إدارة الشهادات والتسهيلات الائتمانية =================
   collection 'finx' — three kinds, every rate is set per item (and can change from a date):
   • cert : bank certificate — its own account (type 'cert', an asset). Interest = amount × rate ÷ 365 per day from the start
            date until maturity, credited to the linked current account.
   • iacc : interest-bearing current account (an existing bank account) — interest = end-of-day balance × rate ÷ 365.
   • fac  : overdraft facility secured by certificates — its own account (type 'od', balance goes negative when drawn).
            Limit = certificates × % (e.g. 90%). Debit interest = amount actually drawn at end of day × rate ÷ 365 (never on the
            unused limit), plus fixed / % fees every quarter, month or year.
   Interest accrues daily and is posted monthly (or daily) as DRAFT vouchers to match with the bank statement, then approved:
   income → «أخرى · فوائد بنكية دائنة» on the current account; cost → «قروض والتزامات · فوائد / مصروفات بنكية» on the facility account. */
ACC_T.cert = ['شهادة / وديعة بنكية', 'Bank certificate'];
ACC_T.od = ['جاري مدين (تسهيل)', 'Overdraft facility'];
const FX_K = { cert: ['شهادة', 'Certificate'], iacc: ['حساب جاري بعائد', 'Interest account'], fac: ['تسهيل جاري مدين', 'Overdraft facility'] };
const FX_FREQ = { monthly: ['شهري', 'Monthly'], daily: ['يومي', 'Daily'] };
const FX_EVERY = { q: ['كل 3 شهور', 'Quarterly'], m: ['شهري', 'Monthly'], y: ['سنوي', 'Yearly'] };
const FX = { tab: 'sum', item: '', ym: TODAY.slice(0, 7) };
const fxCan = () => CAN.owner || (typeof canFin === 'function' && canFin());
const fxItems = k => list('finx').filter(x => (!k || x.kind === k) && (!x.acc || get('accounts', x.acc) || !Object.keys(S.accounts || {}).includes(x.acc)));
const fxAdd = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const fxMonthEnd = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const fxRate = (x, d) => { const rs = [...(x.rates || [])].sort((a, b) => String(a.from).localeCompare(String(b.from))); let r = +x.rate || 0; rs.forEach(z => { if (z.from <= d) r = +z.rate || 0; }); return r; };
// end-of-day balance of an account, from posted vouchers
const fxBalFn = accId => { const a = get('accounts', accId) || S.accounts?.[accId]; if (!a) return () => 0;
  const tx = Object.values(S.txns || {}).filter(t => t.acc === accId && posted(t)).map(t => [t.date, (t.dir === 'in' ? 1 : -1) * (+t.amount || 0)]).sort((p, q) => String(p[0]).localeCompare(String(q[0])));
  const ds = [], cum = []; let c = +a.opening || 0; tx.forEach(([d, v]) => { c += v; if (ds[ds.length - 1] === d) cum[cum.length - 1] = c; else { ds.push(d); cum.push(c); } });
  return d => { let lo = 0, hi = ds.length - 1, r = +a.opening || 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (ds[m] <= d) { r = cum[m]; lo = m + 1; } else hi = m - 1; } return r; }; };
// day-by-day interest of one item between two dates (inclusive)
function fxDays(x, from, to) {
  const out = []; if (!from || !to || from > to) return out;
  let s = from, e = to;
  if (x.kind === 'cert') { if (x.start > s) s = x.start; const last = fxAdd(x.maturity || '9999-12-31', -1); if (last < e) e = last; if (x.closed && x.closed <= e) e = fxAdd(x.closed, -1); }
  else if (x.from && x.from > s) s = x.from;
  const bal = x.kind === 'cert' ? null : fxBalFn(x.acc);
  for (let d = s; d <= e; d = fxAdd(d, 1)) {
    const r = fxRate(x, d); let base;
    if (x.kind === 'cert') base = +x.amount || 0; else if (x.kind === 'iacc') base = Math.max(0, bal(d)); else base = Math.max(0, -bal(d));
    out.push({ d, base, rate: r, int: base * r / 100 / 365 });
  }
  return out;
}
const fxSum = ds => Math.round(ds.reduce((s, z) => s + z.int, 0) * 100) / 100;
const fxPostedTx = id => Object.entries(S.txns || {}).map(([tid, t]) => ({ id: tid, ...t })).filter(t => t.fx === id && t.st !== 'cancelled' && t.st !== 'rejected');
const fxCostTx = id => fxPostedTx(id).filter(t => ['int', 'fee', 'pen'].includes(t.fxk));
const fxLastPosted = x => { const ps = fxPostedTx(x.id).filter(t => t.fxk === 'int').map(t => t.fxTo).filter(Boolean).sort(); return ps[ps.length - 1] || ''; };
const fxStart = x => x.kind === 'cert' ? x.start : (x.from || TODAY);
// periods not posted yet, up to yesterday (monthly: whole months only)
function fxDue(x) {
  const yest = fxAdd(TODAY, -1), last = fxLastPosted(x); let s = last ? fxAdd(last, 1) : fxStart(x); const out = [];
  if (!s) return out;
  if ((x.freq || 'monthly') === 'daily') { for (let d = s; d <= yest; d = fxAdd(d, 1)) { const a = fxSum(fxDays(x, d, d)); if (a > 0) out.push({ from: d, to: d, amount: a }); } return out; }
  while (s <= yest) { const e = fxMonthEnd(s.slice(0, 7)); if (e > yest) { if (x.kind === 'cert' && x.maturity && x.maturity <= TODAY && fxAdd(x.maturity, -1) <= yest) { /* matured mid-month: post the stub */ } else break; }
    const to = e > yest ? yest : e, a = fxSum(fxDays(x, s, to)); if (a > 0) out.push({ from: s, to, amount: a }); s = fxAdd(to, 1); }
  return out;
}
// fees (facility): every quarter / month / year, posted at the period end
function fxFeesDue(x) {
  if (x.kind !== 'fac' || !(x.fees || []).length) return [];
  const done = new Set(fxPostedTx(x.id).filter(t => t.fxk === 'fee').map(t => t.fxFee + '|' + t.fxTo)), out = [], yest = fxAdd(TODAY, -1), lim = fxLimit(x);
  (x.fees || []).forEach((f, i) => { const step = f.every === 'm' ? 1 : f.every === 'y' ? 12 : 3; let [y, m] = (x.from || TODAY).slice(0, 7).split('-').map(Number);
    for (let k = 0; k < 240; k++) { const ym = `${y}-${String(m).padStart(2, '0')}`; if (m % step === 0 || step === 1) { const e = fxMonthEnd(ym); if (e > yest) break;
        const amt = f.type === 'pct' ? Math.round(lim * (+f.value || 0)) / 100 : +f.value || 0; if (amt > 0 && !done.has(i + '|' + e) && e >= (x.from || '')) out.push({ fee: i, name: f.name, to: e, amount: amt }); }
      m++; if (m > 12) { m = 1; y++; } } });
  return out;
}
const fxLimit = x => x.limit > 0 ? +x.limit : Math.round(sum((x.certs || []).map(id => get('finx', id)).filter(Boolean), c => +c.amount || 0) * (+x.pct || 0)) / 100;
const fxDrawn = x => { const b = accBal(get('accounts', x.acc) || { id: x.acc, opening: 0 }); return Math.max(0, -b); };
const fxAccName = id => esc(get('accounts', id)?.name || '—');
const fxBank = x => x.kind === 'iacc' ? (get('accounts', x.acc)?.name || '') : x.bank || '';
// ---------- screen ----------
VIEWS.bankfin = { render() {
  if (!fxCan()) return empty(L('الشاشة دي للمالك والمدير المالي', 'Owner / finance only'));
  const tabs = [['sum', L('الملخص', 'Overview')], ['cert', L('الشهادات', 'Certificates')], ['iacc', L('حسابات بعائد', 'Interest accounts')], ['fac', L('التسهيلات (جاري مدين)', 'Overdrafts')], ['daily', L('كشف الفوائد اليومي', 'Daily interest')]];
  return `<div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${FX.tab === k}" data-act="fxTab" data-k="${k}">${t}</button>`).join('')}</div>` + (this[FX.tab] || this.sum).call(this);
},
sum() {
  const C = fxItems('cert').filter(x => !x.closed), I = fxItems('iacc'), F = fxItems('fac'), ms = TODAY.slice(0, 8) + '01', yest = fxAdd(TODAY, -1);
  const postedIn = sum(fxItems().filter(x => x.kind !== 'fac').flatMap(x => fxCostTx(x.id).filter(t => t.fxk === 'int')), t => +t.amount || 0);
  const postedOut = sum(fxItems('fac').flatMap(x => fxCostTx(x.id)), t => +t.amount || 0) + sum(fxItems('cert').flatMap(x => fxCostTx(x.id).filter(t => t.fxk === 'pen')), t => +t.amount || 0);
  const accIn = sum([...C, ...I].map(x => fxSum(fxDays(x, fxLastPosted(x) ? fxAdd(fxLastPosted(x), 1) : fxStart(x), yest))), v => v);
  const accOut = sum(F.map(x => fxSum(fxDays(x, fxLastPosted(x) ? fxAdd(fxLastPosted(x), 1) : fxStart(x), yest))), v => v);
  const lim = sum(F, fxLimit), drawn = sum(F, fxDrawn), net = postedIn + accIn - postedOut - accOut;
  const due = fxItems().map(x => ({ x, p: fxDue(x), f: fxFeesDue(x) })).filter(z => z.p.length || z.f.length);
  return `<div class="kpis">${kpi(L('صافي العائد / (تكلفة التمويل)', 'Net return / (cost)'), `<span class="${net < 0 ? 'bad' : ''}">${N(net)}</span>`, L('فوائد دائنة − فوائد ومصاريف التسهيل (المرحّل + المستحق لحد امبارح)', 'credit − debit interest & fees'), 1)}
    ${kpi(L('فوائد دائنة (شهادات + جاري)', 'Interest income'), M(postedIn + accIn), L(`مرحّل ${N(postedIn)} · مستحق ${N(accIn)}`, ''))}
    ${kpi(L('فوائد ومصاريف التسهيلات', 'Facility cost'), M(postedOut + accOut), L(`مرحّل ${N(postedOut)} · مستحق ${N(accOut)}`, ''))}
    ${kpi(L('السيولة المتاحة للسحب', 'Available to draw'), M(lim - drawn), L(`الحد ${N(lim)} − المسحوب ${N(drawn)}`, ''))}
    ${kpi(L('الشهادات القائمة', 'Active certificates'), M(sum(C, x => +x.amount || 0)), L(`${N(C.length)} شهادة`, ''))}</div>
    ${due.length ? `<div class="card"><h2>${L('فوائد ومصاريف مستحقة الترحيل', 'Interest & fees due to post')}</h2><p class="note">${L('فوايد ومصاريف التسهيلات بتتضاف لوحدها على مديونية الجاري المدين أول ما الشهر يخلص (معتمدة — زي كشف البنك)، والشهر اللي بعده بيتحسب على الإجمالي الجديد لو متسددتش. فوايد الشهادات والجاري بتتسجل «مسودة» تقارنها بكشف البنك (عشان لو البنك خصم ضريبة) وبعدين تعتمدها.', 'Facility interest is added automatically; income is posted as drafts.')}</p>
      ${table([{ h: L('البند', 'Item') }, { h: L('الفترات', 'Periods') }, { h: L('المبلغ', 'Amount'), n: 1 }], due.map(z => `<tr>${td(`<b>${esc(fxName(z.x))}</b><br><span class="note">${lab(FX_K, z.x.kind)}</span>`)}${td([...z.p.map(p => `${D(p.from)} → ${D(p.to)}`), ...z.f.map(f => `${esc(f.name)} ${D(f.to)}`)].slice(0, 4).join('<br>') + (z.p.length + z.f.length > 4 ? `<br>… +${z.p.length + z.f.length - 4}` : ''))}${td(M(sum(z.p, p => p.amount) + sum(z.f, f => f.amount)), 1)}</tr>`))}
      <div class="bar"><button class="btn pri" data-act="fxPost">${L('ترحيل المستحق', 'Post due items')}</button></div></div>` : `<div class="card"><p class="note">${L('مفيش فوائد مستحقة الترحيل — آخر شهر كامل اترحّل.', 'Nothing due.')}</p></div>`}
    ${F.length ? `<div class="card"><h2>${L('التسهيلات', 'Facilities')}</h2>${this.facTable(F)}</div>` : ''}
    <p class="note">${L('الفايدة بتتحسب يومياً: الشهادة = مبلغها × نسبتها ÷ 365 · الجاري بعائد = رصيد آخر اليوم × النسبة ÷ 365 · التسهيل = المسحوب فعلاً آخر اليوم × النسبة ÷ 365 (مش على الحد كله). كل نسبة خاصة بالشهادة / الحساب / التسهيل بتاعها، وتقدر تغيّرها من تاريخ معيّن.', 'Daily accrual; each item has its own rate.')}</p>`;
},
facTable(F) { return table([{ h: L('التسهيل', 'Facility') }, { h: L('الضمان', 'Secured by') }, { h: L('النسبة', 'Rate') }, { h: L('الحد', 'Limit'), n: 1 }, { h: L('المسحوب', 'Drawn'), n: 1 }, { h: L('المتاح', 'Available'), n: 1 }, { h: L('مستحق الشهر ده', 'Accrued this month'), n: 1 }, { h: '' }],
  F.map(x => { const lim = fxLimit(x), dr = fxDrawn(x), ac = fxSum(fxDays(x, TODAY.slice(0, 8) + '01', fxAdd(TODAY, -1)));
    return `<tr>${td(`<b>${esc(x.name || x.bank)}</b><br><span class="note">${fxAccName(x.acc)}</span>`)}${td((x.certs || []).map(id => esc(fxName(get('finx', id) || { id }))).join('<br>') + `<br><span class="note">${P(x.pct)}</span>`)}${td(P(fxRate(x, TODAY)))}${td(M(lim), 1)}${td(`<span class="num ${dr > lim ? 'bad' : ''}">${N(dr)}</span>`, 1)}${td(`<b class="num">${N(lim - dr)}</b>`, 1)}${td(M(ac), 1)}
      ${td(`<button class="btn sm" data-act="fxDraw" data-id="${esc(x.id)}">${L('سحب', 'Draw')}</button> <button class="btn sm" data-act="fxRepay" data-id="${esc(x.id)}">${L('سداد', 'Repay')}</button> <button class="btn sm ghost" data-act="fxEdit" data-id="${esc(x.id)}">${L('تعديل', 'Edit')}</button>`)}</tr>`; })); },
cert() {
  const xs = fxItems('cert').sort((a, b) => String(a.maturity).localeCompare(String(b.maturity)));
  return `<div class="bar"><span class="grow"></span><button class="btn pri" data-act="fxEdit" data-k="cert">${L('+ شهادة', '+ Certificate')}</button></div>
    <div class="card">${table([{ h: L('البنك / الرقم', 'Bank / no.') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('النسبة', 'Rate') }, { h: L('العائد', 'Payout') }, { h: L('الربط → الاستحقاق', 'Start → maturity') }, { h: L('باقي', 'Days left'), n: 1 }, { h: L('العائد اليومي', 'Per day'), n: 1 }, { h: L('بيتودّع في', 'Paid into') }, { h: '' }],
      xs.map(x => { const left = x.closed ? '—' : Math.max(0, daysBetween(TODAY, x.maturity)); return `<tr class="${x.closed ? 'mut' : ''}">${td(`<b>${esc(x.bank)}</b><br><span class="note">${esc(x.no || '')}${x.closed ? ' · ' + L('اتصرفت ', 'closed ') + esc(x.closed) : ''}</span>`)}${td(M(x.amount), 1)}${td(P(fxRate(x, TODAY)) + ((x.rates || []).length ? `<br><span class="note">${L('اتغيّرت', 'changed')}</span>` : ''))}${td(lab(FX_FREQ, x.freq || 'monthly'))}${td(`${D(x.start)} → ${D(x.maturity)}`)}${td(N(left), 1)}${td(M(Math.round((+x.amount || 0) * fxRate(x, TODAY) / 365) / 100), 1)}${td(fxAccName(x.payAcc))}
        ${td(`<button class="btn sm ghost" data-act="fxEdit" data-id="${esc(x.id)}">${L('تعديل', 'Edit')}</button>${x.closed ? '' : ` <button class="btn sm ghost" data-act="fxClose" data-id="${esc(x.id)}">${L('استحقاق / كسر', 'Close')}</button>`}`)}</tr>`; })) || empty(L('مفيش شهادات لسه', 'No certificates yet'))}</div>`;
},
iacc() {
  const xs = fxItems('iacc');
  return `<div class="bar"><span class="grow"></span><button class="btn pri" data-act="fxEdit" data-k="iacc">${L('+ حساب جاري بعائد', '+ Interest account')}</button></div>
    <div class="card">${table([{ h: L('الحساب', 'Account') }, { h: L('النسبة', 'Rate') }, { h: L('الترحيل', 'Posting') }, { h: L('الرصيد', 'Balance'), n: 1 }, { h: L('مستحق الشهر ده', 'Accrued this month'), n: 1 }, { h: '' }],
      xs.map(x => `<tr>${td(`<b>${fxAccName(x.acc)}</b><br><span class="note">${L('من', 'from')} ${D(x.from)}</span>`)}${td(P(fxRate(x, TODAY)))}${td(lab(FX_FREQ, x.freq || 'monthly'))}${td(M(accBal(get('accounts', x.acc) || { id: x.acc })), 1)}${td(M(fxSum(fxDays(x, TODAY.slice(0, 8) + '01', fxAdd(TODAY, -1)))), 1)}${td(`<button class="btn sm ghost" data-act="fxEdit" data-id="${esc(x.id)}">${L('تعديل', 'Edit')}</button>`)}</tr>`)) || empty(L('مفيش حسابات بعائد لسه', 'None yet'))}</div>`;
},
fac() {
  const F = fxItems('fac');
  return `<div class="bar"><span class="grow"></span><button class="btn pri" data-act="fxEdit" data-k="fac">${L('+ تسهيل جاري مدين', '+ Overdraft facility')}</button></div>
    <div class="card">${F.length ? this.facTable(F) : empty(L('مفيش تسهيلات لسه — اعمل الشهادة الأول وبعدين التسهيل بضمانها', 'Add a certificate first'))}
    <p class="note">${L('«سحب» = تحويل من حساب التسهيل لخزنة أو بنك. وتقدر كمان تصرف مباشرة من حساب التسهيل في أي سند صرف (مورد / مصروف مشروع) — الحساب اسمه «جاري مدين — …». «سداد» = تحويل لحساب التسهيل يقلّل المسحوب.', 'Draw = transfer out of the facility account; you can also pay from it in any payment voucher.')}</p></div>`;
},
daily() {
  const xs = fxItems(); if (!xs.length) return empty(L('مفيش بنود', 'Nothing yet'));
  const x = get('finx', FX.item) || xs[0], ym = FX.ym, s = ym + '-01', e0 = fxMonthEnd(ym), e = e0 > TODAY ? TODAY : e0, ds = fxDays(x, s, e);
  let cum = 0;
  return `<div class="bar"><select data-chg="fxItem" style="max-width:360px">${opt(xs.map(z => [z.id, `${L(...FX_K[z.kind])} — ${fxName(z)}`]), x.id)}</select><input type="month" value="${esc(ym)}" data-chg="fxYm" style="max-width:180px"><span class="grow"></span>${x.kind === 'cert' && x.maturity ? `<span class="pill">${L('باقي على الاستحقاق', 'Days to maturity')}: <b class="num">${N(Math.max(0, daysBetween(TODAY, x.maturity)))}</b></span>` : ''}</div>
    <div class="card">${table([{ h: L('اليوم', 'Day') }, { h: x.kind === 'fac' ? L('الرصيد المسحوب آخر اليوم', 'Drawn at end of day') : x.kind === 'iacc' ? L('رصيد آخر اليوم', 'End-of-day balance') : L('مبلغ الشهادة', 'Certificate amount'), n: 1 }, { h: L('النسبة', 'Rate') }, { h: L('فايدة اليوم', 'Interest'), n: 1 }, { h: L('التراكمي', 'Cumulative'), n: 1 }, ...(x.kind === 'cert' ? [{ h: L('باقي على الاستحقاق', 'Days left'), n: 1 }] : [])],
      ds.map(z => { cum += z.int; return `<tr>${td(D(z.d))}${td(M(z.base), 1)}${td(P(z.rate))}${td(`<span class="num">${nf2.format(z.int)}</span>`, 1)}${td(`<span class="num">${nf2.format(cum)}</span>`, 1)}${x.kind === 'cert' ? td(N(Math.max(0, daysBetween(z.d, x.maturity))), 1) : ''}</tr>`; }),
      `<td><b>${L('الإجمالي', 'Total')}</b></td><td></td><td></td><td class="n"><b class="num">${nf2.format(cum)}</b></td><td></td>${x.kind === 'cert' ? '<td></td>' : ''}`) || empty(L('مفيش أيام في الشهر ده', 'No days in this month'))}</div>`;
} };
const fxName = x => x.kind === 'cert' ? `${x.bank || ''} ${x.no ? '#' + x.no : ''} · ${N(x.amount)}` : x.kind === 'iacc' ? (get('accounts', x.acc)?.name || x.id) : (x.name || x.bank || x.id);
ACT.fxTab = el => { FX.tab = el.dataset.k; render(); };
ACT.fxItem = el => { FX.item = el.value; render(); };
ACT.fxYm = el => { FX.ym = el.value || TODAY.slice(0, 7); render(); };
// ---------- add / edit ----------
ACT.fxEdit = el => {
  if (!fxCan()) return toast(L('للمالك والمدير المالي', 'Owner / finance only'));
  const x0 = el.dataset.id ? get('finx', el.dataset.id) : { kind: el.dataset.k, freq: 'monthly', start: TODAY, from: TODAY, pct: 90 }, x = { ...x0 }, k = x.kind, isNew = !x0.id;
  const banks = opt([['', L('— اختر —', '—')], ...list('accounts').filter(a => a.type === 'bank').map(a => [a.id, a.name])], k === 'cert' ? x.payAcc : x.acc);
  const rateRows = () => (x.rates || []).map((r, i) => `<div style="display:flex;gap:6px;align-items:center;margin:4px 0"><span class="note">${L('من', 'from')}</span><input type="date" data-rf="${i}" value="${esc(r.from)}" style="max-width:170px"><input type="number" step="any" data-rr="${i}" value="${esc(r.rate)}" style="max-width:110px"><span>%</span><button type="button" class="btn sm ghost" data-rx="${i}">✕</button></div>`).join('');
  let body = '';
  if (k === 'cert') body = `${fld('bank', L('البنك', 'Bank'), x.bank, 'text', 'req')}${fld('no', L('رقم الشهادة', 'Certificate no.'), x.no)}${fld('amount', L('مبلغ الشهادة', 'Amount'), x.amount, 'number', 'req')}
    ${fld('rate', L('نسبة العائد السنوي % (للشهادة دي)', 'Annual rate % (this certificate)'), x.rate, 'number', 'req')}${fld('freq', L('دورية صرف العائد', 'Payout'), optMap(FX_FREQ, x.freq), 'select')}
    ${fld('start', L('تاريخ الربط', 'Start date'), x.start, 'date', 'req')}${fld('maturity', L('تاريخ الاستحقاق', 'Maturity'), x.maturity, 'date', 'req')}
    ${fld('payAcc', L('الحساب الجاري اللي العائد بينزل فيه', 'Current account receiving interest'), banks, 'select', 'wide')}
    ${isNew ? `${fld('fromAcc', L('اتربطت من حساب (هيتخصم منه المبلغ)', 'Funded from account'), opt([['', L('— الشهادة مربوطة قبل كده (رصيد افتتاحي، من غير حركة) —', '— existing certificate (opening balance) —')], ...list('accounts').filter(a => a.type === 'bank' || a.type === 'cash').map(a => [a.id, a.name])], ''), 'select', 'wide')}` : ''}`;
  else if (k === 'iacc') body = `${fld('acc', L('الحساب البنكي', 'Bank account'), banks, 'select', 'wide')}${fld('rate', L('نسبة العائد السنوي %', 'Annual rate %'), x.rate, 'number', 'req')}${fld('freq', L('إضافة العائد', 'Posting'), optMap(FX_FREQ, x.freq), 'select')}${fld('from', L('العائد يتحسب من تاريخ', 'From date'), x.from, 'date', 'req')}`;
  else { const certs = fxItems('cert').filter(c => !c.closed);
    body = `${fld('name', L('اسم التسهيل', 'Name'), x.name || '', 'text')}${fld('bank', L('البنك', 'Bank'), x.bank, 'text', 'req')}
      <div class="f wide"><span>${L('الشهادات الضامنة', 'Secured by certificates')}</span><div style="display:flex;flex-direction:column;gap:4px">${certs.map(c => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-cert="${esc(c.id)}" ${(x.certs || []).includes(c.id) ? 'checked' : ''} style="width:auto">${esc(fxName(c))}</label>`).join('') || `<span class="note">${L('مفيش شهادات — ضيف شهادة الأول', 'Add a certificate first')}</span>`}</div></div>
      ${fld('pct', L('الحد المسموح % من الشهادات', 'Limit % of certificates'), x.pct, 'number')}${fld('limit', L('أو الحد بالمبلغ (لو البنك حدده)', 'Or a fixed limit'), x.limit || '', 'number')}
      ${fld('rate', L('سعر الفائدة المدينة السنوي %', 'Debit rate %'), x.rate, 'number', 'req')}${fld('from', L('من تاريخ', 'From'), x.from, 'date', 'req')}
      ${isNew ? fld('drawn', L('المسحوب حالياً (لو التسهيل شغال قبل كده)', 'Already drawn (existing facility)'), '', 'number') : ''}
      <div class="f wide"><span>${L('مصاريف / دمغة دورية', 'Periodic fees / stamp duty')}</span><div id="fxFees">${(x.fees || []).map((f, i) => fxFeeRow(f, i)).join('')}</div><button type="button" class="btn sm" data-addfee>${L('+ مصروف', '+ Fee')}</button></div>`; }
  modal(isNew ? L(`إضافة ${FX_K[k][0]}`, `New ${FX_K[k][1]}`) : L(`تعديل ${FX_K[k][0]}`, `Edit ${FX_K[k][1]}`), `<div class="fg">${body}</div>
    ${!isNew ? `<div class="card" style="margin-top:8px"><b>${L('تغيير النسبة من تاريخ', 'Rate changes')}</b><p class="note">${L('لو البنك غيّر النسبة: ضيف التاريخ والنسبة الجديدة — الأيام اللي قبله بتفضل بالنسبة القديمة.', 'Earlier days keep the old rate.')}</p><div id="fxRates">${rateRows()}</div><button type="button" class="btn sm" data-addrate>${L('+ نسبة جديدة', '+ New rate')}</button></div>` : ''}`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      f.querySelector('[data-addrate]')?.addEventListener('click', () => { x.rates = [...(x.rates || []), { from: TODAY, rate: x.rate }]; f.querySelector('#fxRates').innerHTML = rateRows(); });
      f.querySelector('#fxRates')?.addEventListener('click', e => { const b = e.target.closest('[data-rx]'); if (b) { x.rates.splice(+b.dataset.rx, 1); f.querySelector('#fxRates').innerHTML = rateRows(); } });
      f.querySelector('[data-addfee]')?.addEventListener('click', () => f.querySelector('#fxFees').insertAdjacentHTML('beforeend', fxFeeRow({ name: L('دمغة نسبية', 'Stamp duty'), type: 'pct', value: '', every: 'q' }, f.querySelectorAll('.fxfee').length)));
      f.querySelector('#fxFees')?.addEventListener('click', e => { const b = e.target.closest('[data-fx]'); if (b) b.closest('.fxfee').remove(); });
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f.querySelector('#mf') || f); const d = { ...x, ...o, kind: k };
        delete d.id; delete d.by; delete d.at;
        if (!isNew) d.rates = [...f.querySelectorAll('[data-rf]')].map((r, i) => ({ from: r.value, rate: +f.querySelector(`[data-rr="${i}"]`)?.value || 0 })).filter(r => r.from);
        if (!(+d.rate > 0)) return toast(L('اكتب النسبة', 'Enter the rate'));
        if (k === 'cert') { if (!(+d.amount > 0) || !d.start || !d.maturity || d.maturity <= d.start) return toast(L('اتأكد من المبلغ والتواريخ', 'Check amount and dates')); if (!d.payAcc) return toast(L('اختار الحساب اللي العائد بينزل فيه', 'Choose the receiving account')); }
        if (k === 'iacc' && !d.acc) return toast(L('اختار الحساب', 'Choose the account'));
        if (k === 'fac') { d.certs = [...f.querySelectorAll('[data-cert]:checked')].map(c => c.dataset.cert); d.fees = [...f.querySelectorAll('.fxfee')].map(r => ({ name: r.querySelector('[data-fn]').value, type: r.querySelector('[data-ft]').value, value: +r.querySelector('[data-fv]').value || 0, every: r.querySelector('[data-fe]').value })).filter(z => z.value > 0); if (!d.certs.length && !(+d.limit > 0)) return toast(L('اختار الشهادة الضامنة أو اكتب الحد', 'Choose a certificate or a limit')); }
        const id = x0.id || uid('fx'), fromAcc = d.fromAcc, drawn = +d.drawn || 0; delete d.fromAcc; delete d.drawn;
        const co = accCo(get('accounts', k === 'cert' ? d.payAcc : d.acc) || get('accounts', fromAcc) || {});
        // its own account (certificate asset / overdraft)
        if (isNew && (k === 'cert' || k === 'fac')) { const aid = uid('a');
          const an = k === 'cert' ? L(`شهادة ${d.bank} ${d.no ? '#' + d.no : ''}`.trim(), `Certificate ${d.bank} ${d.no || ''}`) : L(`جاري مدين — ${d.name || d.bank}`, `Overdraft — ${d.name || d.bank}`);
          if (!(await save('accounts', aid, { name: an, type: k === 'cert' ? 'cert' : 'od', cur: 'EGP', co, opening: k === 'cert' ? (fromAcc ? 0 : +d.amount) : -drawn, fx: id }, 'fx-acc'))) return;
          d.acc = aid; }
        if (!(await save('finx', id, d, 'fx-save'))) return;
        if (isNew && k === 'cert' && fromAcc) { const A = get('accounts', fromAcc), B = get('accounts', d.acc), a = uid('t'), b = uid('t'), base = { date: d.start, cat: 'xfer', amount: +d.amount, method: 'transfer', st: 'draft', fx: id, fxk: 'open', note: L('ربط شهادة', 'Certificate purchase') };
          await save('txns', a, { ...base, dir: 'out', acc: fromAcc, party: B.name, sub: L('تحويل إلى ', 'Transfer to ') + B.name, pair: b }, 'fx-open');
          await save('txns', b, { ...base, dir: 'in', acc: d.acc, party: A.name, sub: L('تحويل من ', 'Transfer from ') + A.name, pair: a }, 'fx-open'); }
        dlg().close(); toast(isNew && k === 'cert' && fromAcc ? L('اتسجلت الشهادة ✓ — تحويل الربط اتبعت للاعتماد', 'Saved ✓ — transfer sent for approval') : L('اتحفظ ✓', 'Saved ✓')); render();
      };
    });
};
const fxFeeRow = (f, i) => `<div class="fxfee" style="display:flex;gap:6px;align-items:center;margin:4px 0;flex-wrap:wrap"><input data-fn value="${esc(f.name || '')}" placeholder="${L('اسم المصروف', 'Fee')}" style="max-width:170px"><select data-ft style="max-width:150px">${opt([['pct', L('% من الحد', '% of limit')], ['fixed', L('مبلغ ثابت', 'Fixed')]], f.type)}</select><input data-fv type="number" step="any" value="${esc(f.value ?? '')}" style="max-width:110px"><select data-fe style="max-width:140px">${optMap(FX_EVERY, f.every || 'q')}</select><button type="button" class="btn sm ghost" data-fx>✕</button></div>`;
// ---------- draw / repay (transfers, sent for approval) ----------
async function fxMove(x, out) {
  const accs = list('accounts').filter(a => a.id !== x.acc && (a.type === 'bank' || a.type === 'cash'));
  modal(out ? L('سحب من التسهيل', 'Draw from facility') : L('سداد للتسهيل', 'Repay facility'), `<div class="fg">${fld('amount', L('المبلغ', 'Amount'), '', 'number', 'req')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('other', out ? L('يتحول إلى', 'To') : L('يتدفع من', 'From'), opt(accs.map(a => [a.id, a.name])), 'select', 'wide')}${fld('note', L('البيان', 'Note'), '', 'text', 'wide')}</div>
    ${out ? `<p class="note">${L(`المتاح: ${N(fxLimit(x) - fxDrawn(x))}`, '')}</p>` : `<p class="note">${L(`المسحوب: ${N(fxDrawn(x))}`, '')}</p>`}`, `<button class="btn pri" data-ok>${L('إرسال للاعتماد', 'Send for approval')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f.querySelector('#mf') || f); if (!(o.amount > 0) || !o.other) return toast(L('اكتب المبلغ واختار الحساب', 'Amount and account'));
      if (out && o.amount > fxLimit(x) - fxDrawn(x) + 0.5 && !(await askYesNo(L('المبلغ أكبر من المتاح في الحد — تكمّل؟', 'Over the limit — continue?')))) return;
      const F = get('accounts', x.acc), O = get('accounts', o.other), A = out ? F : O, B = out ? O : F, a = uid('t'), b = uid('t'), base = { date: o.date, cat: 'xfer', amount: o.amount, method: 'transfer', st: 'draft', fx: x.id, fxk: out ? 'draw' : 'repay', note: o.note || (out ? L('سحب من التسهيل', 'Facility draw') : L('سداد التسهيل', 'Facility repayment')) };
      if (await save('txns', a, { ...base, dir: 'out', acc: A.id, party: B.name, sub: L('تحويل إلى ', 'Transfer to ') + B.name, pair: b }, 'fx-move') && await save('txns', b, { ...base, dir: 'in', acc: B.id, party: A.name, sub: L('تحويل من ', 'Transfer from ') + A.name, pair: a }, 'fx-move')) { dlg().close(); toast(L('اتبعت للاعتماد ✓', 'Sent for approval ✓')); render(); }
    });
}
ACT.fxDraw = el => { const x = get('finx', el.dataset.id); if (x) fxMove(x, true); };
ACT.fxRepay = el => { const x = get('finx', el.dataset.id); if (x) fxMove(x, false); };
// ---------- close a certificate (maturity / early break) ----------
ACT.fxClose = el => { const x = get('finx', el.dataset.id); if (!x) return;
  modal(L('استحقاق / كسر الشهادة', 'Close certificate'), `<div class="fg">${fld('date', L('التاريخ', 'Date'), x.maturity && x.maturity <= TODAY ? x.maturity : TODAY, 'date')}${fld('to', L('المبلغ يرجع لحساب', 'Back to account'), opt(list('accounts').filter(a => a.type === 'bank').map(a => [a.id, a.name]), x.payAcc), 'select', 'wide')}${fld('amount', L('المبلغ اللي رجع (لو فيه غرامة كسر اكتب الصافي)', 'Amount returned'), x.amount, 'number')}</div>
    <p class="note">${L('رحّل فوائد الفترة الأول من الملخص. لو المبلغ اللي رجع أقل من الشهادة، الفرق بيتسجل «مصروفات تمويلية — غرامة كسر».', 'Post interest first. A shortfall is booked as a break penalty.')}</p>`, `<button class="btn pri" data-ok>${L('تسجيل', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f.querySelector('#mf') || f), C = get('accounts', x.acc), T = get('accounts', o.to), amt = Math.min(+o.amount || 0, +x.amount), pen = Math.round((+x.amount - amt) * 100) / 100, a = uid('t'), b = uid('t');
      const base = { date: o.date, cat: 'xfer', amount: amt, method: 'transfer', st: 'draft', fx: x.id, fxk: 'close', note: L('استحقاق / كسر شهادة', 'Certificate closed') };
      if (!(await save('txns', a, { ...base, dir: 'out', acc: C.id, party: T.name, sub: L('تحويل إلى ', 'Transfer to ') + T.name, pair: b }, 'fx-close')) || !(await save('txns', b, { ...base, dir: 'in', acc: T.id, party: C.name, sub: L('تحويل من ', 'Transfer from ') + C.name, pair: a }, 'fx-close'))) return;
      if (pen > 0) await save('txns', uid('t'), { date: o.date, dir: 'out', cat: 'loan', sub: 'مصروفات بنكية وإدارية', amount: pen, acc: C.id, party: x.bank, st: 'draft', fx: x.id, fxk: 'pen', note: L('غرامة كسر شهادة', 'Break penalty') }, 'fx-close');
      const { id, by: _b, at: _a, ...d } = x; await save('finx', id, { ...d, closed: o.date }, 'fx-close'); dlg().close(); toast(L('اتسجل ✓ — السندات مستنية الاعتماد', 'Saved ✓')); render(); }); };
// ---------- post due interest & fees as drafts ----------
async function fxPostRun(onlyFac, silent) {
  const all = fxItems().filter(x => !onlyFac || x.kind === 'fac').map(x => ({ x, p: fxDue(x), f: fxFeesDue(x) })).filter(z => z.p.length || z.f.length);
  const n = sum(all, z => z.p.length + z.f.length); if (!n) { if (!silent) toast(L('مفيش حاجة مستحقة', 'Nothing due')); return 0; }
  if (!silent && !(await askYesNo(L(`هيتسجل ${N(n)} سند: فوايد ومصاريف التسهيلات بتتضاف على المديونية على طول (معتمدة)، وفوايد الشهادات والجاري بتتسجل مسودة تراجعها مع كشف البنك. كمّل؟`, `Post ${n}?`)))) return 0;
  let k = 0; S.__bulk = 1;
  try { for (const { x, p, f } of all) {
      for (const z of p) { const inc = x.kind !== 'fac', acc = x.kind === 'cert' ? x.payAcc : x.acc;
        if (await save('txns', uid('t'), { date: z.to, dir: inc ? 'in' : 'out', cat: inc ? 'other' : 'loan', sub: inc ? 'فوائد بنكية دائنة' : 'فوائد', amount: z.amount, acc, party: fxBank(x), method: 'transfer', st: inc ? 'draft' : 'approved', auto: inc ? undefined : 'fx', fx: x.id, fxk: 'int', fxFrom: z.from, fxTo: z.to, note: L(`فوائد ${lab(FX_K, x.kind)} ${fxName(x)} من ${z.from} إلى ${z.to} بنسبة ${fxRate(x, z.to)}%`, `Interest ${z.from} → ${z.to}`) }, 'import')) k++; }
      for (const z of f) if (await save('txns', uid('t'), { date: z.to, dir: 'out', cat: 'loan', sub: 'مصروفات بنكية وإدارية', amount: z.amount, acc: x.acc, party: fxBank(x), method: 'transfer', st: 'approved', auto: 'fx', fx: x.id, fxk: 'fee', fxFee: z.fee, fxTo: z.to, note: `${z.name} — ${fxName(x)}` }, 'import')) k++;
  } } finally { delete S.__bulk; schedule(); }
  toast(silent ? L(`اتضافت فوايد ومصاريف التسهيلات على مديونية الجاري المدين (${N(k)} سند) ✓`, `Facility interest added (${k}) ✓`) : L(`اتسجل ${N(k)} سند ✓`, `${k} posted ✓`)); render(); return k;
}
ACT.fxPost = () => fxCan() && fxPostRun(false, false);
// facility interest & fees are added to the overdraft automatically once a month ends (first screen render of an owner / finance user)
{ const r0 = render; render = function () { const out = r0.apply(this, arguments);
  if (!FX.auto && Object.keys(S.finx || {}).length && fxCan()) { FX.auto = 1; setTimeout(() => fxPostRun(true, true).catch(() => {}), 2500); } return out; }; }
