'use strict';
const ACT = {};      // click actions: data-act="name"
const TAB = {};      // current tab per view
const Q = {};        // search/filter state
const VIEWS = {};
const tabs = (v, items) => `<div class="tabs" role="tablist">${items.map(([k, t]) => `<button role="tab" data-act="tab" data-v="${v}" data-t="${k}" aria-selected="${(TAB[v] || items[0][0]) === k}">${t}</button>`).join('')}</div>`;
ACT.tab = el => { TAB[el.dataset.v] = el.dataset.t; render(); };
const curTab = (v, d) => TAB[v] || d;
const wbtn = (act, label, attrs = '', cls = 'pri') => `<button class="btn ${cls}" data-act="${act}" ${attrs} ${CAN.write ? '' : 'disabled'}>${label}</button>`;

/* ================= DASHBOARD ================= */
VIEWS.dash = {
  t: ['لوحة <b>المتابعة</b>', '<b>Overview</b>'],
  render() {
    const fp = Q.dashP && get('projects', Q.dashP) ? Q.dashP : '', inP = x => !fp || x.pid === fp;
    const filt = `<div class="bar"><label class="f" style="max-width:340px">${L('عرض', 'Show')}<select data-chg="dashP"><option value="">${L('كل الشركة — كل المشروعات', 'Whole company — all projects')}</option>${projOpts(fp)}</select></label></div>`;
    if (fp) return filt + this.one(fp);
    const f = projectFlows();
    const cash = sum(list('accounts'), a => accBal(a) * fx(a));
    const cons = list('contracts').filter(c => c.status !== 'cancelled').map(contractStats);
    const overdue = sum(cons, c => c.overdue);
    const paid = sum(cons, c => c.paid), dueNow = sum(cons, c => c.dueNow);
    const vend = list('vendors').map(vendorStats);
    const payable = -sum(vend.filter(v => v.net < 0), v => v.net);
    const in90 = addD(TODAY, 90);
    // obligations = loan / liability installments + our cheques still to be cashed (issued, or bounced and still owed)
    const lia90 = sum(liabItems().filter(x => !x.s.paid && x.s.d <= in90), x => x.amt) + sum(list('cheques').filter(q => q.dir === 'out' && ['issued', 'bounced'].includes(q.status) && (q.due || '') <= in90), q => +q.amount || 0);
    const fc = forecast(6);
    const mx = Math.max(1, ...fc.map(x => Math.max(x.in, x.out)));
    const mname = k => { const [y, m] = k.split('-'); return new Date(+y, +m - 1, 1).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn', { month: 'short', year: '2-digit' }); };
    const projs = list('projects').sort((a, b) => a.id.localeCompare(b.id));
    const soon = [...liabItems().filter(x => !x.s.paid && x.s.d <= addD(TODAY, 30)).map(x => ({ d: x.s.d, t: esc(x.l.creditor), s: `${lab(LIAB_T, x.l.type)} · ${L('قسط رقم', 'Installment')} ${esc(x.s.n ?? x.i + 1)}`, a: x.amt })),
      ...list('cheques').filter(q => q.dir === 'out' && ['issued', 'bounced'].includes(q.status) && q.due <= addD(TODAY, 30)).map(q => ({ d: q.due, t: esc(q.party), s: `${L('شيك صادر رقم', 'Cheque out no.')} ${esc(q.no)}`, a: q.amount }))].sort((a, b) => a.d.localeCompare(b.d));
    return filt + `<div class="kpis">
      ${kpi(L('صافي الرصيد النقدي', 'Net cash position'), M(cash), L('كل الخزائن والبنوك بالجنيه', 'All cash & banks in EGP'), true)}
      ${(() => { const r = k => f.rows.find(x => x.cat === k) || { in: 0, out: 0 }, sl = r('sales'), pr = r('partners'); return `${kpi(L('تحصيلات العملاء', 'Customer collections'), M(sl.in - sl.out), L(`كل الداخل: ${N(f.in)} (فيه إيداعات شركاء وقروض وغيره)`, `All money in: ${N(f.in)}`))}
      ${kpi(L('إجمالي المنصرف', 'Total payments'), M(f.out), L(`منه مسحوبات شركاء: ${N(pr.out)}`, `incl. partner draws: ${N(pr.out)}`))}`; })()}
      ${kpi(L('متأخرات العملاء', 'Customer arrears'), `<span class="${overdue ? 'bad' : ''}">${N(overdue)}</span>`, L('كفاءة التحصيل ', 'Collection rate ') + P(dueNow ? paid / dueNow * 100 : 100))}
      ${kpi(L('مستحق للموردين والمقاولين', 'Owed to vendors'), M(payable))}
      ${kpi(L('التزامات خلال 90 يوم', 'Obligations, next 90 days'), M(lia90))}
      ${companyFees() ? kpi(L('عمولات الشركة من المشروعات', 'Company fees from projects'), M(companyFees()), L('تتحسب تلقائياً من التحصيلات', 'Computed from collections')) : ''}
    </div>
    <div class="grid2">
      <div class="card"><h2>${L('التدفقات النقدية المتوقعة', 'Cash flow forecast')} <small>${L('6 أشهر', '6 months')}</small></h2>
        <p class="sub">${L('أقساط العملاء والإيجارات مقابل أقساط الالتزامات والشيكات الصادرة. المتأخرات تُحسب في الشهر الحالي.', 'Customer installments and rents against obligations and issued cheques. Arrears fall in the current month.')}</p>
        <div class="cf">${fc.map(x => `<div class="m" title="${N(x.in)} / ${N(x.out)}"><i style="height:${x.in / mx * 100}%"></i><i class="o" style="height:${x.out / mx * 100}%"></i></div>`).join('')}</div>
        <div class="cfl">${fc.map(x => `<div>${esc(mname(x.k))}<br><span class="num br">${Mm(x.in - x.out)}</span></div>`).join('')}</div>
        <div class="legend"><span style="--c:var(--brand)">${L('داخل', 'In')}</span><span style="--c:var(--gold)">${L('خارج', 'Out')}</span><span>${L('الرقم = الصافي', 'Figure = net')}</span></div>
      </div>
      <div class="card"><h2>${L('مدفوعات علينا: متأخرة ومستحقة خلال 30 يوم', 'We pay: overdue and due in 30 days')}</h2>
        ${soon.length ? `<div class="dlh"><span>${L('متأخر', 'Overdue')}: <b class="num">${N(sum(soon.filter(s => s.d < TODAY), s => s.a))}</b></span><span>${L('قادم', 'Upcoming')}: <b class="num">${N(sum(soon.filter(s => s.d >= TODAY), s => s.a))}</b></span></div>` + dueList(soon.slice(0, 10)) + (soon.length > 10 ? `<p class="note" style="margin-top:8px"><a href="#liabs" class="br">${L('عرض الكل', 'See all')} (${soon.length})</a></p>` : '') : empty(L('لا توجد استحقاقات قريبة', 'Nothing due soon'))}
      </div>
    </div>
    ${(cin => cin.length ? `<div class="card"><h2>${L('أقساط العملاء: متأخرة ومستحقة خلال 30 يوم', 'Customer installments: overdue and due in 30 days')} <a class="btn sm" href="#sales/inst" style="margin-inline-start:8px">${L('الأقساط والتحصيل', 'Installments')}</a></h2>
      <div class="dlh"><span>${L('متأخر', 'Overdue')}: <b class="num bad">${N(sum(cin.filter(x => x.d < TODAY), x => x.a))}</b></span><span>${L('قادم', 'Upcoming')}: <b class="num">${N(sum(cin.filter(x => x.d >= TODAY), x => x.a))}</b></span></div>${dueList(cin.slice(0, 8))}</div>` : '')(
      list('contracts').filter(c => c.status !== 'cancelled').flatMap(c => (c.inst || []).filter(i => i.s !== 'paid' && i.s !== 'cheque' && i.d && i.d <= addD(TODAY, 30)).map(i => ({ d: i.d, t: esc(get('customers', c.cust)?.name || c.custName || ''), s: `${esc(c.pid)} · ${esc(get('units', c.unit)?.code || '')}`, a: +i.a || 0 }))).sort((a, b) => a.d.localeCompare(b.d)))}
    <div class="card"><h2>${L('موقف المشروعات', 'Projects at a glance')}</h2>
      ${projs.length ? table([{ h: L('المشروع', 'Project') }, { h: L('القطاع', 'Sector') }, { h: L('تم التحصيل', 'Collected'), n: 1 }, { h: L('تم الصرف', 'Paid out'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }],
        projs.map(p => { const pf = projectFlows(p.id); return `<tr class="click" data-act="openProject" data-id="${esc(p.id)}">${td(`<b>${esc(p.id)}</b> ${esc(p.name)}`)}${td(lab(SECTORS, p.sector))}${td(M(pf.in), 1)}${td(M(pf.out), 1)}${td(`<span class="num ${pf.net < 0 ? 'bad' : 'br'}">${N(pf.net)}</span>`, 1)}</tr>`; }),
        `${td(L('الإجمالي (شامل الإدارة العامة)', 'Total (incl. head office)'))}${td('')}${td(M(f.in), 1)}${td(M(f.out), 1)}${td(M(f.net), 1)}`, 'stack') : empty(L('لا توجد مشروعات بعد', 'No projects yet'))}
    </div>`;
  }
};
ACT.openProject = el => { TAB.projects = 'one'; Q.project = el.dataset.id; location.hash = 'projects'; render(); };

/* ================= PROJECTS ================= */
VIEWS.projects = {
  t: ['<b>المشروعات</b> ومراكز التكلفة', '<b>Projects</b> & cost centres'],
  render() {
    if (typeof PJ !== 'undefined' && PJ.open) return pjPanel();
    const ps = list('projects').sort((a, b) => a.id.localeCompare(b.id));
    const busy = ps.map(p => [p.id, list('txns').filter(t => t.pid === p.id).length]).sort((a, b) => b[1] - a[1]);
    const pid = Q.project && get('projects', Q.project) ? Q.project : busy[0]?.[0];
    if (!ps.length) return empty(L('أضف أول مشروع، أو استورد مشروع كامل من ملف Excel', 'Add the first project, or import a whole project from Excel'), wbtn('editProject', L('+ مشروع', '+ Project')) + ' ' + wbtn('pjStart', L('استيراد مشروع من Excel', 'Import project from Excel'), '', ''));
    const p = get('projects', pid);
    const f = projectFlows(pid);
    const order = ['land', 'partners', 'sales', 'commission', 'salesExp', 'construction', 'rent', 'tax', 'loan', 'admin', 'interco', 'deposit', 'other'];
    const rows = f.rows.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
    const cons = PTX().filter(t => t.pid === pid && t.cat === 'construction' && t.dir === 'out');
    const subs = Object.entries(by(cons, t => t.sub || L('غير مصنف', 'Uncategorised'))).map(([k, a]) => ({ k, v: sum(a, egp) })).sort((a, b) => b.v - a.v);
    const units = list('units').filter(u => u.pid === pid);
    const sold = list('contracts').filter(c => c.pid === pid && c.status !== 'cancelled');
    const contracted = sum(sold, c => +c.price || 0), collectedC = sum(sold.map(contractStats), s => s.paid);
    return `<div class="bar"><select style="max-width:340px" data-chg="pickProject">${projOpts(pid)}</select><span class="grow"></span>
      ${CAN.owner ? `<button class="btn" data-act="genSalesTx" data-p="${esc(pid)}">${L('سندات تحصيل للأقساط المدفوعة', 'Receipts for paid instalments')}</button> ` : ''}${wbtn('landTx', L('ثمن أرض', 'Land price'), `data-p="${esc(pid)}"`, '')} ${wbtn('partnerTx', L('مسحوبات / إيداع شريك', 'Partner draw / deposit'), `data-p="${esc(pid)}"`, '')} ${wbtn('pjStart', L('استيراد مشروع من Excel', 'Import project from Excel'), '', '')} ${wbtn('editProject', L('تعديل المشروع', 'Edit project'), `data-id="${esc(pid)}"`, '')} ${wbtn('editProject', L('+ مشروع', '+ Project'))}</div>
    <div class="kpis">
      ${kpi(L('صافي الرصيد النقدي المتاح', 'Net cash available'), M(f.net), `${esc(p.id)} · ${lab(SECTORS, p.sector)}${p.region ? ' · ' + esc(p.region) : ''}`, true)}
      ${kpi(L('تم التحصيل', 'Collected'), M(f.in))}${kpi(L('تم الصرف', 'Paid out'), M(f.out))}
      ${kpi(L('المبيعات التعاقدية', 'Contracted sales'), M(contracted), `${L('محصّل منها', 'collected')} ${N(collectedC)}`)}
      ${kpi(L('الوحدات', 'Units'), `<span class="num">${units.length}</span>`, `${units.filter(u => u.status === 'sold').length} ${L('مباع', 'sold')} · ${units.filter(u => u.status === 'available').length} ${L('متاح', 'available')}`)}
    </div>
    <div class="grid2"><div class="card"><h2>${L('موقف المشروع (تحصيل / صرف)', 'Project cash position')}</h2><p class="sub">${L('من سندات القبض والصرف المعتمدة والمسودة', 'From all receipt and payment vouchers')}</p>
      ${rows.length ? table([{ h: L('البند الرئيسي', 'Main item') }, { h: L('تم التحصيل', 'Collected'), n: 1 }, { h: L('تم الصرف', 'Paid'), n: 1 }, { h: L('صافي الحركة', 'Net'), n: 1 }],
        rows.map(r => `<tr>${td(cat(r.cat))}${td(M(r.in), 1)}${td(r.out ? `<span class="num">-${N(r.out)}</span>` : M(0), 1)}${td(`<span class="num ${r.in - r.out < 0 ? 'bad' : 'ok'}">${N(r.in - r.out)}</span>`, 1)}</tr>`),
        `${td(L('الإجمالي العام للمشروع', 'Project total'))}${td(M(f.in), 1)}${td(`<span class="num">-${N(f.out)}</span>`, 1)}${td(M(f.net), 1)}`, 'stack') : empty(L('لا توجد حركات بعد', 'No movements yet'))}
    </div>
    ${p.sector !== 'hq' && (feePct(pid) || hqAlloc(pid)) ? (() => { const fee = projectFee(pid), hq = hqAlloc(pid), lo = (f.net - sum(rows.filter(r => r.cat === 'partners'), r => r.in - r.out) - fee - hq) * (+p.loPct || 0) / 100; return `<div class="card"><h2>${L('الخصومات الآلية قبل التوزيع على الشركاء', 'Automatic deductions before partner distribution')}</h2>
      <div class="calc"><div><span>${L('صافي التدفق التشغيلي (بدون حركة الشركاء)', 'Operating net (excl. partner movements)')}</span><b class="num">${N(f.net - sum(rows.filter(r => r.cat === 'partners'), r => r.in - r.out))}</b></div>
      ${fee ? `<div><span>${L('عمولة الشركة', 'Company fee')} ${P(feePct(pid))} ${L('من متحصلات المبيعات', 'of sales collections')}</span><b class="num bad">-${N(fee)}</b></div>` : ''}
      ${hq ? `<div><span>${L('نصيب المشروع من مصروفات الإدارة العامة', 'Share of head-office costs')} (${P(allocWeights()[pid] * 100)} · ${esc(L(ALLOC[POLICY().alloc][0], ALLOC[POLICY().alloc][1]))})</span><b class="num bad">-${N(hq)}</b></div>` : ''}
      ${lo ? `<div><span>${L('حصة مالك الأرض', 'Landowner share')} ${P(p.loPct)}</span><b class="num bad">-${N(lo)}</b></div>` : ''}
      <div class="t"><span>${L('المتاح للتوزيع على الشركاء', 'Distributable to partners')}</span><b class="num">${N(f.net - sum(rows.filter(r => r.cat === 'partners'), r => r.in - r.out) - fee - hq - lo)}</b></div></div>
      <p class="note">${L('العمولة والتحميل بيتحسبوا لحظياً مع كل تحصيل أو مصروف إداري، ولهم قيود آلية (3301 / 4305) في شجرة الحسابات.', 'Fee and allocation update with every collection or head-office expense, with automatic journal entries (3301 / 4305).')}</p></div>`; })() : ''}
    <div class="card"><h2>${L('توزيع المصروفات الإنشائية', 'Construction spend by item')}</h2><p class="sub">${L('مجمّع من بند المصروفات الإنشائية', 'Grouped from construction payments')} · ${M(sum(subs, s => s.v))}</p>
      ${subs.length ? bars(subs.slice(0, 12).map(s => ({ label: esc(s.k), a: s.v, right: N(s.v) }))) : empty(L('لا توجد مصروفات إنشائية', 'No construction spend'))}</div></div>
    <div class="card"><div class="bar"><h2 class="grow">${L('الأوراق القانونية للمشروع', 'Project legal papers')} <small>${N(attList(p).length)}</small></h2>${attBtn('projects', p, L('عرض / رفع', 'View / upload'))}</div>
      ${attList(p).length ? `<div class="note">${attList(p).slice(-6).map(a => esc((a.k ? a.k + ': ' : '') + (a.n || ''))).join(' · ')}</div>` : `<p class="note">${L('ارفع ترخيص البناء وعقد الأرض والتوكيلات والرسومات المعتمدة هنا.', 'Upload permits, land contract, powers of attorney and approved drawings here.')}</p>`}</div>
    <div class="card"><div class="bar"><h2 class="grow">${L('نسب الشراكة', 'Partnership shares')}${p.sharesFrom ? ` <small>${L('من', 'from')} ${D(p.sharesFrom)}</small>` : ''}</h2><button class="btn sm pri" data-act="editShares" data-id="${esc(p.id)}" ${CAN.approve ? '' : 'disabled'}>${L('تعديل النسب', 'Edit shares')}</button></div>
      ${(p.shares || []).length ? table([{ h: L('الشريك', 'Partner') }, { h: L('النسبة', 'Share'), n: 1 }], (p.shares || []).map(s => `<tr>${td(esc(get('partners', s.partner)?.name || s.partner))}${td(`<span class="num">${P(s.pct)}</span>`, 1)}</tr>`),
        `${td(L('الإجمالي', 'Total'))}${td(`<span class="num ${Math.abs(sum(p.shares, s => s.pct) - 100) > .01 ? 'bad' : ''}">${P(sum(p.shares, s => s.pct))}</span>`, 1)}`) : empty(L('لم تُحدد نسب الشركاء', 'No partner shares set'))}
      ${p.loPct ? `<p class="note" style="margin-top:8px">${L('حصة مالك الأرض', 'Landowner share')}: <b class="num">${P(p.loPct)}</b> — ${esc(p.lo || '')}</p>` : ''}</div>`;
  }
};
VIEWS.dash.one = function (pid) {
  const p = get('projects', pid), f = projectFlows(pid);
  const cons = list('contracts').filter(c => c.pid === pid && c.status !== 'cancelled'), cs = cons.map(contractStats);
  const overdue = sum(cs, c => c.overdue), paid = sum(cs, c => c.paid), dueNow = sum(cs, c => c.dueNow), rest = sum(cs, c => c.rest);
  const vids = new Set([...list('certs').filter(c => c.pid === pid).map(c => c.vendor), ...list('vendors').filter(v => v.pid === pid).map(v => v.id)]);
  const vend = list('vendors').filter(v => vids.has(v.id)).map(v => ({ v, s: vendorStats(v) })), payable = -sum(vend.filter(x => x.s.net < 0), x => x.s.net);
  const lia = liabItems().filter(x => x.l.pid === pid && !x.s.paid);
  const pr = partnerRows(pid);
  const soon = [...cons.flatMap(c => (c.inst || []).filter(i => i.s !== 'paid' && i.d <= addD(TODAY, 30)).map(i => ({ d: i.d, t: esc(get('customers', c.cust)?.name || c.custName || ''), s: `${L('قسط', 'Installment')} · ${esc(get('units', c.unit)?.code || '')}`, a: +i.a || 0 }))),
    ...lia.filter(x => x.s.d <= addD(TODAY, 30)).map(x => ({ d: x.s.d, t: esc(x.l.creditor), s: lab(LIAB_T, x.l.type), a: x.amt }))].sort((a, b) => a.d.localeCompare(b.d));
  return `<div class="kpis">${kpi(L('صافي رصيد المشروع', 'Project net cash'), M(f.net), `${esc(pid)} · ${lab(SECTORS, p.sector)}`, true)}${kpi(L('تم التحصيل', 'Collected'), M(f.in))}${kpi(L('تم الصرف', 'Paid out'), M(f.out))}
    ${kpi(L('متأخرات العملاء', 'Customer arrears'), `<span class="${overdue ? 'bad' : ''}">${N(overdue)}</span>`, L('كفاءة التحصيل ', 'Collection rate ') + P(dueNow ? paid / dueNow * 100 : 100))}${kpi(L('المتبقي على العملاء', 'Still due from customers'), M(rest))}
    ${kpi(L('مستحق للمقاولين والموردين', 'Owed to vendors'), M(payable))}${kpi(L('التزامات قائمة', 'Open obligations'), M(sum(lia, x => x.amt)))}${projectFee(pid) ? kpi(L('عمولة الشركة', 'Company fee'), M(projectFee(pid)), P(feePct(pid))) : ''}</div>
    <div class="grid2"><div class="card"><h2>${L('أرصدة الشركاء في المشروع', 'Partner balances in the project')}</h2>${pr.length ? table([{ h: L('الشريك', 'Partner') }, { h: L('النسبة', 'Share'), n: 1 }, { h: L('النصيب', 'Share of net'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }], pr.map(r => `<tr>${td(esc(get('partners', r.partner)?.name || r.partner))}${td(P(r.pct), 1)}${td(M(r.share), 1)}${td(`<b class="${r.bal < 0 ? 'bad' : 'br'}">${N(r.bal)}</b>`, 1)}</tr>`), '', 'stack') : empty(L('لا توجد نسب شركاء', 'No partner shares'))}</div>
    <div class="card"><h2>${L('المتأخرات واستحقاقات الـ 30 يوم', 'Overdue and due in 30 days')}</h2>${soon.length ? dueList(soon.slice(0, 10)) : empty(L('لا توجد استحقاقات قريبة', 'Nothing due soon'))}</div></div>
    <div class="card"><h2>${L('المقاولين والموردين', 'Contractors & vendors')}</h2>${vend.length ? table([{ h: L('المورد', 'Vendor') }, { h: L('الأعمال', 'Work'), n: 1 }, { h: L('المدفوع', 'Paid'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }], vend.sort((a, b) => b.s.gross - a.s.gross).slice(0, 15).map(x => `<tr>${td(esc(x.v.name))}${td(M(x.s.gross), 1)}${td(M(x.s.paid), 1)}${td(`<b class="${x.s.net < 0 ? 'bad' : ''}">${N(x.s.net)}</b>`, 1)}</tr>`), '', 'stack') : empty(L('لا يوجد موردين مرتبطين', 'No linked vendors'))}</div>`;
};
ACT.dashP = el => { Q.dashP = el.value; render(); };
ACT.pickProject = el => { Q.project = el.value; render(); };
ACT.editProject = el => {
  const p = get('projects', el.dataset.id) || { shares: [] };
  const sh = (p.shares || []).map(s => `${s.partner}:${s.pct}`).join('\n');
  modal(p.id ? L('تعديل مشروع', 'Edit project') : L('مشروع جديد', 'New project'), `<div class="fg">
    ${fld('code', L('كود المشروع (مثل B77)', 'Project code (e.g. B77)'), p.id, 'text', 'req')}${fld('name', L('اسم المشروع', 'Project name'), p.name, 'text', 'req')}
    ${fld('sector', L('القطاع', 'Sector'), optMap(SECTORS, p.sector), 'select')}${fld('region', L('المنطقة', 'Region'), opt([['', L('— اختر —', '— choose —')], ...regionList(p.region).map(r => [r, r])], p.region || '') + `<option value="__new">${L('+ إضافة منطقة جديدة…', '+ Add a new region…')}</option>`, 'select')}<label class="f" data-rgnew hidden>${L('اسم المنطقة الجديدة', 'New region name')}<input name="regionNew"></label>
    ${fld('ptype', L('نوع الشراكة', 'Partnership type'), optMap(ptypeList(), ptypeOf(p)) + `<option value="__new">${L('+ إضافة نوع شراكة جديد…', '+ Add a new partnership type…')}</option>`, 'select')}<label class="f" data-ptnew hidden>${L('اسم نوع الشراكة الجديد', 'New partnership type')}<input name="ptypeNew"></label>${fld('co', L('الشركة', 'Company'), optMap(COMPANIES, coOf(p)), 'select')}
    ${fld('lo', L('مالك الأرض (مشاركة)', 'Landowner (revenue share)'), p.lo)}${fld('loPct', L('حصة مالك الأرض %', 'Landowner share %'), p.loPct, 'number')}
    ${fld('budget', L('الموازنة التقديرية (جنيه)', 'Estimated budget (EGP)'), p.budget, 'number')}${fld('feePct', L('عمولة الشركة % (تسويق وإدارة) من المتحصلات', 'Company fee % (marketing & management) of collections'), p.feePct, 'number')}
    <p class="note wide">${L('نسب الشركاء بتتعدل من زرار «تعديل النسب» في صفحة المشروع.', 'Partner shares are edited with the “Edit shares” button on the project page.')}</p></div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      const rg = f.querySelector('[name=region]'), rbox = f.querySelector('[data-rgnew]'); rg.onchange = () => { rbox.hidden = rg.value !== '__new'; if (!rbox.hidden) rbox.querySelector('input').focus(); };
      const pt = f.querySelector('[name=ptype]'), box = f.querySelector('[data-ptnew]'); pt.onchange = () => { box.hidden = pt.value !== '__new'; if (!box.hidden) box.querySelector('input').focus(); };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!o.code || !o.name) return toast(L('الكود والاسم مطلوبان', 'Code and name are required'));
        if (o.region === '__new') { const n = String(o.regionNew || '').trim(); if (!n) return toast(L('اكتب اسم المنطقة الجديدة', 'Type the new region')); if (!(await addRegion(n))) return; o.region = n; }
        if (o.ptype === '__new') { const n = String(o.ptypeNew || '').trim(); if (!n) return toast(L('اكتب اسم نوع الشراكة الجديد', 'Type the new partnership type')); o.ptype = await addPtype(n); if (!o.ptype) return; }
        if (!o.code || !o.name) return toast(L('الكود والاسم مطلوبان', 'Code and name are required'));
        const shares = p.shares || [];
        const id = o.code.trim().replace(/[^\w.\-~:@+]/g, '-');
        const { id: _i, by: _b, at: _a, ...keep } = p.id === id ? p : {};
        if (await save('projects', id, { ...keep, name: o.name, sector: o.sector, region: o.region, ptype: o.ptype, co: o.co, lo: o.lo, loPct: o.loPct, budget: o.budget, feePct: o.feePct, shares })) { dlg().close(); Q.project = id; }
      };
    });
};

/* ================= SALES & CRM ================= */
const STAGES = { lead: ['عميل محتمل', 'Lead'], eoi: ['استمارة جدية (EOI)', 'EOI paid'], client: ['عميل متعاقد', 'Contracted'], lost: ['لم يكمل', 'Lost'] };
const SOURCES = ['Facebook', 'Instagram', 'Property Finder', 'Google', L('إحالة', 'Referral'), L('زيارة المكتب', 'Walk-in'), L('سمسار', 'Broker')];
VIEWS.sales = {
  t: ['<b>المبيعات</b> والعملاء', '<b>Sales</b> & CRM'],
  render() {
    const t = curTab('sales', 'contracts');
    return tabs('sales', [['contracts', L('العقود والأقساط', 'Contracts & schedules')], ['collect', L('موقف التحصيل', 'Collection status')], ['units', L('الوحدات', 'Units')], ['leads', L('العملاء المحتملين', 'Leads')], ['comm', L('العمولات', 'Commissions')]]) + this[t]();
  },
  contracts() {
    const cs = list('contracts').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const cst = Q.cst || '';
    const head = `<div class="bar"><input class="search" placeholder="${L('بحث باسم العميل أو الوحدة', 'Search customer or unit')}" data-inp="qc" value="${esc(Q.qc || '')}"><select style="max-width:180px" data-chg="cst">${opt([['', L('كل العقود', 'All contracts')], ['live', L('سارية', 'Active')], ['cancelled', L('مفسوخة', 'Cancelled')]], cst)}</select><select style="max-width:220px" data-chg="cpid"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(Q.cpid || '')}</select><span class="grow"></span>${typeof ACT.ctTpl === 'function' && (CAN.owner || CAN.approve) ? `<button class="btn ghost" data-act="ctTpl">${L('نموذج عقد البيع', 'Contract template')}</button>` : ''}${impBtn('schedule')}${wbtn('newContract', L('+ عقد بيع', '+ Sale contract'))}${CAN.owner ? `<button class="btn" data-act="genSalesTx">${L('سندات تحصيل للأقساط المدفوعة', 'Receipts for paid instalments')}</button>` : ''}</div>`;
    const q = (Q.qc || '').trim();
    const rows = cs.filter(c => (!cst || (cst === 'cancelled') === (c.status === 'cancelled')) && (!Q.cpid || c.pid === Q.cpid)).filter(c => !q || (get('customers', c.cust)?.name || '').includes(q) || (get('units', c.unit)?.code || '').includes(q)).map(c => {
      const s = contractStats(c), u = get('units', c.unit), cu = get('customers', c.cust);
      return `<tr class="click" data-act="openContract" data-id="${esc(c.id)}">${td(`<b>${esc(cu?.name || '—')}</b>`)}${td(`${esc(c.pid)} · ${esc(u?.code || '')}`)}${td(D(c.date))}${td(M(s.total), 1)}${td(M(s.paid), 1)}${td(`<span class="num ${s.overdue ? 'bad' : ''}">${N(s.overdue)}</span>`, 1)}${td(c.status === 'cancelled' ? `<span class="pill bad">${L('مفسوخ', 'Cancelled')}</span>` : c.delivered ? `<span class="pill ok">${L('تم التسليم', 'Delivered')}</span>` : stPill(c.st))}${typeof ctPill === 'function' ? ' ' + ctPill(c) : ''}</tr>`;
    });
    return head + (rows.length ? table([{ h: L('العميل', 'Customer') }, { h: L('المشروع / الوحدة', 'Project / unit') }, { h: L('تاريخ العقد', 'Date') }, { h: L('قيمة العقد', 'Value'), n: 1 }, { h: L('المحصّل', 'Collected'), n: 1 }, { h: L('المتأخر', 'Overdue'), n: 1 }, { h: L('الحالة', 'Status') }], rows, '', 'stack') : empty(L('لا توجد عقود', 'No contracts yet')));
  },
  collect() {
    const per = Q.per || 'month', pid = Q.cpid || '';
    const items = [];
    list('contracts').filter(c => c.status !== 'cancelled' && (!pid || c.pid === pid)).forEach(c => (c.inst || []).forEach((i, n) => items.push({ c, i, n, st: instStatus(i) })));
    const key = i => per === 'month' ? ym(i.d) : `${i.d.slice(0, 4)}-Q${Math.ceil(+i.d.slice(5, 7) / 3)}`;
    const g = Object.entries(by(items, x => key(x.i))).sort((a, b) => a[0].localeCompare(b[0]));
    const tot = st => sum(items.filter(x => x.st === st), x => x.i.a);
    const upcoming = items.filter(x => x.st !== 'paid' && x.i.d >= TODAY && x.i.d <= addD(TODAY, 30)).sort((a, b) => a.i.d.localeCompare(b.i.d));
    return `<div class="bar"><select style="max-width:260px" data-chg="cpid"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select>
      <div class="seg"><button data-act="per" data-p="month" aria-pressed="${per === 'month'}">${L('شهري', 'Monthly')}</button><button data-act="per" data-p="q" aria-pressed="${per === 'q'}">${L('ربع سنوي', 'Quarterly')}</button></div></div>
    <div class="kpis">${kpi(L('تم التحصيل', 'Collected'), M(tot('paid')), '', true)}${kpi(L('شيكات تحت التحصيل', 'Cheques pending'), M(tot('cheque')))}${kpi(L('المتأخرات', 'Arrears'), `<span class="bad">${N(tot('overdue'))}</span>`)}${kpi(L('لم يحن موعده', 'Not yet due'), M(tot('due')))}</div>
    ${upcoming.length ? `<div class="card"><h2>${L('تنبيهات: أقساط تستحق خلال 30 يوم', 'Alerts: installments due within 30 days')}</h2>${dueList(upcoming.map(x => ({ d: x.i.d, t: esc(get('customers', x.c.cust)?.name || ''), s: `${esc(x.c.pid)} · ${esc(get('units', x.c.unit)?.code || '')} · ${lab(KINDS, x.i.k)}${x.i.ins ? ' · ' + lab(INSTR, x.i.ins) : ''}`, a: x.i.a })))}</div>` : ''}
    ${g.length ? table([{ h: per === 'month' ? L('الشهر', 'Month') : L('الربع', 'Quarter') }, { h: L('تم التحصيل', 'Collected'), n: 1 }, { h: L('تحت التحصيل', 'Pending'), n: 1 }, { h: L('متأخر', 'Overdue'), n: 1 }, { h: L('لم يُحصّل', 'Not due'), n: 1 }],
      g.map(([k, a]) => { const s = st => sum(a.filter(x => x.st === st), x => x.i.a); return `<tr>${td(`<span class="num">${esc(k)}</span>`)}${td(M(s('paid')), 1)}${td(M(s('cheque')), 1)}${td(`<span class="num ${s('overdue') ? 'bad' : ''}">${N(s('overdue'))}</span>`, 1)}${td(M(s('due')), 1)}</tr>`; }),
      `${td(L('الإجمالي', 'Total'))}${td(M(tot('paid')), 1)}${td(M(tot('cheque')), 1)}${td(M(tot('overdue')), 1)}${td(M(tot('due')), 1)}`, 'stack') : empty(L('لا توجد أقساط', 'No installments'))}`;
  },
  units() {
    const pid = Q.upid || '', ust = Q.ust || '';
    const SOLD = ['sold', 'reserved'];
    const us = list('units').filter(u => (!pid || u.pid === pid) && (!ust || (ust === 'sold' ? SOLD.includes(u.status) : ust === 'unsold' ? !SOLD.includes(u.status) : u.status === ust))).sort((a, b) => (a.pid + a.code).localeCompare(b.pid + b.code));
    return `<div class="bar"><select style="max-width:260px" data-chg="upid"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select><select style="max-width:220px" data-chg="ust">${opt([['', L('كل الحالات', 'All statuses')], ['unsold', L('غير مباع (متاح + مؤجر)', 'Unsold')], ['sold', L('مباع (مباع + محجوز)', 'Sold')], ['available', L('متاح', 'Available')], ['reserved', L('محجوز مبدئياً', 'Reserved')], ['leased', L('مؤجر', 'Leased')]], ust)}</select><span class="note">${N(us.length)} ${L('وحدة', 'units')}</span><span class="grow"></span>${(CAN.owner || window.ACCESS?.admin?.()) && typeof dupUnitCount === 'function' && dupUnitCount() ? `<button class="btn" data-act="dedupeUnits" style="border-color:#b42318;color:#b42318">${L('دمج الوحدات المكررة', 'Merge duplicate units')} (${N(dupUnitCount())})</button>` : ''}${impBtn('units')}${wbtn('editUnit', L('+ وحدة', '+ Unit'))}</div>
    ${us.length ? table([{ h: L('الكود', 'Code') }, { h: L('المشروع', 'Project') }, { h: L('الدور', 'Floor') }, { h: L('الاتجاه', 'Facing') }, { h: L('المساحة م²', 'Area m²'), n: 1 }, { h: L('سعر المتر', 'Price / m²'), n: 1 }, { h: L('السعر', 'Price'), n: 1 }, { h: L('الحالة', 'Status') }, { h: '' }],
      us.map(u => `<tr>${td(`<b>${esc(u.code)}</b>${u.ref ? `<br><span class="note num">${esc(u.ref)}</span>` : ''}${u.deliv ? `<br><span class="note">${L('تسليم', 'Handover')} ${D(u.deliv)}</span>` : ''}`)}${td(esc(u.pid))}${td(esc(u.floor))}${td(esc(u.dir))}${td(M(u.area), 1)}${td(M(u.ppm), 1)}${td(M((+u.area || 0) * (+u.ppm || 0)), 1)}${td(pill(UNIT_ST, u.status))}
      ${td(`<button class="btn sm" data-act="editUnit" data-id="${esc(u.id)}" ${CAN.write ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button>${u.status === 'available' ? ` <button class="btn sm" data-act="reserve" data-id="${esc(u.id)}" ${CAN.write ? '' : 'disabled'}>${L('حجز EOI', 'Reserve')}</button>` : ''}`)}</tr>`), '', 'stack')
      : empty(L('لا توجد وحدات. أضف الوحدات بالتكويد الهرمي: المنطقة / المشروع / الوحدة / الدور.', 'No units. Add units with the hierarchy: region / project / unit / floor.'))}`;
  },
  leads() {
    const cs = list('customers').sort((a, b) => (b.at || '').localeCompare(a.at || ''));
    const counts = Object.keys(STAGES).map(k => [k, cs.filter(c => (c.stage || 'lead') === k).length]);
    return `<div class="bar">${counts.map(([k, n]) => `<span class="pill">${lab(STAGES, k)} · <span class="num">${n}</span></span>`).join(' ')}<span class="grow"></span>${impBtn('customers')}${wbtn('editCustomer', L('+ عميل', '+ Customer'))}</div>
    ${cs.length ? table([{ h: L('الاسم', 'Name') }, { h: L('الهاتف', 'Phone') }, { h: L('المصدر', 'Source') }, { h: L('المرحلة', 'Stage') }, { h: L('الوحدة المهتم بها', 'Interested unit') }, { h: '' }],
      cs.map(c => `<tr>${td(`<b>${esc(c.name)}</b>`)}${td(`<span class="num">${esc(c.phone || '')}</span>`)}${td(esc(c.source || ''))}${td(`<span class="pill">${lab(STAGES, c.stage || 'lead')}</span>`)}${td(esc(get('units', c.unit)?.code || ''))}${td(`<button class="btn sm" data-act="editCustomer" data-id="${esc(c.id)}" ${CAN.write ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button>`)}</tr>`), '', 'stack')
      : empty(L('لا يوجد عملاء محتملين', 'No leads yet'))}
    <p class="note">${L('الاستقبال الآلي من حملات السوشيال و Property Finder يحتاج ربط خارجي؛ حالياً يُسجّل العميل يدوياً مع مصدره.', 'Automatic capture from social campaigns and Property Finder needs an outside integration; for now leads are entered by hand with their source.')}</p>`;
  },
  comm() {
    const cs = list('contracts').filter(c => +c.cm);
    const rows = cs.map(c => ({ c, s: contractStats(c) }));
    return `<p class="sub">${L('العمولة تُستحق بنسبة ما تم تحصيله من العقد، وتُسترد تلقائياً عند الفسخ.', 'Commission is earned in proportion to what has been collected, and is reclaimed automatically on cancellation.')}</p>
    ${rows.length ? table([{ h: L('العميل / الوحدة', 'Customer / unit') }, { h: L('السمسار / المندوب', 'Broker / agent') }, { h: '%', n: 1 }, { h: L('إجمالي العمولة', 'Total'), n: 1 }, { h: L('المستحق حتى الآن', 'Earned so far'), n: 1 }, { h: L('المدفوع', 'Paid'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }, { h: '' }],
      rows.map(({ c, s }) => `<tr>${td(`${esc(get('customers', c.cust)?.name || '')} · ${esc(get('units', c.unit)?.code || '')}`)}${td(esc(c.agent || '—'))}${td(`<span class="num">${P(c.cm)}</span>`, 1)}${td(M(s.cm), 1)}${td(M(s.cmEarned), 1)}${td(M(s.cmPaid), 1)}${td(`<span class="num ${s.cmEarned - s.cmPaid < 0 ? 'bad' : 'br'}">${N(s.cmEarned - s.cmPaid)}</span>`, 1)}
      ${td(s.cmEarned - s.cmPaid > 0 && c.status !== 'cancelled' ? `<button class="btn sm" data-act="payComm" data-id="${esc(c.id)}" ${CAN.write ? '' : 'disabled'}>${L('صرف', 'Pay')}</button>` : '')}</tr>`), '', 'stack') : empty(L('لا توجد عمولات', 'No commissions'))}`;
  }
};
ACT.per = el => { Q.per = el.dataset.p; render(); };
ACT.cpid = el => { Q.cpid = el.value; render(); };
ACT.upid = el => { Q.upid = el.value; render(); };
// regions: the ones already used on projects + the ones added from the project form
const REGIONS0 = ['6 أكتوبر', 'الشيخ زايد'];
const regionList = cur => [...new Set([...REGIONS0, ...((S.settings?.regions?.items) || []), ...Object.values(S.projects || {}).map(p => String(p.region || '').trim()), String(cur || '').trim()].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
async function addRegion(name) {
  if (regionList().includes(name)) return true;
  return save('settings', 'regions', { items: [...((S.settings?.regions?.items) || []), name] }, 'regions');
}
// add a partnership type to the shared list; returns its key
async function addPtype(name) {
  const cur = S.settings?.ptypes || {}, items = [...(cur.items || [])];
  const hit = Object.entries(ptypeList()).find(([, v]) => v[0] === name); if (hit) return hit[0];
  const k = 'pt' + Date.now().toString(36); items.push([k, name]);
  if (!(await save('settings', 'ptypes', { items }, 'ptypes'))) return '';
  PTYPES[k] = [name, name]; return k;
}
ACT.ust = el => { Q.ust = el.value; render(); };
ACT.cst = el => { Q.cst = el.value; render(); };
ACT.editUnit = el => {
  const u = get('units', el.dataset.id) || { status: 'available', pid: Q.upid };
  modal(u.id ? L('تعديل وحدة', 'Edit unit') : L('وحدة جديدة', 'New unit'), `<div class="fg">
    ${fld('pid', L('المشروع', 'Project'), projOpts(u.pid || list('projects')[0]?.id), 'select')}${fld('code', L('كود الوحدة', 'Unit code'), unitCodeOpts(u.pid || list('projects')[0]?.id, u.code, u.id), 'select')}
    ${fld('floor', L('الدور', 'Floor'), listOpts(FLOOR_U, u.floor, L('الدور', 'Floor')), 'select')}${fld('dir', L('الاتجاه', 'Facing'), listOpts([L('يمين', 'Right'), L('شمال', 'Left')], u.dir), 'select')}${fld('type', L('النوع', 'Type'), opt([['res', L('سكني', 'Residential')], ['com', L('تجاري', 'Commercial')], ['adm', L('إداري', 'Office')]], u.type), 'select')}
    ${fld('area', L('المساحة م²', 'Area m²'), u.area, 'number')}${fld('ppm', L('سعر المتر', 'Price per m²'), u.ppm, 'number')}${fld('status', L('الحالة', 'Status'), optMap(UNIT_ST, u.status), 'select')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => { f.querySelector('[name=pid]').onchange = e => { f.querySelector('[name=code]').innerHTML = unitCodeOpts(e.target.value, '', u.id); }; f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.code) return toast(L('اختار كود الوحدة', 'Choose a unit code'));
      if (list('units').some(x => x.pid === o.pid && x.id !== u.id && String(x.code) === String(o.code))) return toast(L('الكود ده مستخدم في المشروع ده', 'That code is already used in this project'));
      if (await save('units', u.id || uid('u'), { ...u, id: undefined, by: undefined, at: undefined, ...o })) dlg().close();
    }; });
};
/* fixed choice lists for the unit form; an existing value outside the list is kept as the first option */
function listOpts(vals, cur, prefix) {
  const all = cur && !vals.includes(String(cur)) ? [String(cur), ...vals] : vals;
  return `<option value="">—</option>` + all.map(v => `<option value="${esc(v)}"${String(cur) === v ? ' selected' : ''}>${prefix && /^\d+$/.test(v) ? prefix + ' ' : ''}${esc(v)}</option>`).join('');
}
function unitCodeOpts(pid, cur, selfId) {
  const used = new Set(list('units').filter(x => x.pid === pid && x.id !== selfId).map(x => String(x.code)));
  const vals = Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, '0'));
  const all = cur && !vals.includes(String(cur)) ? [String(cur), ...vals] : vals;
  const first = cur || vals.find(v => !used.has(v)) || '';
  return all.map(v => `<option value="${esc(v)}"${v === String(first) ? ' selected' : ''}${used.has(v) ? ' disabled' : ''}>${esc(v)}${used.has(v) ? ' — ' + L('مستخدم', 'taken') : ''}</option>`).join('');
}
ACT.reserve = el => {
  const u = get('units', el.dataset.id);
  modal(L('حجز مبدئي (استمارة جدية)', 'Reserve with EOI'), `<p class="sub">${L('يقفل الوحدة لحظياً لمنع الحجز المزدوج.', 'Locks the unit at once to prevent double booking.')} <b>${esc(u.code)}</b></p><div class="fg">
    ${fld('cust', L('العميل', 'Customer'), opt([['', '—'], ...list('customers').map(c => [c.id, c.name])]), 'select')}${fld('amount', L('مبلغ الجدية', 'EOI amount'), '', 'number')}
    ${fld('acc', L('الحساب', 'Account'), accOpts(), 'select')}${snFld('in')}${fld('doc', L('رقم الإيصال', 'Receipt no.') + L(' — اختياري', ' — optional'), '')}</div>`,
    `<button class="btn pri" data-ok>${L('تأكيد الحجز', 'Confirm')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      const cur = get('units', u.id); if (cur.status !== 'available') return toast(L('الوحدة لم تعد متاحة', 'The unit is no longer available'));
      const { id, by: _b, at: _a, ...ud } = cur;
      if (!(await save('units', u.id, { ...ud, status: 'reserved', resBy: o.cust }, 'reserve'))) return;
      if (o.amount) await save('txns', uid('t'), { date: TODAY, dir: 'in', cat: 'sales', sub: 'EOI', amount: o.amount, acc: o.acc, pid: u.pid, party: get('customers', o.cust)?.name || '', method: 'cash', doc: o.doc, st: 'draft', unit: u.id });
      if (o.cust) { const c = get('customers', o.cust); const { id: ci, by: _c, at: _d, ...cd } = c; await save('customers', ci, { ...cd, stage: 'eoi', unit: u.id }); }
      dlg().close();
    });
};
ACT.editCustomer = el => {
  const c = get('customers', el.dataset.id) || { stage: 'lead' };
  modal(c.id ? L('تعديل عميل', 'Edit customer') : L('عميل جديد', 'New customer'), `<div class="fg">
    ${fld('name', L('الاسم', 'Name'), c.name, 'text', 'req')}${fld('phone', L('الهاتف', 'Phone'), c.phone, 'tel')}${fld('nid', L('الرقم القومي / السجل', 'National ID / CR'), c.nid)}
    ${fld('source', L('المصدر', 'Source'), opt(SOURCES.map(s => [s, s]), c.source), 'select')}${fld('stage', L('المرحلة', 'Stage'), optMap(STAGES, c.stage), 'select')}
    ${fld('unit', L('الوحدة المهتم بها', 'Interested unit'), opt([['', '—'], ...list('units').map(u => [u.id, `${u.pid} · ${u.code}`])], c.unit), 'select')}${fld('notes', L('ملاحظات', 'Notes'), c.notes, 'textarea')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.name) return toast(L('الاسم مطلوب', 'Name is required'));
      if (await save('customers', c.id || uid('c'), o)) dlg().close();
    });
};
