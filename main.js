'use strict';
{
  const I = {
    dash: 'M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z',
    projects: 'M4 21V7l8-4 8 4v14M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01',
    sales: 'M16 11a4 4 0 1 0-8 0M3 21a9 9 0 0 1 18 0M12 3v4',
    malls: 'M3 9l1-5h16l1 5M4 9v12h16V9M3 9h18M9 21v-6h6v6',
    partners: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6M2 20a6 6 0 0 1 12 0M14 14a6 6 0 0 1 8 6',
    construction: 'M2 20h20M5 20V8l7-5 7 5v12M9 20v-5h6v5',
    treasury: 'M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18M12 3l9 5H3z',
    liabs: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
    reports: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    coa: 'M4 4h16v16H4zM4 9h16M9 9v11',
    audit: 'M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z',
    import: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
    backup: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2',
    crm: 'M3 5h18l-7 8v6l-4 2v-8z',
    dues: 'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    payroll: 'M3 7h18v12H3zM3 11h18M7 15h4M16 3v4M8 3v4',
    me: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
    hr: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
    recon: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9'
  };
  // ===== screens: 7 main screens, each with sections shown under it in the side menu =====
  const V = (k, t, fn) => () => fn ? VIEWS[k][fn]() : VIEWS[k].render(t);
  const SCR = [
    { k: 'dash', ar: 'لوحة المتابعة', en: 'Overview', i: 'dash', s: [['main', 'لوحة المتابعة', 'Overview', 'dash', V('dash')]] },
    { k: 'sales', ar: 'المبيعات والعملاء', en: 'Sales & customers', i: 'sales', s: [
      ['inst', 'الأقساط والتحصيل', 'Installments & collections', 'collect', () => instRegister()],
      ['late', 'متابعة المتأخرين', 'Overdue follow-up', 'collect', V('collect', 'cust')],
      ['contracts', 'العقود', 'Contracts', 'sales', V('sales', 0, 'contracts')],
      ['ctpl', 'نموذج عقد البيع', 'Contract template', 'sales', V('ctpl')],
      ['units', 'الوحدات', 'Units', 'sales', V('sales', 0, 'units')],
      ['crm', 'العملاء المحتملون (CRM)', 'Leads (CRM)', 'crm', V('crm')],
      ['stmt', 'كشف حساب عميل', 'Customer statement', 'sales', V('reports', 0, 'stmt')],
      ['pen', 'غرامة التأخير', 'Late penalty', 'collect', V('collect', 'pen')]] },
    { k: 'projects', ar: 'المشروعات والمقاولات', en: 'Projects & construction', i: 'construction', s: [
      ['proj', 'المشروعات', 'Projects', 'projects', V('projects')],
      ['cost', 'المصروفات الإنشائية (تحليل)', 'Construction costs', 'construction', V('summary', 'cons')],
      ['vendors', 'كشف حساب المقاولين والموردين', 'Vendor statements', 'construction', V('construction', 0, 'vendors')],
      ['vstmt', 'كشف حساب مورد تفصيلي', 'Vendor detailed statement', 'construction', V('vstmt')],
      ['purch', 'المشتريات (طلبات وعروض أسعار)', 'Purchasing', 'construction', V('purch')],
      ['certs', 'المستخلصات وأوامر الشراء', 'Certificates & POs', 'construction', V('construction', 0, 'certs')],
      ['phases', 'المراحل والبنود', 'Stages & items', 'construction', V('construction', 0, 'phases')],
      ['boq', 'المقايسة والانحرافات', 'BOQ & variance', 'construction', V('construction', 0, 'boq')],
      ['stock', 'مخازن المشروعات', 'Project stores', 'stock', V('stock')],
      ['amana', 'أمانات وتسويات الخامات', 'Material loans & settlements', 'stock', V('amana')]] },
    { k: 'malls', ar: 'المولات والإيجارات', en: 'Malls & leasing', i: 'malls', s: [
      ['rents', 'ملخص الإيجارات', 'Rents summary', 'malls', V('summary', 'rent')],
      ['leases', 'عقود الإيجار', 'Leases', 'malls', V('malls', 0, 'leases')],
      ['inv', 'الفواتير', 'Invoices', 'malls', V('malls', 0, 'inv')],
      ['cam', 'مصروفات التشغيل (CAM)', 'Service charges', 'malls', V('malls', 0, 'cam')],
      ['tax', 'الموقف الضريبي', 'Tax position', 'malls', V('malls', 0, 'tax')],
      ['maint', 'صيانة المول', 'Mall maintenance', 'malls', V('maint')]] },
    { k: 'finance', ar: 'المالية والخزينة', en: 'Finance & treasury', i: 'treasury', s: [
      ['appr', 'الاعتمادات', 'Approvals', 'appr', V('appr')],
      ['acc', 'الخزائن والبنوك والأرصدة', 'Cash, banks & balances', 'treasury', V('treasury', 0, 'acc')],
      ['tx', 'سندات القبض والصرف', 'Receipts & payments', 'treasury', V('treasury', 0, 'tx')],
      ['custody', 'العهد وتصفيتها', 'Custody & settlements', 'treasury', V('custody')],
      ['chq', 'حافظة الشيكات', 'Cheques', 'treasury', V('treasury', 0, 'chq')],
      ['brec', 'مطابقة كشف البنك', 'Bank reconciliation', 'treasury', V('treasury', 0, 'rec')],
      ['day', 'الحركة اليومية', 'Daily report', 'treasury', V('treasury', 0, 'day')],
      ['payables', 'المستحق علينا', 'Payables', 'liabs', () => VIEWS.dues.render('pay')],
      ['loans', 'القروض والالتزامات', 'Loans & obligations', 'liabs', () => VIEWS.liabsList.render()],
      ['bankfin', 'الشهادات والتسهيلات البنكية', 'Certificates & facilities', 'liabs', () => VIEWS.bankfin.render()],
      ['payroll', 'المرتبات والعمولات', 'Payroll & commissions', 'payroll', () => VIEWS.payroll.render() + `<div class="card"><h2>${L('عمولات المبيعات على العقود', 'Sales commissions on contracts')}</h2>${VIEWS.sales.comm()}</div>`],
      ['deals', 'التجارة وتمويل الخامات', 'Materials financing', 'trade', V('deals')],
      ['partners', 'الشركاء والأرباح', 'Partners & profit', 'partners', V('partners')]] },
    { k: 'hr', ar: 'الموارد البشرية', en: 'HR', i: 'hr', s: [
      ['main', 'الموظفين والحضور والرواتب', 'Staff, attendance & payroll', 'hr', V('hr')]] },
    { k: 'me', ar: 'صفحتي', en: 'My page', i: 'me', s: [
      ['main', 'بياناتي وحضوري وقسائمي', 'My data, attendance & payslips', 'me', V('me')]] },
    { k: 'reports', ar: 'التقارير والحسابات', en: 'Reports & ledger', i: 'reports', s: [
      ['summary', 'الملخص المجمع للمشروعات', 'Projects summary', 'summary', V('summary', 'proj')],
      ['kpi', 'مؤشرات الإدارة', 'Executive KPIs', 'reports', V('reports', 0, 'kpi')],
      ['aging', 'أعمار الديون', 'Aging', 'reports', V('reports', 0, 'aging')],
      ['cf', 'التدفقات النقدية المتوقعة', 'Cash-flow forecast', 'reports', V('reports', 0, 'cf')],
      ['mv', 'تقرير الحركة (يومي / أسبوعي / شهري)', 'Movements (daily / weekly / monthly)', 'reports', V('mv')],
      ['tax', 'الضرائب والفحص الضريبي', 'Taxes & inspection', 'reports', V('tax')],
      ['pv', 'القيمة الحالية لأوراق القبض', 'Present value of receivables', 'reports', V('pv')],
      ['rb', 'مُنشئ التقارير', 'Report builder', 'reports', V('rb')],
      ['tb', 'ميزان المراجعة', 'Trial balance', 'coa', V('coa', 0, 'tb')],
      ['je', 'القيود', 'Journal', 'coa', V('coa', 0, 'je')],
      ['tree', 'شجرة الحسابات', 'Chart of accounts', 'coa', V('coa', 0, 'tree')]] },
    { k: 'admin', ar: 'الإدارة والإعدادات', en: 'Admin & settings', i: 'users', s: [
      ['import', 'استيراد Excel', 'Import Excel', 'import', () => VIEWS.import.render()],
      ['recon', 'مطابقة البيانات', 'Reconcile', 'recon', V('recon')],
      ['vault', 'أرشيف المرفقات', 'Document vault', 'vault', V('vault')],
      ['users', 'المستخدمون والصلاحيات', 'Users & permissions', 'users', V('users')],
      ['audit', 'سجل التدقيق', 'Audit trail', 'audit', V('audit')],
      ['check', 'فحص الحسابات', 'Accounts health check', 'audit', V('check')],
      ...(VIEWS.backup ? [['backup', 'النسخ الاحتياطي', 'Backup', 'backup', V('backup')]] : [])] }
  ];
  VIEWS.liabsList = VIEWS.liabs;
  // old addresses keep working
  const OLD = { appr: 'finance/appr', crm: 'sales/crm', collect: 'sales/late', dues: 'sales/inst', construction: 'projects/vendors', treasury: 'finance/acc', liabs: 'finance/payables', payroll: 'finance/payroll', partners: 'finance/partners', summary: 'reports/summary', coa: 'reports/tb', data: 'admin/import', access: 'admin/users', import: 'admin/import', recon: 'admin/recon', users: 'admin/users', audit: 'admin/audit', backup: 'admin/backup' };
  window.SCR_ALL = SCR;
  const canSee = p => !window.ACCESS || ACCESS.see(p);
  const canS = (g, x) => canSee(x[3]) && (typeof canScr !== 'function' || canScr(g, x[0]));
  const parse = () => { let [a, b] = location.hash.slice(1).split('/'); if (OLD[a] && !b) [a, b] = OLD[a].split('/'); if (a === 'sales' && !b && TAB.sales === 'contracts') b = 'contracts'; const sc0 = SCR.find(x => x.k === a); const sc = sc0 && sc0.s.some(y => canS(sc0.k, y)) ? sc0 : SCR.find(x => x.s.some(y => canS(x.k, y))) || SCR[0]; const vis = sc.s.filter(x => canS(sc.k, x)); const sub = vis.find(x => x[0] === b) || vis[0] || sc.s[0]; return { sc, sub, vis }; };
  const route = () => parse().sub[3];
  const NAV = SCR.flatMap(sc => sc.s.map(x => [x[3], x[1], x[2]]));
  let OPEN; try { OPEN = JSON.parse(localStorage.getItem('crown-nav') || '{}'); } catch (e) { OPEN = {}; }
  ACT.navToggle = el => { const k = el.dataset.k; OPEN[k] = !(OPEN[k] ?? (parse().sc.k === k)); try { localStorage.setItem('crown-nav', JSON.stringify(OPEN)); } catch (e) {} drawNav(); };
  ACT.navAll = () => { const any = SCR.some(sc => OPEN[sc.k]); SCR.forEach(sc => OPEN[sc.k] = !any); try { localStorage.setItem('crown-nav', JSON.stringify(OPEN)); } catch (e) {} drawNav(); };
  const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${I[k] || I.dash}"/></svg>`;
  function drawNav() {
    const { sc: cur, sub: cs } = parse();
    document.getElementById('nav').innerHTML = `<button class="navall" data-act="navAll">${L('فتح / ضم الكل', 'Expand / collapse all')}</button>` + SCR.map(sc => {
      const vis = sc.s.filter(x => canS(sc.k, x)); if (!vis.length) return '';
      const here = sc === cur, open = OPEN[sc.k] ?? here;
      if (sc.s.length === 1) return `<a href="#${sc.k}" ${here ? 'aria-current="page"' : ''}>${ico(sc.i)}${L(sc.ar, sc.en)}</a>`;
      return `<div class="navg ${open ? 'open' : ''}"><div class="navgh ${here ? 'here' : ''}"><a href="#${sc.k}/${vis[0][0]}" ${here && !open ? 'aria-current="page"' : ''}>${ico(sc.i)}${L(sc.ar, sc.en)}</a><button class="navtg" data-act="navToggle" data-k="${sc.k}" aria-expanded="${open}" aria-label="${L('فتح / ضم', 'Expand / collapse')}">${open ? '▾' : '▸'}</button></div>
        ${open ? `<div class="navs">${vis.map(x => `<a href="#${sc.k}/${x[0]}" ${here && x === cs ? 'aria-current="page"' : ''}>${L(x[1], x[2])}${x[0] === 'appr' && typeof apprItems === 'function' ? (n => n ? ` <span class="pill warn num">${n}</span>` : '')(apprItems().filter(y => (stage(y.r) === 'fin' && canFin()) || (stage(y.r) === 'pm' && canPm())).length) : ''}</a>`).join('')}</div>` : ''}</div>`;
    }).join('');
  }
  window.SCREEN = { parse, SCR };
  ACT.exportView = async () => {
  if (typeof canExport === 'function' && !canExport()) return toast(L('تصدير الملفات مش من صلاحيتك — اطلبها من المدير', 'Exporting files is not in your permissions'));
  const tables = [...document.querySelectorAll('#view table')]; if (!tables.length) return toast(L('مفيش جداول في الشاشة دي للتصدير', 'No tables on this screen to export'));
  try { await loadXLSX(); } catch (e) { return toast(L('مكتبة Excel مش متاحة', 'Excel library unavailable')); }
  const title = document.getElementById('ttl')?.innerText || 'Crown ERP', tab = document.querySelector('.tabs [aria-selected=true]')?.innerText || '', sel = [...document.querySelectorAll('#view .bar select')].map(s => s.selectedOptions[0]?.text).filter(Boolean)[0] || '';
  const wb = XLSX.utils.book_new(), used = new Set();
  tables.forEach((t, i) => {
    const head = t.closest('.card')?.querySelector('h2')?.innerText?.split('\n')[0] || (tables.length === 1 && tab ? tab : `${tab || L('جدول', 'Table')} ${i + 1}`);
    const rows = [[`${title}${tab ? ' — ' + tab : ''}`], [head], [sel, `${L('تاريخ التصدير', 'Exported')}: ${TODAY.split('-').reverse().join('/')}`], []];
    [...t.querySelectorAll('tr')].forEach(tr => { if (tr.closest('table') !== t || tr.style.display === 'none' || tr.dataset.tfx) return; rows.push([...tr.children].map(c => { const x = c.innerText.replace(/\s+/g, ' ').trim(); const n = x.replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(n) && !/^0\d/.test(n) ? +n : /^-?\d+(\.\d+)?%$/.test(n) ? +n.slice(0, -1) / 100 : x; })); });
    const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = (rows[4] || []).map((_, k) => ({ wch: Math.min(40, Math.max(10, ...rows.slice(4).map(r => String(r[k] ?? '').length + 2))) }));
    if (LANG === 'ar') ws['!views'] = [{ RTL: true }];
    let nm = head.replace(/[\\/?*\[\]:]/g, ' ').slice(0, 28) || 'Sheet', k = 2; while (used.has(nm)) nm = nm.slice(0, 26) + ' ' + k++; used.add(nm);
    XLSX.utils.book_append_sheet(wb, ws, nm);
  });
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }), view = (location.hash.slice(1) || 'dash').split('?')[0];
  const dl = await claude.use('downloads'); if (!dl) return toast(L('التنزيل غير متاح هنا', 'Downloads are not available here'));
  try { await dl.save({ filename: `crown-${view}${tab ? '-' + tab.replace(/[^\w\u0600-\u06FF]+/g, '-') : ''}-${TODAY}.xlsx`, data: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }); toast(L('تم تصدير التقرير', 'Report exported')); } catch (e) { toast(L('لم يتم التنزيل', 'Download cancelled')); }
};
window.render = function () {
    const P = parse(), r = P.sub[3], v = { t: [`${P.sc.ar} <b>· ${P.sub[1]}</b>`, `${P.sc.en} <b>· ${P.sub[2]}</b>`], render: () => (P.vis.length > 1 ? `<div class="tabs subnav" role="tablist">${P.vis.map(x => `<a role="tab" href="#${P.sc.k}/${x[0]}" aria-selected="${x === P.sub}">${L(x[1], x[2])}</a>`).join('')}</div>` : '') + P.sub[4]() };
    if (window.ACCESS) ACCESS.apply(r);
    document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'en' ? 'ltr' : 'rtl';
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === LANG));
    const th = document.documentElement.dataset.mode || 'light';
    document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeSet === th));
    document.getElementById('hotlbl').textContent = L('الخط الساخن', 'Hotline'); document.getElementById('prtLbl').textContent = L('طباعة PDF', 'Print PDF'); document.getElementById('expLbl').textContent = L('تصدير Excel', 'Export Excel');
    document.title = 'Crown ERP · ' + L(P.sub[1], P.sub[2]);
    drawNav(); paintSave();
    if (typeof canExport === 'function') { const ok = canExport(); document.querySelectorAll('.top [data-act=exportView], #prtBtn').forEach(b => { b.style.display = ok ? '' : 'none'; }); }
    document.getElementById('ttl').innerHTML = L(v.t[0], v.t[1]);
    const role = (window.ACCESS && ACCESS.label()) || (CAN.owner ? L('المدير المالي', 'Finance manager') : CAN.approve ? L('مراجع', 'Reviewer') : CAN.write ? L('إدخال بيانات', 'Data entry') : L('عرض فقط', 'View only'));
    document.getElementById('who').innerHTML = db ? `${typeof coSwitch === 'function' ? coSwitch() : ''}<span class="role">${role}</span>${typeof LOCK === 'function' && LOCK().on ? `<button class="btn sm" style="background:#B42318;color:#fff" data-act="sysLock">${L('النظام مقفول', 'System locked')}</button>` : ''}` : '';
    const view = document.getElementById('view');
    const focus = document.activeElement?.dataset?.inp, caret = document.activeElement?.selectionStart;
    let html;
    if (window.ACCESS && !ACCESS.see(r) && ACCESS.see('me') && (ACCESS.me()?.role === 'emp' || (window.DOMAIN && ACCESS.on() && !ACCESS.me() && !(ACCESS.base || CAN).owner)) && !location.hash.startsWith('#me')) { location.replace('#me/main'); return; }
    if (typeof isLocked === 'function' && isLocked()) { document.body.classList.add('locked'); html = `<div class="card" style="text-align:center;padding:48px 20px;max-width:520px;margin:60px auto"><h2>${L('النظام غير متاح حالياً', 'The system is currently unavailable')}</h2><p class="sub">${L('برجاء المحاولة لاحقاً أو التواصل مع الدعم', 'Please try again later or contact support')}</p>${LOCK().phone ? `<p style="font-size:22px;font-weight:700" class="num">${esc(LOCK().phone)}</p>` : ''}</div>`; } else document.body.classList.remove('locked');
    if (typeof isLocked === 'function' && isLocked()) {}
    else if (window.ACCESS && !ACCESS.see(r)) html = `<div class="card"><h2>${L('مفيش صلاحية للشاشة دي', 'No access to this screen')}</h2><p class="sub">${ACCESS.on() && !ACCESS.me() ? L('حسابك لسه مش متضاف في المستخدمين. اطلب من المدير المالي يضيفك من شاشة «المستخدمون والصلاحيات».', 'Your account is not on the users list yet. Ask the finance manager to add you.') : L('اطلب الصلاحية من المدير المالي.', 'Ask the finance manager for access.')}</p></div>`;
    else try { html = v.render(); } catch (e) { console.error(e); html = `<div class="banner bad">${L('حدث خطأ في عرض هذه الشاشة', 'This screen failed to render')}: ${esc(e.message)}</div>`; }
    view.innerHTML = html;
    if (focus) { const el = view.querySelector(`[data-inp="${focus}"]`); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) {} } }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]'); if (b) { LANG = b.dataset.lang; try { localStorage.setItem('crown-lang', LANG); } catch (x) {} render(); return; }
    const tb = e.target.closest('[data-theme-set]'); if (tb) { document.documentElement.dataset.mode = tb.dataset.themeSet; try { localStorage.setItem('crown-theme', tb.dataset.themeSet); } catch (x) {} render(); return; }
    const a = e.target.closest('[data-act]'); if (!a || a.disabled) return;
    if (a.closest('dialog') && !a.closest('#view')) { /* dialog buttons bind their own handlers */ }
    const fn = ACT[a.dataset.act]; if (fn) { e.preventDefault(); fn(a); }
  });
  document.addEventListener('change', e => { const n = e.target.dataset?.chg; if (n && ACT[n]) ACT[n](e.target); });
  let it;
  document.addEventListener('input', e => { const n = e.target.dataset?.inp; if (!n) return; Q[n] = e.target.value; clearTimeout(it); it = setTimeout(render, 180); });
  window.addEventListener('hashchange', () => { dlg().open && dlg().close(); render(); window.scrollTo(0, 0); });
  render();
  initDb().catch(e => { console.error(e); status(L('تعذر تشغيل قاعدة البيانات', 'Could not start the database'), true); });
}
