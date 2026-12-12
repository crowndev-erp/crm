'use strict';
/* ================= Taxes: VAT · withholding (خصم وإضافة) · salary tax (كسب العمل) · corporate income tax estimate · inspection pack =================
   Rates are settings (settings.tax) so they follow the law: defaults = Law 91/2005 as amended by Law 7/2024 (salary brackets, EGP 20,000 personal exemption),
   corporate tax 22.5 %, VAT 14 %. Always confirm with the company's tax adviser before filing. */
const TAX0 = { cit: 22.5, vat: 14, whtSup: 1, whtSvc: 3, whtPro: 5, ex: 20000, deduct: false,
  br: [[40000, 0], [55000, 10], [70000, 15], [200000, 20], [400000, 22.5], [1200000, 25], [Infinity, 27.5]] };
const TAXS = () => ({ ...TAX0, ...(S.settings?.tax || {}), br: TAX0.br });
// annual salary tax on the annual taxable amount (after the personal exemption), with the Law 7/2024 phase-out of the lower bands
function salaryTax(base) {
  base = Math.max(0, +base || 0); if (!base) return 0;
  const br = TAXS().br; let from = 0;
  // above 600k the 0 % band is lost, above 700k the 10 % band, 800k the 15 %, 900k the 20 %, above 1.2m everything up to 1.2m is at 25 %
  const skip = base > 1200000 ? 5 : base > 900000 ? 4 : base > 800000 ? 3 : base > 700000 ? 2 : base > 600000 ? 1 : 0;
  let tax = 0;
  br.forEach(([to, r], i) => { const lo = from, hi = Math.min(base, to); from = to; if (hi <= lo) return; const rate = i < skip ? br[Math.min(skip, br.length - 1)][1] : r; tax += (hi - lo) * rate / 100; });
  return Math.round(tax * 100) / 100;
}
const taxCo = () => Q.txCo || (COMPANIES.c ? 'c' : 'p');
const inCo = (c, x) => { const r = recCo(c, x); return r == null || r === taxCo(); };
function taxPeriod() { const y = Q.txY || TODAY.slice(0, 4), q = Q.txQ || ''; const from = q ? `${y}-${String((+q - 1) * 3 + 1).padStart(2, '0')}-01` : `${y}-01-01`, to = q ? iso(new Date(+y, +q * 3, 0)) : `${y}-12-31`; return { y, q, from, to }; }
function taxData() {
  const { from, to, y } = taxPeriod(), T = TAXS(), inP = d => d && d >= from && d <= to;
  const certs = list('certs').filter(c => c.st === 'approved' && inP(c.date) && inCo('certs', c));
  const invs = list('invoices').filter(v => inP(v.date || (v.period ? v.period + '-01' : '')) && inCo('invoices', v));
  const txs = list('txns').filter(t => posted(t) && inP(t.date) && inCo('txns', t));
  const vatTx = txs.filter(t => /قيمه مضافه|قيمة مضافة/.test(nS(t.sub || '')) || t.vatA);
  const vatOut = sum(invs, v => +v.vat || 0) + sum(txs.filter(t => t.dir === 'in'), t => +t.vatA || 0);
  const vatIn = sum(certs, c => +c.vatA || 0) + sum(txs.filter(t => t.dir === 'out'), t => +t.vatA || 0);
  const vatPaid = sum(vatTx.filter(t => t.dir === 'out' && !t.vatA), t => +t.amount || 0);
  const wht = certs.filter(c => +c.whtA).map(c => ({ v: get('vendors', c.vendor), c })).concat(txs.filter(t => +t.whtA && t.dir !== 'in').map(t => ({ v: get('vendors', t.vendor) || { name: t.party }, c: { ...t, gross: t.amount, whtA: t.whtA, kind: t.cat } })));
  const whtByV = Object.values(by(wht, x => x.v?.id || x.v?.name || '—')).map(a => ({ v: a[0].v, n: a.length, gross: sum(a, x => +x.c.gross || 0), wht: sum(a, x => +x.c.whtA || 0) })).sort((a, b) => b.wht - a.wht);
  const runs = list('payruns').filter(r => String(r.ym).startsWith(y) && (!Q.txQ || Math.ceil(+String(r.ym).slice(5, 7) / 3) === +Q.txQ));
  const pay = runs.flatMap(r => (r.lines || []).map(l => ({ ...l, ym: r.ym, tax: Math.round(salaryTax(l.taxBase || 0) / 12) })));
  const payByE = Object.values(by(pay, l => l.emp)).map(a => ({ e: get('employees', a[0].emp) || { name: a[0].name }, gross: sum(a, l => +l.gross || 0), ins: sum(a, l => +l.empIns || 0), tax: sum(a, l => l.tax), m: a.length })).sort((a, b) => b.tax - a.tax);
  // income estimate from the journal: revenue (3…) − expenses (4…) of this company's records
  let rev = 0, exp = 0; if (typeof journal === 'function') journal().filter(e => inP(e.date) && (!e.pid || inCo('projects', get('projects', e.pid) || {}))).forEach(e => e.l.forEach(([a, dr, cr]) => { if (/^3/.test(a)) rev += cr - dr; else if (/^4/.test(a)) exp += dr - cr; }));
  return { from, to, certs, invs, vatOut, vatIn, vatPaid, wht, whtByV, pay, payByE, rev, exp, profit: rev - exp, cit: Math.max(0, (rev - exp) * T.cit / 100) };
}
VIEWS.tax = {
  t: ['<b>الضرائب</b> والفحص الضريبي', '<b>Taxes</b> & tax inspection'],
  render() {
    const T = TAXS(), D0 = taxData(), y = Q.txY || TODAY.slice(0, 4);
    const bar = `<div class="bar" style="flex-wrap:wrap;gap:8px"><label class="f" style="max-width:240px">${L('الشركة', 'Company')}<select data-chg="txCo">${opt(Object.entries(COMPANIES).map(([k, v]) => [k, L(...v)]), taxCo())}</select></label>
      <label class="f" style="max-width:120px">${L('السنة', 'Year')}<select data-chg="txY">${opt([...Array(6)].map((_, i) => String(+TODAY.slice(0, 4) - i)).map(x => [x, x]), y)}</select></label>
      <label class="f" style="max-width:160px">${L('الفترة', 'Period')}<select data-chg="txQ">${opt([['', L('السنة كلها', 'Whole year')], ['1', L('الربع الأول', 'Q1')], ['2', L('الربع التاني', 'Q2')], ['3', L('الربع التالت', 'Q3')], ['4', L('الربع الرابع', 'Q4')]], Q.txQ || '')}</select></label>
      <span class="grow"></span>${typeof canExport !== 'function' || canExport() ? `<button class="btn pri" data-act="taxPack">${L('ملف الفحص الضريبي (Excel)', 'Tax inspection pack (Excel)')}</button>` : ''}<button class="btn ghost" data-act="taxSet">${L('النسب والشرائح', 'Rates')}</button></div>`;
    const vatNet = D0.vatOut - D0.vatIn;
    return bar + `<div class="kpis">${kpi(L('ضريبة القيمة المضافة المستحقة', 'VAT payable'), M(Math.max(0, vatNet)), `${L('مخرجات', 'output')} ${M(D0.vatOut)} − ${L('مدخلات', 'input')} ${M(D0.vatIn)}${vatNet < 0 ? ' · ' + L('رصيد دائن مرحّل', 'credit carried forward') + ' ' + M(-vatNet) : ''}`, true)}${kpi(L('خصم وإضافة (محصّل من المقاولين والموردين)', 'Withholding collected'), M(sum(D0.whtByV, x => x.wht)), `${N(D0.whtByV.length)} ${L('جهة', 'parties')} — ${L('بيتورّد بنموذج 41', 'filed on Form 41')}`)}${kpi(L('ضريبة كسب العمل (تقديري)', 'Salary tax (estimate)'), M(sum(D0.payByE, x => x.tax)), `${N(D0.payByE.length)} ${L('موظف', 'staff')} · ${L('من الوعاء في مسيرات الرواتب', 'from payroll tax base')}`)}${kpi(L('ضريبة الدخل على الأرباح (تقديري)', 'Corporate tax (estimate)'), M(D0.cit), `${L('صافي', 'profit')} ${M(D0.profit)} × ${P(T.cit)}`)}</div>
      <div class="card"><h2>${L('القيمة المضافة', 'VAT')}</h2>${table([{ h: L('البيان', 'Item') }, { h: L('المبلغ', 'Amount'), n: 1 }], [
        `<tr>${td(L('ضريبة مخرجات — فواتير الإيجار والخدمات', 'Output — rent & service invoices'))}${td(M(sum(D0.invs, v => +v.vat || 0)), 1)}</tr>`,
        `<tr>${td(L('ضريبة مخرجات — سندات قبض عليها ضريبة', 'Output — receipts with VAT'))}${td(M(D0.vatOut - sum(D0.invs, v => +v.vat || 0)), 1)}</tr>`,
        `<tr>${td(L('ضريبة مدخلات — مستخلصات وفواتير موردين معتمدة', 'Input — approved certificates & supplier invoices'))}${td(M(sum(D0.certs, c => +c.vatA || 0)), 1)}</tr>`,
        `<tr>${td(L('ضريبة مدخلات — سندات صرف عليها ضريبة', 'Input — payments with VAT'))}${td(M(D0.vatIn - sum(D0.certs, c => +c.vatA || 0)), 1)}</tr>`,
        `<tr>${td(`<b>${L('الصافي', 'Net')}</b>`)}${td(`<b>${M(vatNet)}</b>`, 1)}</tr>`,
        `<tr>${td(L('المسدّد لمصلحة الضرائب في الفترة (سندات بند ضريبة القيمة المضافة)', 'Paid to the tax authority in the period'))}${td(M(D0.vatPaid), 1)}</tr>`], '', 'stack')}
        <p class="note">${L('بيع الوحدات السكنية معفي من القيمة المضافة. خدمات المقاولات والتشطيب بقت 14% مع خصم ضريبة المدخلات (القانون 157 لسنة 2025)، فلازم كل مستخلص يتسجل بضريبته.', 'Sale of residential units is VAT-exempt; construction services are now 14% with input recovery (Law 157/2025).')}</p></div>
      <div class="card"><h2>${L('الخصم والإضافة — نموذج 41', 'Withholding — Form 41')}</h2>${D0.whtByV.length ? table([{ h: L('الجهة', 'Party') }, { h: L('رقم التسجيل الضريبي', 'Tax no.'), }, { h: L('عدد', 'Count'), n: 1 }, { h: L('قيمة التعامل', 'Amount'), n: 1 }, { h: L('الضريبة المخصومة', 'Withheld'), n: 1 }],
        D0.whtByV.map(x => `<tr>${td(`<b>${esc(x.v?.name || '—')}</b>`)}${td(`<span class="num">${esc(x.v?.tax || x.v?.tin || '')}</span>${x.v && !(x.v.tax || x.v.tin) ? ` <span class="pill warn">${L('ناقص', 'missing')}</span>` : ''}`)}${td(N(x.n), 1)}${td(M(x.gross), 1)}${td(M(x.wht), 1)}</tr>`), `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td(M(sum(D0.whtByV, x => x.gross)), 1)}${td(M(sum(D0.whtByV, x => x.wht)), 1)}`, 'stack') : empty(L('مفيش خصم من المنبع في الفترة دي', 'No withholding in this period'))}</div>
      <div class="card"><h2>${L('ضريبة كسب العمل', 'Salary tax')}</h2>${D0.payByE.length ? table([{ h: L('الموظف', 'Employee') }, { h: L('الرقم القومي', 'National ID') }, { h: L('شهور', 'Months'), n: 1 }, { h: L('إجمالي الأجر', 'Gross'), n: 1 }, { h: L('تأمينات الموظف', 'Insurance'), n: 1 }, { h: L('الضريبة', 'Tax'), n: 1 }],
        D0.payByE.map(x => `<tr>${td(`<b>${esc(x.e.name || '')}</b>`)}${td(`<span class="num">${esc(x.e.nid || '')}</span>`)}${td(N(x.m), 1)}${td(M(x.gross), 1)}${td(M(x.ins), 1)}${td(M(x.tax), 1)}</tr>`), `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td(M(sum(D0.payByE, x => x.gross)), 1)}${td(M(sum(D0.payByE, x => x.ins)), 1)}${td(M(sum(D0.payByE, x => x.tax)), 1)}`, 'stack') : empty(L('مفيش مسيرات رواتب في الفترة دي', 'No payroll in this period'))}
        <p class="note">${L('الضريبة محسوبة على «الوعاء الضريبي السنوي» بتاع كل موظف بالشرائح (قانون 7 لسنة 2024) ÷ 12. ' + (T.deduct ? 'وبتتخصم من صافي المرتب.' : 'مش بتتخصم من المرتب دلوقتي زي الشيت بتاعكم — لو عايزها تتخصم فعّلها من «النسب والشرائح».'), 'Monthly tax = annual bracket tax on the tax base ÷ 12.')}</p></div>
      <div class="card"><h2>${L('ضريبة الدخل على الأرباح (تقدير)', 'Corporate income tax (estimate)')}</h2>${table([{ h: '' }, { h: L('المبلغ', 'Amount'), n: 1 }], [`<tr>${td(L('الإيرادات (حسابات 3)', 'Revenue (3…)'))}${td(M(D0.rev), 1)}</tr>`, `<tr>${td(L('المصروفات (حسابات 4)', 'Expenses (4…)'))}${td(M(D0.exp), 1)}</tr>`, `<tr>${td(`<b>${L('صافي الربح المحاسبي', 'Accounting profit')}</b>`)}${td(`<b>${M(D0.profit)}</b>`, 1)}</tr>`, `<tr>${td(L(`الضريبة ${T.cit}%`, `Tax ${T.cit}%`))}${td(M(D0.cit), 1)}</tr>`], '', 'stack')}
        <p class="note">${L('تقدير مبدئي من القيود. الإقرار الحقيقي محتاج تسويات المحاسب الضريبي (المصروفات غير القابلة للخصم، الإهلاك الضريبي، الإيراد المعترف بيه عند تسليم الوحدات…).', 'A rough estimate; the return needs your tax accountant’s adjustments.')}</p></div>
      <div class="card"><h2>${L('جاهزية الفحص', 'Inspection readiness')}</h2>${taxReady()}</div>`;
  }
};
function taxReady() {
  const { from, to } = taxPeriod(), inP = d => d && d >= from && d <= to;
  const tx = list('txns').filter(t => posted(t) && inP(t.date) && inCo('txns', t)), certs = list('certs').filter(c => c.st === 'approved' && inP(c.date) && inCo('certs', c));
  const chk = [
    [tx.filter(t => !attList(t).length && t.cat !== 'xfer').length, L('سند معتمد من غير مرفق (فاتورة / إيصال)', 'approved vouchers with no attachment')],
    [certs.filter(c => !attList(c).length).length, L('مستخلص معتمد من غير مرفق', 'certificates with no attachment')],
    [[...new Set(certs.map(c => c.vendor))].map(v => get('vendors', v)).filter(v => v && !(v.tax || v.tin)).length, L('مقاول / مورد من غير رقم تسجيل ضريبي', 'vendors without a tax number')],
    [tx.filter(t => t.st === 'draft').length, L('سند لسه مسودة في الفترة', 'draft vouchers in the period')],
    [list('employees').filter(e => e.active !== false && +e.basic && !e.nid).length, L('موظف بمرتب من غير رقم قومي', 'paid staff without a national ID')]];
  return `<ul style="margin:0;padding-inline-start:18px;line-height:2">${chk.map(([n, t]) => `<li>${n ? `<span class="pill warn">${N(n)}</span>` : '<span class="pill ok">✓</span>'} ${t}</li>`).join('')}</ul><p class="note">${L('«ملف الفحص الضريبي» بيطلّع Excel فيه: ميزان المراجعة، دفتر اليومية، تفاصيل القيمة المضافة، نموذج 41، كشف كسب العمل، والسندات بمرفقاتها — للشركة والفترة المختارة.', 'The pack contains the trial balance, journal, VAT detail, Form 41, salary tax and vouchers.')}</p>`;
}
['txCo', 'txY', 'txQ'].forEach(k => ACT[k] = el => { Q[k] = el.value; render(); });
ACT.taxSet = () => {
  const T = TAXS();
  modal(L('نسب الضرائب', 'Tax rates'), `<div class="fg">${fld('cit', L('ضريبة الدخل على الشركات %', 'Corporate tax %'), T.cit, 'number')}${fld('vat', L('القيمة المضافة %', 'VAT %'), T.vat, 'number')}${fld('ex', L('الإعفاء الشخصي السنوي', 'Personal exemption'), T.ex, 'number')}
    ${fld('whtSup', L('خصم منبع — توريدات ومقاولات %', 'WHT — supplies & contracting %'), T.whtSup, 'number')}${fld('whtSvc', L('خصم منبع — خدمات %', 'WHT — services %'), T.whtSvc, 'number')}${fld('whtPro', L('خصم منبع — مهن حرة وعمولات %', 'WHT — professional & commissions %'), T.whtPro, 'number')}
    ${fld('deduct', L('ضريبة كسب العمل', 'Salary tax'), opt([['', L('تتحسب بس (زي الشيت الحالي)', 'Compute only')], ['1', L('تتخصم من صافي المرتب', 'Deduct from net pay')]], T.deduct ? '1' : ''), 'select')}</div>
    <p class="note">${L('شرائح المرتبات ثابتة حسب القانون 7 لسنة 2024: حتى 40 ألف 0% · لحد 55 ألف 10% · لحد 70 ألف 15% · لحد 200 ألف 20% · لحد 400 ألف 22.5% · لحد 1.2 مليون 25% · وفوقه 27.5%، والشرائح الأقل بتسقط للدخول الكبيرة. راجع النسب مع المستشار الضريبي قبل أي إقرار.', 'Salary brackets per Law 7/2024. Confirm rates with your tax adviser.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => { const o = readForm(f); const d = { cit: +o.cit, vat: +o.vat, ex: +o.ex, whtSup: +o.whtSup, whtSvc: +o.whtSvc, whtPro: +o.whtPro, deduct: !!o.deduct }; if (await save('settings', 'tax', d, 'tax-settings')) { dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓')); } });
};
// optional: deduct the monthly salary tax inside payroll
{ const base = payLine; payLine = function (eid, ym) { const l = base(eid, ym); const T = TAXS(); l.taxM = Math.round(salaryTax(l.taxBase || 0) / 12); if (T.deduct && l.taxM) { l.ded += l.taxM; l.net -= l.taxM; const cut = Math.min(l.taxM, l.bank); l.bank -= cut; l.cash -= l.taxM - cut; } return l; }; }
ACT.taxPack = async () => {
  if (typeof canExport === 'function' && !canExport()) return toast(L('التصدير مش من صلاحيتك', 'Export not permitted'));
  try { await loadXLSX(); } catch (e) { return toast(L('مكتبة Excel مش متاحة', 'Excel library unavailable')); }
  const D0 = taxData(), { from, to } = D0, co = L(...COMPANIES[taxCo()]), wb = XLSX.utils.book_new(), add = (name, rows) => { const ws = XLSX.utils.aoa_to_sheet(rows); ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, name); };
  const head = t => [[co], [t], [`${from} → ${to}`], []];
  const J = (typeof journal === 'function' ? journal() : []).filter(e => e.date >= from && e.date <= to && (!e.pid || inCo('projects', get('projects', e.pid) || {})));
  const TB = {}; J.forEach(e => e.l.forEach(([a, dr, cr]) => { TB[a] = TB[a] || [0, 0]; TB[a][0] += dr; TB[a][1] += cr; }));
  add('ميزان المراجعة', [...head('ميزان المراجعة'), ['الكود', 'الحساب', 'مدين', 'دائن', 'الرصيد'], ...Object.keys(TB).sort().map(a => [a, coaName(a), TB[a][0], TB[a][1], TB[a][0] - TB[a][1]])]);
  add('دفتر اليومية', [...head('دفتر اليومية'), ['التاريخ', 'المستند', 'البيان', 'المشروع', 'الحساب', 'مدين', 'دائن'], ...J.flatMap(e => e.l.map(([a, dr, cr]) => [e.date, e.doc || '', strip(e.d || ''), e.pid || '', `${a} ${coaName(a)}`, dr, cr]))]);
  add('القيمة المضافة', [...head('تفاصيل القيمة المضافة'), ['النوع', 'التاريخ', 'المستند', 'الجهة', 'القيمة', 'الضريبة'], ...D0.invs.map(v => ['مخرجات', v.date || v.period, v.no || v.id, get('leases', v.lease)?.tenant || '', (+v.rent || 0) + (+v.cam || 0) + (+v.util || 0), +v.vat || 0]), ...D0.certs.filter(c => +c.vatA).map(c => ['مدخلات', c.date, c.doc || '', get('vendors', c.vendor)?.name || '', +c.gross || 0, +c.vatA || 0])]);
  add('نموذج 41', [...head('الخصم والإضافة'), ['الجهة', 'رقم التسجيل الضريبي', 'العنوان', 'عدد', 'قيمة التعامل', 'الضريبة المخصومة'], ...D0.whtByV.map(x => [x.v?.name || '', x.v?.tax || x.v?.tin || '', x.v?.addr || '', x.n, x.gross, x.wht])]);
  add('كسب العمل', [...head('ضريبة كسب العمل'), ['الشهر', 'الموظف', 'الرقم القومي', 'الرقم التأميني', 'الأساسي', 'المتغير', 'إجمالي', 'الأجر التأميني', 'تأمين الموظف', 'حصة الشركة', 'الوعاء السنوي', 'الضريبة الشهرية'], ...D0.pay.map(l => { const e = get('employees', l.emp) || {}; return [l.ym, l.name, e.nid || '', e.insNo || '', l.basic, l.vr, l.total, l.insW, l.empIns, l.coIns, l.taxBase, l.tax]; })]);
  const tx = list('txns').filter(t => posted(t) && t.date >= from && t.date <= to && inCo('txns', t)).sort((a, b) => a.date.localeCompare(b.date));
  add('السندات', [...head('السندات المعتمدة'), ['التاريخ', 'رقم السند', 'قبض/صرف', 'البند', 'البند الفرعي', 'المشروع', 'الطرف', 'المبلغ', 'الخزينة/البنك', 'عدد المرفقات'], ...tx.map(t => [t.date, t.sn || t.doc || '', t.dir === 'in' ? 'قبض' : 'صرف', strip(cat(t.cat)), t.sub || '', t.pid || '', t.party || '', +t.amount || 0, get('accounts', t.acc)?.name || '', attList(t).length])]);
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  if (await dlSave(`Tax-pack-${taxCo()}-${from}-${to}.xlsx`, new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))) toast(L('اتنزل ملف الفحص ✓', 'Downloaded ✓'));
};
