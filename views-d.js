'use strict';
/* ================= CHART OF ACCOUNTS (EAS 48) ================= */
const COA = [
  ['1', 1, 'الأصول', 'Assets'], ['11', 2, 'الأصول غير المتداولة (الثابتة)', 'Non-current assets'], ['1101', 3, 'الأراضي والمباني الإدارية', 'Admin land & buildings'], ['1102', 3, 'العقارات الاستثمارية (المولات المؤجرة)', 'Investment property (leased malls)'], ['1103', 3, 'الأثاث والتجهيزات والأجهزة', 'Furniture & equipment'],
  ['12', 2, 'الأصول المتداولة', 'Current assets'], ['1201', 3, 'مشروعات تحت التنفيذ (WIP)', 'Projects under development (WIP)'], ['120101', 4, 'تكلفة أراضي المشروعات تحت التنفيذ', 'Land cost'], ['120102', 4, 'تكلفة الأعمال الإنشائية والمقاولين', 'Construction & contractors'], ['120103', 4, 'تكاليف استشارية وهندسية وتصميمات', 'Consulting & design'],
  ['1202', 3, 'مخزون وحدات تامة جاهزة للبيع', 'Finished units inventory'], ['1203', 3, 'مخزون خامات ومواد بناء بالمواقع', 'Site materials'], ['1204', 3, 'العملاء وأوراق القبض', 'Customers & notes receivable'], ['120401', 4, 'عملاء بيع وحدات', 'Unit sale customers'], ['120402', 4, 'عملاء إيجارات وخدمات المول (CAM)', 'Mall rent & CAM customers'], ['120403', 4, 'أوراق قبض (شيكات تحت التحصيل)', 'Cheques under collection'],
  ['1205', 3, 'النقدية بالخزائن والبنوك', 'Cash & banks'], ['120501', 4, 'الخزينة الرئيسية والخزائن الفرعية', 'Cash boxes'], ['120502', 4, 'الحسابات الجارية بالبنوك وحسابات الضمان', 'Bank & escrow accounts'], ['1206', 3, 'عهد الموظفين والدفعات المقدمة', 'Custody & advances'], ['1207', 3, 'أرصدة مدينة لدى مصلحة الضرائب', 'Tax receivable (input VAT)'], ['1208', 3, 'حسابات جارية بين المشروعات ✦', 'Inter-project current accounts ✦'], ['1209', 3, 'جاري تسويات بين الشركتين', 'Inter-company clearing'], ['120599', 3, 'تحويلات نقدية بين الخزائن (وسيط)', 'Cash in transit between boxes'],
  ['2', 1, 'الالتزامات وحقوق الملكية', 'Liabilities & equity'], ['21', 2, 'حقوق الملكية وحسابات الشركاء', 'Equity & partners'], ['2101', 3, 'رأس المال المدفوع / أرصدة افتتاحية', 'Paid-in capital / opening'], ['2102', 3, 'حساب جاري الشركاء', 'Partner current accounts'], ['2103', 3, 'الأرباح المحتجزة وأرباح العام', 'Retained earnings'],
  ['22', 2, 'الالتزامات المتداولة وطويلة الأجل', 'Liabilities'], ['2201', 3, 'الموردون والمقاولون وأوراق الدفع', 'Vendors & notes payable'], ['220101', 4, 'موردو مواد البناء والمقاولون', 'Suppliers & contractors'], ['220102', 4, 'محتجزات ضمان أعمال المقاولين', 'Retention payable'], ['220103', 4, 'أوراق دفع (شيكات صادرة آجلة)', 'Post-dated cheques issued'],
  ['2202', 3, 'دفعات مقدمة من العملاء (إيرادات مؤجلة)', 'Customer advances (deferred revenue)'], ['2203', 3, 'ودائع الصيانة والتشغيل وتأمينات المول', 'Maintenance & mall deposits'], ['2204', 3, 'مصلحة الضرائب', 'Tax authority'], ['220401', 4, 'ضريبة القيمة المضافة (مخرجات 14%)', 'Output VAT 14%'], ['220402', 4, 'ضريبة الخصم والتحصيل من المنبع', 'Withholding tax'], ['2205', 3, 'حسابات ملاك الأراضي', 'Landowner accounts'], ['2206', 3, 'قروض وتسهيلات بنكية ✦', 'Bank loans ✦'],
  ['3', 1, 'الإيرادات', 'Revenue'], ['3101', 3, 'إيرادات بيع وحدات سكنية', 'Residential unit sales'], ['3102', 3, 'إيرادات بيع وحدات تجارية وإدارية', 'Commercial unit sales'], ['3201', 3, 'إيرادات إيجار وحدات تجارية', 'Commercial rent'], ['3202', 3, 'إيرادات خدمات إدارة وتشغيل المول', 'Mall service income (CAM)'], ['3203', 3, 'إيرادات متنوعة وغرامات تعاقدية', 'Other income & penalties'], ['3301', 3, 'عمولة الشركة من المشروعات (تسويق وإدارة) ✦', 'Company fee from projects (marketing & management)'],
  ['4', 1, 'التكاليف والمصروفات', 'Costs & expenses'], ['4101', 3, 'تكلفة الوحدات المسلمة', 'Cost of units delivered'], ['4102', 3, 'مصروفات تشغيل وصيانة المول', 'Mall operating costs'], ['4201', 3, 'عمولات البيع والتسويق', 'Sales commissions'], ['4202', 3, 'مصروفات الدعاية والإعلان', 'Advertising'], ['4301', 3, 'الرواتب والأجور والتأمينات', 'Salaries & insurance'], ['4302', 3, 'إيجارات ومرافق واتصالات', 'Rent, utilities & telecoms'], ['4303', 3, 'أتعاب مهنية وقانونية ومحاسبية', 'Professional fees'], ['4304', 3, 'فوائد ومصروفات بنكية ✦', 'Interest & bank charges ✦'], ['4305', 3, 'مصروفات إدارية محمّلة على المشروعات (دائن) ✦', 'Head-office costs charged to projects (contra)']
];
const coaName = code => { const r = COA.find(x => x[0] === code); return r ? L(r[2], r[3]) : code; };
function cashCode(t) { const a = get('accounts', t.acc); return a?.type === 'cash' ? '120501' : a?.type === 'custody' ? '1206' : '120502'; }
// a voucher whose cash box belongs to one company and whose project to the other (not transfers / clearings)
// x = the account the box's company books it to, y = the account the project's company books it to
function icoOf(t) {
  if (!t.pid || ['xfer', 'ico', 'loan'].includes(t.cat) || typeof accCo !== 'function') return null;
  const p = get('projects', t.pid), a = get('accounts', t.acc); if (!p || !a) return null;
  const ac = accCo(a), pc = coOf(p); if (ac === pc) return null;
  // Crown ↔ partner projects keep their current accounts; any other pair of companies uses «جاري بين الشركات» (1209)
  return { ac, pc, x: ac === 'c' && pc === 'p' ? '2102' : '1209', y: pc === 'c' && ac === 'p' ? '2102' : '1209' };
}
function journal() {
  const E = [], CERTV = new Set(list('certs').filter(c => c.st === 'approved').map(c => c.vendor));
  list('accounts').forEach(a => { if (+a.opening) E.push({ date: '0000', doc: L('افتتاحي', 'Opening'), d: a.name, l: [[a.type === 'cash' ? '120501' : '120502', a.opening * fx(a), 0], ['2101', 0, a.opening * fx(a)]] }); });
  const IN = { sales: '2202', partners: '2102', rent: '120402', commission: '4201', interco: '1208', xfer: '120599', ico: '1209', trade: '2206', deposit: '2203', loan: '2206', land: '3103', tax: '1207', other: '3203', construction: '120102', salesExp: '4202', admin: '3203' };
  const OUT = t => ({ land: '120101', partners: '2102', commission: '4201', salesExp: '4202', sales: '2202', construction: t.vendor && CERTV.has(t.vendor) ? '220101' : (subCoa(t) || '120102'), rent: '4102', tax: '2204', interco: '1208', xfer: '120599', trade: '2206', deposit: '2203', admin: /رواتب|مرتبات/.test(t.sub || '') ? '4301' : '4302', other: '4302' })[t.cat];
  const ctrOf = t => t.dir === 'in' ? (t.coa || subCoa(t) || IN[t.cat] || '3203') : ((t.cat !== 'construction' && (t.coa || subCoa(t))) || OUT(t) || '4302');
  PTX().forEach(t => {
    const v = egp(t), c = cashCode(t), ic = icoOf(t);
    if (ic) { // a box of one company paid / received for a project of the other: the box books it to the other company's current account
      E.push({ pid: t.pid, k: t.dir, date: t.date, doc: t.doc, d: `${cat(t.cat)} · ${t.party || ''} · ${L('لحساب', 'for')} ${L(...COMPANIES[ic.pc])}`, st: t.st, tx: t, l: t.dir === 'in' ? [[c, v, 0], [ic.x, 0, v]] : [[ic.x, v, 0], [c, 0, v]] }); return; }
    if (t.dir === 'in') E.push({ pid: t.pid, k: 'in', date: t.date, doc: t.doc, d: `${cat(t.cat)} · ${t.party || ''}`, st: t.st, tx: t, l: [[c, v, 0], [t.coa || subCoa(t) || IN[t.cat] || '3203', 0, v]] });
    else if (t.cat === 'loan' && (t.coa || subCoa(t)) !== '4304') { const it = Math.min(v, +t.interest || 0); E.push({ pid: t.pid, k: 'out', date: t.date, doc: t.doc, d: `${cat(t.cat)} · ${t.party || ''}`, st: t.st, tx: t, l: [['2206', v - it, 0], ...(it ? [['4304', it, 0]] : []), [c, 0, v]] }); }
    else { const va = Math.min(v, (+t.vatA || 0) * (v / (+t.amount || v || 1))); E.push({ pid: t.pid, k: 'out', date: t.date, doc: t.doc, d: `${cat(t.cat)} · ${t.party || ''}`, st: t.st, tx: t, l: [[(t.cat !== 'construction' && (t.coa || subCoa(t))) || OUT(t) || '4302', v - va, 0], ...(va > 0 ? [['1207', va, 0]] : []), [c, 0, v]] }); }
  });
  // the matching daily entry in the project's own company: the expense / income lands in the project, against the other company's current account
  Object.entries(S.txns || {}).map(([id, d]) => ({ id, ...d })).filter(t => posted(t)).forEach(t => {
    const ic = icoOf(t); if (!ic) return; const k = typeof curCo === 'function' ? curCo() : 'all'; if (k !== 'all' && k !== ic.pc) return;
    const v = egp(t), r = ctrOf(t);
    E.push({ pid: t.pid, k: 'ico', date: t.date, doc: t.sn || t.doc, d: `${L('قيد يومي — ', 'Journal — ')}${t.dir === 'in' ? L('مقبوض في خزينة ', 'received in a box of ') : L('مصروف من خزينة ', 'paid from a box of ')}${L(...COMPANIES[ic.ac])} · ${cat(t.cat)} · ${t.party || ''}`, st: t.st, auto: 1, l: t.dir === 'in' ? [[ic.y, v, 0], [r, 0, v]] : [[r, v, 0], [ic.y, 0, v]] });
  });
  PTX().filter(t => t.cat === 'sales' && t.dir === 'in' && feePct(t.pid)).forEach(t => { const v = egp(t) * feePct(t.pid) / 100; E.push({ pid: t.pid, k: 'auto', date: t.date, doc: t.doc, d: `${L('عمولة الشركة', 'Company fee')} ${P(feePct(t.pid))} · ${t.pid}`, st: t.st, auto: 1, l: [['2102', v, 0], ['3301', 0, v]] }); });
  Object.entries(allocWeights()).forEach(([pid, f]) => { const v = sum(hqCosts(), egp) * f; if (v) E.push({ pid, k: 'auto', date: TODAY, doc: 'HQ-' + pid, d: `${L('تحميل مصروفات الإدارة العامة', 'Head-office cost allocation')} · ${pid} (${P(f * 100)})`, st: 'approved', auto: 1, l: [['2102', v, 0], ['4305', 0, v]] }); });
  list('certs').filter(x => x.st === 'approved').forEach(x => E.push({ pid: x.pid, k: 'cert', date: x.date, doc: x.doc, d: `${x.kind === 'po' ? L('فاتورة مورد', 'Supplier invoice') : L('مستخلص', 'Certificate')} · ${get('vendors', x.vendor)?.name || ''}`, st: 'approved',
    l: [[x.kind === 'po' ? '1203' : '120102', x.gross, 0], ...(x.vatA ? [['1207', x.vatA, 0]] : []), ['220101', 0, x.gross + (x.vatA || 0) - (x.retA || 0) - (x.whtA || 0)], ...(x.retA ? [['220102', 0, x.retA]] : []), ...(x.whtA ? [['220402', 0, x.whtA]] : [])] }));
  list('invoices').forEach(v => E.push({ pid: get('leases', v.lease)?.pid, k: 'in', date: v.period + '-01', doc: v.doc, d: `${L('فاتورة إيجار', 'Rent invoice')} · ${get('leases', v.lease)?.tenant || ''}`, st: 'approved', l: [['120402', v.total, 0], ['3201', 0, v.rent], ...((v.cam || 0) + (v.util || 0) ? [['3202', 0, (v.cam || 0) + (v.util || 0)]] : []), ['220401', 0, v.vat]] }));
  return E.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}
VIEWS.coa = {
  t: ['شجرة <b>الحسابات</b> والقيود', '<b>Accounts</b> & journal'],
  render() {
    const t = curTab('coa', 'tb');
    return tabs('coa', [['tb', L('ميزان المراجعة', 'Trial balance')], ['je', L('القيود الآلية', 'Auto journal')], ['tree', L('شجرة الحسابات', 'Chart of accounts')]]) + this[t]();
  },
  bar() {
    return `<div class="bar" style="flex-wrap:wrap"><select style="max-width:280px" data-chg="jeP"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(Q.jeP || '')}</select>
      <select style="max-width:240px" data-chg="jeK">${opt([['', L('كل القيود', 'All entries')], ['out', L('المصروفات بس (سندات صرف)', 'Expenses only (payments)')], ['cert', L('المستخلصات وفواتير الموردين', 'Certificates & supplier invoices')], ['in', L('الإيرادات والمقبوضات', 'Receipts')], ['auto', L('قيود تلقائية (عمولة / تحميل إدارة)', 'Automatic (fees / allocation)')], ['ico', L('قيود يومية بين الشركتين (جاري الشريك / جاري كراون)', 'Inter-company journal')]], Q.jeK || '')}</select>
      <label class="f" style="max-width:160px">${L('من', 'From')}<input type="date" value="${esc(Q.jeF || '')}" data-chg="jeF"></label><label class="f" style="max-width:160px">${L('إلى', 'To')}<input type="date" value="${esc(Q.jeT || '')}" data-chg="jeT"></label></div>`;
  },
  rows() { return journal().filter(e => (!Q.jeP || e.pid === Q.jeP) && (!Q.jeK || e.k === Q.jeK) && (!Q.jeF || e.date === '0000' || e.date >= Q.jeF) && (!Q.jeT || e.date <= Q.jeT) && (!(Q.jeP || Q.jeK) || e.date !== '0000')); },
  tb() {
    const T = {}; this.rows().forEach(e => e.l.forEach(([a, dr, cr]) => { T[a] = T[a] || { dr: 0, cr: 0 }; T[a].dr += dr; T[a].cr += cr; }));
    const codes = Object.keys(T).sort();
    const dr = sum(codes, c => T[c].dr), cr = sum(codes, c => T[c].cr);
    return this.bar() + `<p class="sub">${L('يُبنى تلقائياً من السندات والمستخلصات والفواتير، دون أي قيد يدوي.', 'Built automatically from vouchers, certificates and invoices, with no manual entries.')} ${Math.abs(dr - cr) < 1 ? `<span class="pill ok">${L('متوازن', 'Balanced')}</span>` : `<span class="pill bad">${L('غير متوازن', 'Out of balance')}</span>`}</p>
    ${codes.length ? table([{ h: L('الكود', 'Code') }, { h: L('الحساب', 'Account') }, { h: L('مدين', 'Debit'), n: 1 }, { h: L('دائن', 'Credit'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }], codes.map(c => `<tr>${td(`<span class="num">${c}</span>`)}${td(coaName(c))}${td(M(T[c].dr), 1)}${td(M(T[c].cr), 1)}${td(`<span class="num">${N(T[c].dr - T[c].cr)}</span>`, 1)}</tr>`),
      `${td('')}${td(L('الإجمالي', 'Total'))}${td(M(dr), 1)}${td(M(cr), 1)}${td(M(dr - cr), 1)}`, 'stack') : empty(L('لا توجد قيود بعد', 'No entries yet'))}`;
  },
  je() {
    const all = this.rows(), lim = +Q.jeN || 200, E = all.slice(0, lim), dr = sum(all, e => sum(e.l, x => x[1]));
    return this.bar() + `<p class="sub">${N(all.length)} ${L('قيد', 'entries')} · ${L('إجمالي المدين', 'total debit')} ${M(dr)}${all.length > lim ? ` · ${L('معروض أحدث', 'showing latest')} ${N(lim)} <button class="btn sm" data-act="jeMore">${L('اعرض أكتر', 'Show more')}</button>` : ''}</p>` + (E.length ? E.map(e => `<div class="card" style="padding:12px 14px"><div class="bar" style="margin:0 0 6px"><b class="grow">${esc(e.d)}</b><span class="num mut">${esc(e.doc || '')}</span> ${e.date === '0000' ? '' : D(e.date)} ${e.st ? stPill(e.st) : ''}</div>${e.tx && typeof whoTx === 'function' ? `<div class="note" style="margin:-2px 0 6px">${whoTx(e.tx)}</div>` : ''}
      ${table([{ h: L('الحساب', 'Account') }, { h: L('مدين', 'Dr'), n: 1 }, { h: L('دائن', 'Cr'), n: 1 }], e.l.map(([a, dr, cr]) => `<tr>${td(`<span class="num">${a}</span> ${coaName(a)}`)}${td(dr ? M(dr) : '', 1)}${td(cr ? M(cr) : '', 1)}</tr>`))}</div>`).join('') : empty(L('لا توجد قيود', 'No entries')));
  },
  tree() {
    return `<p class="sub">${L('وفق معيار المحاسبة المصري (48). ✦ = حسابات أُضيفت لاستيعاب القروض والفوائد والتسويات بين المشروعات.', 'Per Egyptian Accounting Standard 48. ✦ = added to hold loans, interest and inter-project settlements.')}</p>
    <p class="sub">${L('مراكز التكلفة: 01 سكني · 02 مولات تجارية · 03 الإدارة العامة ← المشروع ← المرحلة / العمارة / الوحدة.', 'Cost centres: 01 residential · 02 malls · 03 head office → project → phase / building / unit.')}</p>
    ${table([{ h: L('الكود', 'Code') }, { h: L('الحساب', 'Account') }], COA.map(r => `<tr>${td(`<span class="num">${r[0]}</span>`)}<td class="l${r[1]}">${L(r[2], r[3])}</td></tr>`), '', 'tree')}`;
  }
};

['jeP', 'jeK', 'jeF', 'jeT'].forEach(k => ACT[k] = el => { Q[k] = el.value; Q.jeN = 0; render(); });
ACT.jeMore = () => { Q.jeN = (+Q.jeN || 200) + 400; render(); };

/* ================= REPORTS & KPIs ================= */
VIEWS.reports = {
  t: ['<b>التقارير</b> ومؤشرات الأداء', '<b>Reports</b> & KPIs'],
  render() {
    const t = curTab('reports', 'kpi');
    return tabs('reports', [['kpi', L('مؤشرات الإدارة العليا', 'Executive KPIs')], ['aging', L('أعمار الديون', 'Aging')], ['cf', L('التدفقات المتوقعة', 'Cash flow forecast')], ['stmt', L('كشف حساب عميل', 'Customer statement')]]) + this[t]();
  },
  kpi() {
    const cons = list('contracts').filter(c => c.status !== 'cancelled').map(contractStats);
    const due = sum(cons, c => c.dueNow), paid = sum(cons, c => c.paid);
    const ps = list('projects').filter(p => +p.budget);
    const camExp = sum(list('cam'), c => c.amount), camInv = sum(list('invoices'), v => v.cam);
    const leasable = list('units').filter(u => u.type && u.type !== 'res'); const leased = leasable.filter(u => u.status === 'leased');
    const fc = forecast(3), cash = sum(list('accounts'), a => accBal(a) * fx(a));
    const liq = cash + sum(fc, x => x.in - x.out);
    return `<div class="kpis">${kpi(L('كفاءة التحصيل', 'Collection rate'), P(due ? paid / due * 100 : 100), `${N(paid)} / ${N(due)}`, true)}
      ${kpi(L('معدل الإشغال بالمول', 'Mall occupancy'), leasable.length ? P(leased.length / leasable.length * 100) : '—', `${leased.length} / ${leasable.length}`)}
      ${kpi(L('استرداد مصروفات التشغيل', 'CAM recovery'), camExp ? P(camInv / camExp * 100) : '—', `${N(camInv)} / ${N(camExp)}`)}
      ${kpi(L('السيولة المتوقعة بعد 90 يوم', 'Liquidity in 90 days'), `<span class="${liq < 0 ? 'bad' : ''}">${N(liq)}</span>`)}</div>
    <div class="card"><h2>${L('انحراف التكلفة لكل مشروع', 'Cost variance by project')}</h2>${ps.length ? bars(ps.map(p => { const a = sum(list('txns').filter(t => t.pid === p.id && (t.cat === 'construction' || t.cat === 'land') && t.dir === 'out'), egp); return { label: `${esc(p.id)} · ${L('موازنة', 'budget')} ${N(p.budget)}`, a, b: +p.budget, right: P((a - p.budget) / p.budget * 100) }; })) + `<div class="legend"><span style="--c:var(--brand)">${L('الفعلي', 'Actual')}</span><span style="--c:var(--gold)">${L('الموازنة', 'Budget')}</span></div>`
      : empty(L('أدخل الموازنة التقديرية في بيانات المشروع لعرض الانحراف', 'Enter a budget on the project to see variance'))}</div>`;
  },
  aging() {
    const rows = aging(); const B = [L('0–30 يوم', '0–30 days'), L('31–60', '31–60'), L('61–90', '61–90'), L('أكثر من 90', '90+')];
    return `<div class="kpis">${B.map((b, i) => kpi(b, M(sum(rows.filter(r => r.b === i), r => r.c ? r.i.a : r.inv.total)), '', i === 3)).join('')}${kpi(L('غرامات تأخير محتسبة', 'Late penalties'), M(sum(rows, r => r.pen)))}</div>
    ${rows.length ? table([{ h: L('العميل / المستأجر', 'Customer / tenant') }, { h: L('الوحدة', 'Unit') }, { h: L('الاستحقاق', 'Due') }, { h: L('أيام التأخير', 'Days late'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الغرامة', 'Penalty'), n: 1 }, { h: L('الفئة', 'Bucket') }],
      rows.sort((a, b) => b.days - a.days).map(r => `<tr>${td(`<b>${esc(r.c ? get('customers', r.c.cust)?.name : r.l?.tenant)}</b>`)}${td(esc(r.c ? `${r.c.pid} · ${get('units', r.c.unit)?.code || ''}` : r.inv.period))}${td(D(r.c ? r.i.d : r.inv.due))}${td(`<span class="num bad">${r.days}</span>`, 1)}${td(M(r.c ? r.i.a : r.inv.total), 1)}${td(M(r.pen), 1)}${td(B[r.b])}</tr>`), '', 'stack') : empty(L('لا توجد متأخرات', 'No arrears'))}`;
  },
  cf() {
    const fc = forecast(12), cash = sum(list('accounts'), a => accBal(a) * fx(a)); let run = cash;
    return `<p class="sub">${L('يبدأ من الرصيد النقدي الحالي', 'Starts from current cash')} ${M(cash)}. ${L('الداخل: أقساط العملاء غير المحصلة + إيجارات العقود السارية شاملة الضريبة. الخارج: أقساط الالتزامات + الشيكات الصادرة.', 'In: unpaid customer installments + active lease rents incl. VAT. Out: obligation installments + issued cheques.')}</p>
    ${table([{ h: L('الشهر', 'Month') }, { h: L('الداخل', 'In'), n: 1 }, { h: L('الخارج', 'Out'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }, { h: L('الرصيد المتوقع', 'Projected balance'), n: 1 }],
      fc.map(x => { run += x.in - x.out; return `<tr>${td(`<span class="num">${x.k}</span>`)}${td(M(x.in), 1)}${td(M(x.out), 1)}${td(`<span class="num ${x.in - x.out < 0 ? 'bad' : ''}">${N(x.in - x.out)}</span>`, 1)}${td(`<b class="num ${run < 0 ? 'bad' : 'br'}">${N(run)}</b>`, 1)}</tr>`; }), '', 'stack')}`;
  },
  stmt() {
    const cs = list('contracts'); const id = Q.stc && get('contracts', Q.stc) ? Q.stc : cs[0]?.id; if (!id) return empty(L('لا توجد عقود', 'No contracts'));
    const c = get('contracts', id), s = contractStats(c);
    let bal = 0;
    return `<div class="bar"><select style="max-width:360px" data-chg="stc">${opt(cs.map(k => [k.id, `${get('customers', k.cust)?.name || ''} · ${k.pid} ${get('units', k.unit)?.code || ''}`]), id)}</select></div>
    <div class="kpis">${kpi(L('قيمة التعاقد', 'Contract'), M(s.total), '', true)}${kpi(L('المسدد', 'Paid'), M(s.paid))}${kpi(L('المتبقي', 'Remaining'), M(s.rest))}${kpi(L('المتأخر', 'Overdue'), M(s.overdue))}</div>
    ${table([{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Description') }, { h: L('مستحق', 'Due'), n: 1 }, { h: L('مسدد', 'Paid'), n: 1 }, { h: L('الأقساط المستحقة', 'Installments due'), n: 1 }],
      (c.inst || []).map(i => { bal += (i.d <= TODAY ? +i.a : 0) - (i.s === 'paid' ? +i.a : 0); return `<tr>${td(D(i.d))}${td(lab(KINDS, i.k))}${td(M(i.a), 1)}${td(i.s === 'paid' ? M(i.a) : '', 1)}${td(`<span class="num ${bal > 0 ? 'bad' : ''}">${N(bal)}</span>`, 1)}</tr>`; }), '', 'stack')}
    <p class="note">${L('بوابة العميل والمستأجر المستقلة تحتاج حسابات دخول منفصلة لكل عميل؛ هذا الكشف يُرسل للعميل يدوياً في المرحلة الحالية.', 'A separate customer/tenant portal needs its own logins; for now this statement is sent to the customer by hand.')}</p>`;
  }
};
ACT.stc = el => { Q.stc = el.value; render(); };

/* ================= AUDIT & SETTINGS ================= */
VIEWS.audit = {
  t: ['سجل <b>التدقيق</b> والصلاحيات', '<b>Audit</b> & access'],
  render() {
    const a = list('audit').sort((x, y) => (y.at || '').localeCompare(x.at || ''));
    const ids = [...new Set(a.map(x => x.by).filter(Boolean))];
    const role = CAN.owner ? L('المالك = المدير المالي', 'Owner = finance manager') : CAN.approve ? L('محرر = مراجع ومعتمد', 'Editor = reviewer') : CAN.write ? L('مساهم = إدخال بيانات', 'Contributor = data entry') : L('عرض فقط', 'View only');
    if (window.LOCAL) return `<div class="card"><h2>${L('النسخة المحلية', 'Local edition')}</h2><p class="sub">${L('مستخدم واحد على هذا الجهاز بصلاحية المدير المالي الكاملة. النسخ الاحتياطي والاستعادة وسجل التعديلات في شاشة', 'One user on this computer with full finance-manager rights. Backup, restore and change history are on the')} <a href="#backup" class="br">${L('النسخ الاحتياطي والسجل', 'Backup & history')}</a>.</p></div>
    <div class="card"><h2>${L('سجل التدقيق', 'Audit trail')} <small>${L('آخر 400 عملية', 'latest 400 actions')}</small></h2>${a.length ? table([{ h: L('الوقت', 'Time') }, { h: L('العملية', 'Action') }, { h: L('الجدول', 'Table') }, { h: L('البيان', 'Detail') }], a.slice(0, 400).map(x => `<tr>${td(`<span class="num">${esc(fmtT(x.at))}</span>`)}${td(esc(x.action))}${td(esc(x.col))}${td(esc(x.s || x.ref) + (x.chg ? `<br><span class="sub">${Object.entries(x.chg).map(([k, v]) => `${esc(k)}: ${esc(v[0])} ← ${esc(v[1])}`).join(' · ')}</span>` : ''))}</tr>`), '', 'stack') : empty(L('لا توجد عمليات مسجلة', 'No actions logged'))}</div>`;
    return `<div class="grid2"><div class="card"><h2>${L('مصفوفة الصلاحيات', 'Access matrix')}</h2><p class="sub">${L('تُدار من زر المشاركة في الصفحة.', 'Managed from the page Share button.')} ${L('صلاحيتك', 'Your role')}: <span class="role">${role}</span></p>
      ${table([{ h: L('المستوى في المشاركة', 'Share level') }, { h: L('الدور', 'Role') }, { h: L('يستطيع', 'Can') }], [
        `<tr>${td('Contributor')}${td(L('إدخال بيانات', 'Data entry'))}${td(L('إنشاء مسودات السندات والعقود والمستخلصات', 'Create draft vouchers, contracts, certificates'))}</tr>`,
        `<tr>${td('Editor')}${td(L('مراجع / معتمد', 'Reviewer'))}${td(L('اعتماد المستندات؛ لا يمكن حذف أي مستند بعد اعتماده', 'Approve; approved records cannot be deleted'))}</tr>`,
        `<tr>${td('Owner')}${td(L('المدير المالي', 'Finance manager'))}${td(L('فك الاعتماد فقط', 'The only one who can unapprove'))}</tr>`,
        `<tr>${td('Viewer')}${td(L('الإدارة العليا / المراجع الخارجي', 'Management / auditor'))}${td(L('عرض فقط', 'View only'))}</tr>`])}</div>
    <div class="card"><h2>${L('النسخ الاحتياطي والتشغيل المتوازي', 'Backup & parallel run')}</h2><p class="sub">${L('البيانات محفوظة على خوادم Claude وتبقى بعد كل تحديث. نزّل نسخة JSON كاملة دورياً، وشغّل النظام بالتوازي مع الشيتات الحالية لمدة شهرين قبل الاعتماد الكامل.', 'Data lives on Claude servers and survives every update. Download a full JSON copy regularly, and run in parallel with the current sheets for two months before full cut-over.')}</p>
      <button class="btn pri" data-act="backup">${L('تنزيل نسخة احتياطية', 'Download backup')}</button>${!window.LOCAL && CAN.owner ? ` <button class="btn" data-act="restoreBackup">${L('رفع نسخة احتياطية (من الجهاز)', 'Load a backup file')}</button>` : ''}</div></div>
    <div class="card"><h2>${L('سجل التدقيق', 'Audit trail')} <small>${L('آخر 400 عملية', 'latest 400 actions')}</small></h2>
      ${a.length ? table([{ h: L('الوقت', 'Time') }, { h: L('المستخدم', 'User') }, { h: L('العملية', 'Action') }, { h: L('الجدول', 'Table') }, { h: L('البيان', 'Detail') }],
        a.slice(0, 400).map(x => `<tr>${td(`<span class="num">${esc(fmtT(x.at))}</span>`)}${td(uname(x.by))}${td(esc(x.action))}${td(esc(x.col))}${td(esc(x.s || x.ref) + (x.chg ? `<br><span class="sub">${Object.entries(x.chg).map(([k, v]) => `${esc(k)}: ${esc(v[0])} ← ${esc(v[1])}`).join(' · ')}</span>` : ''))}</tr>`), '', 'stack') : empty(L('لا توجد عمليات مسجلة', 'No actions logged'))}</div>`;
  }
};
ACT.backup = async () => {
  if (typeof canExport === 'function' && !canExport()) return toast(L('تصدير الملفات مش من صلاحيتك — اطلبها من المدير', 'Exporting files is not in your permissions'));
  const dl = await claude.use('downloads'); if (!dl) return toast(L('التنزيل غير متاح هنا', 'Downloads are not available here'));
  const out = {}; COLS.forEach(c => (out[c] = S[c]));
  try { await dl.save({ filename: `crown-erp-backup-${TODAY}.json`, data: JSON.stringify(out, null, 1) }); log('backup', 'all', TODAY, {}); } catch (e) { toast(L('لم يتم التنزيل', 'Download cancelled')); }
};
