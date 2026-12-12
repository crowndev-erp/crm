'use strict';
/* ================= FULL PROJECT IMPORT (Projects screen) =================
   One Excel workbook per project: every sheet is recognised (units, schedules, treasury,
   vendors, obligations, leases, BOQ, partners…), mapped, previewed and imported together. */
const PJ = { open: false, wb: null, file: '', sheets: [], pid: '', isNew: false, all: false, code: '', name: '', sector: 'res', result: null, acc: '', replace: false, consCash: null, projects: [] };
const NOPROJ = 'NO-PROJECT';
const PJ_ORDER = ['accounts', 'shares', 'units', 'customers', 'vendors', 'boq', 'leases', 'schedule', 'liabs', 'txns'];
const PJ_NAMES = {
  units: ['وحدات', 'الوحدات', 'units', 'inventory', 'شقق', 'محلات'], schedule: ['اقساط', 'الاقساط', 'جدول السداد', 'عقود', 'العقود', 'schedule', 'installments', 'contracts', 'سداد'],
  txns: ['خزينه', 'الخزينه', 'حركه', 'سندات', 'تحصيل وصرف', 'cash', 'treasury', 'transactions', 'تدفقات', 'موقف'], vendors: ['موردين', 'الموردين', 'مقاولين', 'المقاولين', 'vendors', 'suppliers', 'مستخلصات'],
  liabs: ['مديونيات', 'المديونيات', 'قروض', 'التزامات', 'loans', 'obligations', 'liabilities'], leases: ['ايجار', 'الايجارات', 'مستاجرين', 'leases', 'tenants'],
  boq: ['مقايسه', 'المقايسه', 'boq', 'budget', 'موازنه'], customers: ['عملاء', 'العملاء', 'customers', 'leads', 'crm'], accounts: ['حسابات', 'بنوك', 'البنوك', 'accounts', 'banks'], shares: ['شركاء', 'الشركاء', 'partners', 'shares', 'نسب']
};
function pjUse(sh) { Object.assign(IMP, { rows: sh.rows, headRow: sh.headRow, noHead: sh.noHead, fill: sh.fill, type: sh.type === 'skip' ? 'txns' : sh.type, map: sh.map, sheet: sh.name, file: PJ.file }); }
function pjDetect(sh) {
  const nm = normA(sh.name); let best = 'skip', bs = 0;
  Object.keys(TYPES).forEach(t => {
    Object.assign(IMP, { rows: sh.rows, headRow: sh.headRow, noHead: false, fill: true, type: t }); autoMap();
    const F = TYPES[t].fields; let sc = 0;
    F.forEach(f => { if (IMP.map[f.k] != null) sc += f.req ? 2 : 1; });
    const reqOk = F.filter(f => f.req).every(f => IMP.map[f.k] != null) && (t !== 'txns' || IMP.map.in != null || IMP.map.out != null || IMP.map.amount != null);
    if (!reqOk) sc = sc / 3;
    if ((PJ_NAMES[t] || []).some(k => nm.includes(normA(k)))) sc += 6;
    if (sc > bs) { bs = sc; best = t; }
  });
  sh.type = bs >= 3 ? best : 'skip';
  Object.assign(IMP, { rows: sh.rows, headRow: sh.headRow, noHead: false, fill: true, type: sh.type === 'skip' ? 'txns' : sh.type }); autoMap(); sh.map = { ...IMP.map };
}
async function pjRead(file) {
  await loadXLSX();
  PJ.wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false }); PJ.file = file.name; PJ.result = null;
  PJ.sheets = PJ.wb.SheetNames.map(name => {
    const rows = XLSX.utils.sheet_to_json(PJ.wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false }).filter(r => r.some(c => String(c).trim() !== ''));
    Object.assign(IMP, { rows }); pickHead();
    const sh = { name, rows, headRow: IMP.headRow, noHead: false, fill: true, type: 'skip', map: {} };
    if (rows.length > 1) {
      const longIds = rows.reduce((n, r) => n + r.filter(c => /^\d{13,}$/.test(String(c ?? '').trim())).length, 0);
      if (/^hr\b|رواتب|مرتبات|payroll/i.test(name.trim()) || rows.some(r => r.some(c => /https?:\/\/|password|باسورد|كلمه السر|كلمة السر/i.test(String(c ?? '')))) || (longIds && /حساب|بنك|بنوك|account|bank|iban/i.test(name))) { sh.sensitive = true; return sh; }
      const sp = specialType(sh); if (sp) sh.type = sp; else if (isConsLedger(sh)) sh.type = 'cons'; else if (isShareMatrix(sh)) sh.type = 'sharesMatrix'; else pjDetect(sh);
    }
    return sh;
  });
  ['ledger', 'cons'].forEach(t => { const same = PJ.sheets.filter(s => s.type === t).sort((a, b) => b.rows.length - a.rows.length); same.slice(1).forEach(s => { s.type = 'skip'; s.derived = true; }); });
  const hasLedger = PJ.sheets.some(s => s.type === 'ledger'), hasCons = PJ.sheets.some(s => s.type === 'cons');
  PJ.sheets.forEach(s => {
    if (hasLedger && ['txns', 'schedule', 'liabs', 'units', 'customers', 'accounts', 'shares'].includes(s.type)) { s.type = 'skip'; s.derived = true; }
    if (hasCons && ['vendors', 'boq', 'txns'].includes(s.type)) { s.type = 'skip'; s.derived = true; }
  });
  const breadth = (s, k) => { const i = s.map[k]; return i == null ? 0 : new Set(s.rows.slice(s.headRow + 1).map(r => normA(r[i])).filter(Boolean)).size; };
  ['vendors', 'liabs', 'schedule'].forEach(t => { const key = { vendors: 'name', liabs: 'creditor', schedule: 'cust' }[t]; const same = PJ.sheets.filter(s => s.type === t); if (same.length > 1) { same.sort((a, b) => breadth(b, key) - breadth(a, key) || b.rows.length - a.rows.length).slice(1).forEach(s => { s.type = 'skip'; s.dup = true; }); } });
  if (PJ.sheets.some(s => s.type === 'ledger')) PJ.sheets.forEach(s => { if (s.type === 'schedule') { s.type = 'skip'; s.dup = true; } });
  const seen = {}, primary = PJ.sheets.some(s => s.type === 'ledger' || s.type === 'cons');
  PJ.sheets.forEach(sh => {
    if (primary && sh.type !== 'ledger' && sh.type !== 'cons') return;
    const H = sh.rows[sh.headRow] || []; const i = ['ledger', 'due', 'cons'].includes(sh.type) ? hIdx(H, 'المشروع') : TYPES[sh.type] ? sh.map.pid ?? -1 : -1;
    if (i < 0) return; sh.rows.slice(sh.headRow + 1).forEach(r => { const v = String(r[i] ?? '').trim(); if (v && !/total/i.test(v)) seen[v] = (seen[v] || 0) + (sh.type === 'ledger' ? 3 : 1); });
  });
  const big = Object.entries(seen).filter(([, n]) => n >= 20).sort((a, b) => b[1] - a[1]);
  PJ.projects = big.map(([k]) => k); PJ.all = big.length >= 3;
  if (PJ.all) { PJ.isNew = false; PJ.detected = ''; }
  const top = PJ.all ? null : Object.entries(seen).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (top) {
    const match = list('projects').find(p => normA(p.id) === normA(top) || normA(p.name) === normA(top));
    if (match) { PJ.isNew = false; PJ.pid = match.id; PJ.detected = match.id; }
    else { PJ.isNew = true; PJ.code = projCode(top, { ops: [] }); PJ.name = PJ.name || top; PJ.detected = top; }
  }
  const target = normA(PJ.isNew ? PJ.code : PJ.pid), tname = normA(get('projects', PJ.pid)?.name || PJ.name || '');
  PJ.sheets.forEach(sh => {
    if (PJ.all || !TYPES[sh.type] || sh.map.pid == null || !target) return;
    const vals = [...new Set(sh.rows.slice(sh.headRow + 1).map(r => normA(r[sh.map.pid])).filter(v => v && !/total/.test(v)))];
    if (vals.length && !vals.some(v => v === target || v === tname)) { sh.other = [...new Set(sh.rows.slice(sh.headRow + 1).map(r => String(r[sh.map.pid] ?? '').trim()).filter(v => v && !/total/i.test(v)))].slice(0, 3).join('، '); sh.type = 'skip'; }
  });
  PJ.consCash = hasCons ? !(hasLedger || list('txns').some(t => t.cat === 'construction' && !String(t.doc || '').includes('افتتاحي'))) : null;
  if (CAN.approve) IMP.approved = true;
  accDefaults();
}
function pickHead() { let best = 0, bs = -1; IMP.rows.slice(0, 15).forEach((r, i) => { const sc = r.filter(c => typeof c === 'string' && c.trim() && pNum(c) == null).length * 2 - r.filter(c => typeof c === 'number').length; if (sc > bs) { bs = sc; best = i; } }); IMP.headRow = best; }
let PJMEMO = null;
function pjBuild() {
  const key = JSON.stringify([PJ.sheets.map(s => [s.type, s.headRow, s.noHead, s.map]), PJ.pid, PJ.isNew, PJ.all, PJ.code, PJ.name, PJ.sector, PJ.replace, PJ.consCash, IMP.accCash, IMP.accBank, IMP.approved, ['txns', 'contracts', 'projects', 'units', 'accounts', 'vendors', 'partners', 'customers'].map(c => Object.keys(S[c]).length)]);
  if (PJMEMO && PJMEMO.key === key) return PJMEMO.r;
  const r = pjBuild0(); PJMEMO = { key, r }; return r;
}
function pjBuild0() {
  IMP.batch = IMP.batch || Date.now().toString(36);
  const ctx = makeCtx(), per = {};
  const pid = PJ.all ? NOPROJ : PJ.isNew ? (PJ.code || '').trim().replace(/[^\w.\-~:@+]/g, '-') : PJ.pid;
  if (!pid) return { ctx, per, pid, miss: L('اختار المشروع أو اكتب كود المشروع الجديد', 'Choose a project or enter the new project code') };
  if (PJ.isNew && !PJ.all) {
    if (get('projects', pid)) return { ctx, per, pid, miss: L('كود المشروع ده موجود بالفعل — اختاره من القائمة', 'That project code already exists — pick it from the list') };
    ctx.ops.push({ c: 'projects', id: pid, data: { name: PJ.name || pid, sector: PJ.sector, shares: [] } });
    ctx.P[normA(pid)] = pid; if (PJ.name) ctx.P[normA(PJ.name)] = pid;
  }
  IMP.forcePid = pid;
  if (PJ.replace && !PJ.all) {
    list('txns').filter(t => t.pid === pid).forEach(t => ctx.ops.push({ c: 'txns', id: t.id, del: true, data: {} }));
    list('contracts').filter(k => k.pid === pid).forEach(k => ctx.ops.push({ c: 'contracts', id: k.id, del: true, data: {} }));
    list('units').filter(u => u.pid === pid).forEach(u => { ctx.ops.push({ c: 'units', id: u.id, del: true, data: {} }); Object.keys(ctx.U).forEach(k => { if (ctx.U[k] === u.id) delete ctx.U[k]; }); });
  }
  const dels = ctx.ops.length;
  if (PJ.sheets.some(s => s.type === 'ledger')) {
    const errs = [], before = ctx.ops.length, saveContracts = S.contracts;
    if (PJ.replace) S.contracts = Object.fromEntries(Object.entries(S.contracts).filter(([, k]) => k.pid !== pid));
    const r = buildLedger(ctx, PJ.sheets, errs); S.contracts = saveContracts;
    PJ.sheets.forEach((sh, i) => { if (sh.type === 'ledger') per[i] = { rows: sh.rows.length - sh.headRow - 1, made: ctx.ops.length - before, errs, miss: [], info: r }; if (sh.type === 'due' || sh.type === 'analysis') per[i] = { made: 0, errs: [], miss: [], linked: !r.ledgerUnpaid, covered: r.ledgerUnpaid }; });
  }
  if (PJ.sheets.some(s => s.type === 'sharesMatrix')) { const n = buildShares(ctx, PJ.sheets); PJ.sheets.forEach((sh, i) => { if (sh.type === 'sharesMatrix') per[i] = { made: n, errs: [], miss: [], shares: n }; }); }
  if (PJ.sheets.some(s => s.type === 'cons')) { const errs = [], r = buildCons(ctx, PJ.sheets, errs); PJ.sheets.forEach((sh, i) => { if (sh.type === 'cons') per[i] = { made: r.certs + r.pays, errs, miss: [], cons: r }; }); }
  if (PJ.all) { const np = ctx.ops.find(o => o.c === 'projects' && o.id === NOPROJ); if (np) np.data.name = L('حركات بدون مشروع', 'Movements without a project');
    if (!list('projects').some(p => p.sector === 'hq')) { const hq = ctx.ops.find(o => o.c === 'projects' && !o.del && /(^|_)c\.?o$|crown.?co|الاداره العامه|الإدارة العامة/i.test(o.id + ' ' + (o.data.name || ''))); if (hq) { hq.data.sector0 = hq.data.sector; hq.data.sector = 'hq'; } } }
  const order = PJ.sheets.map((sh, i) => ({ sh, i })).filter(x => TYPES[x.sh.type]).sort((a, b) => PJ_ORDER.indexOf(a.sh.type) - PJ_ORDER.indexOf(b.sh.type));
  order.forEach(({ sh, i }) => {
    pjUse(sh); const before = ctx.ops.length;
    const r = buildAll(ctx);
    per[i] = { rows: r.rows.length, made: ctx.ops.length - before, errs: r.errs, miss: r.miss };
  });
  IMP.forcePid = null;
  return { ctx, per, pid, miss: '', dels };
}
async function pjRun() {
  const { ctx, pid, miss } = pjBuild(); if (miss || !ctx.ops.length || IMP.busy) return;
  const r = await writeOps(ctx.ops, { type: 'project', file: PJ.file, sheet: pid }); if (!r) return;
  const npid = new Set(ctx.ops.filter(o => !o.del && o.data?.pid).map(o => o.data.pid)).size;
  PJ.result = { ...r, pid: PJ.all ? '' : pid, npid }; PJ.wb = null; PJ.sheets = []; PJMEMO = null; if (!PJ.all) Q.project = pid; schedule();
}
async function pjTemplate() {
  const dl = await claude.use('downloads'); if (!dl) return toast(L('التنزيل غير متاح هنا', 'Downloads are not available here'));
  await loadXLSX(); const wb = XLSX.utils.book_new();
  PJ_ORDER.filter(t => t !== 'accounts').forEach(t => {
    const ws = XLSX.utils.aoa_to_sheet([TYPES[t].fields.filter(f => f.k !== 'pid').map(f => L(f.ar, f.en))]);
    ws['!cols'] = TYPES[t].fields.map(() => ({ wch: 20 })); if (LANG === 'ar') ws['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, L({ units: 'الوحدات', schedule: 'الأقساط', txns: 'الخزينة', vendors: 'الموردين', liabs: 'المديونيات', leases: 'الإيجارات', boq: 'المقايسة', customers: 'العملاء', shares: 'الشركاء' }[t], t).slice(0, 31));
  });
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  try { await dl.save({ filename: 'crown-project-template.xlsx', data: new Blob([out]) }); } catch (e) { toast(L('لم يتم التنزيل', 'Download cancelled')); }
}
function pjPanel() {
  const typeOpts = v => `<option value="skip"${v === 'skip' ? ' selected' : ''}>${L('— تجاهل الشيت —', '— skip sheet —')}</option>` + Object.entries(SPECIAL).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(L(t[0], t[1]))}</option>`).join('') + Object.entries(TYPES).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(L(t.ar, t.en))}</option>`).join('');
  const head = `<div class="bar"><button class="btn" data-act="pjClose">${L('← رجوع للمشروعات', '← Back to projects')}</button><span class="grow"></span><button class="btn" data-act="pjTpl">${L('تنزيل قالب مشروع فاضي', 'Download empty project template')}</button></div>`;
  if (IMP.busy) return head + `<div class="card"><h2>${L('جاري استيراد المشروع…', 'Importing the project…')}</h2><div class="track" style="height:14px"><i style="width:${IMP.total ? IMP.prog / IMP.total * 100 : 0}%"></i></div><p class="note num">${IMP.prog} / ${IMP.total}</p></div>`;
  if (PJ.result) return head + `<div class="card"><h2>${L('تم استيراد المشروع', 'Project imported')}</h2><div class="alert g"><b class="num">${N(PJ.result.done)}</b> ${PJ.result.pid ? `${L('سجل اتضاف لمشروع', 'records added to project')} <b>${esc(PJ.result.pid)}</b>` : `${L('سجل اتضاف على', 'records added across')} <b class="num">${PJ.result.npid}</b> ${L('مشروع', 'projects')}`}${PJ.result.failed ? ` · <span class="bad">${PJ.result.failed} ${L('فشل', 'failed')}</span>` : ''}</div>
    <div class="bar" style="margin-top:12px">${PJ.result.pid ? `<button class="btn pri" data-act="pjOpen" data-id="${esc(PJ.result.pid)}">${L('افتح المشروع', 'Open the project')}</button>` : `<a class="btn pri" href="#dash">${L('افتح لوحة التحكم', 'Open the dashboard')}</a>`}<button class="btn" data-act="pjAgain">${L('استيراد مشروع تاني', 'Import another project')}</button><a class="btn ghost" href="#import">${L('سجل الاستيرادات والتراجع', 'Import history & undo')}</a></div></div>`;
  const proj = `<div class="card"><h2>${L('١. المشروع', '1. Project')}</h2><div class="fg">
    <label class="f">${L('النوع', 'Mode')}<select data-chg="pjNew">${opt([['0', L('مشروع موجود', 'Existing project')], ['1', L('مشروع جديد', 'New project')], ['2', L('كل المشروعات في الملف (دفتر الشركة)', 'All projects in the file (company ledger)')]], PJ.all ? '2' : PJ.isNew ? '1' : '0')}</select></label>
    ${PJ.all ? `<p class="note" style="align-self:end">${L('كل حركة بتتسجل على مشروعها من عمود «المشروع»، والمشروعات الجديدة بتتعمل تلقائياً', 'Each row goes to the project in its “project” column; new projects are created automatically')}${PJ.projects.length ? ` · <b class="num">${PJ.projects.length}</b> ${L('مشروع في الملف', 'projects in the file')}` : ''}</p>` : PJ.isNew ? `<label class="f">${L('كود المشروع', 'Project code')}<input data-inp="pjCode" value="${esc(PJ.code)}" placeholder="B116"></label><label class="f">${L('اسم المشروع', 'Project name')}<input data-inp="pjName" value="${esc(PJ.name)}"></label><label class="f">${L('القطاع', 'Sector')}<select data-chg="pjSector">${optMap(SECTORS, PJ.sector)}</select></label>`
      : `<label class="f">${L('المشروع', 'Project')}<select data-chg="pjPid">${projOpts(PJ.pid)}</select></label>`}</div></div>`;
  const up = `<div class="card"><h2>${L('٢. ملف Excel الخاص بالمشروع', "2. The project's Excel file")}</h2><p class="sub">${L('ملف واحد فيه شيتات المشروع (الوحدات، الأقساط، الخزينة، الموردين، المديونيات، الإيجارات، المقايسة…). النظام بيتعرف على كل شيت لوحده من اسمه وعناوينه، وأي صف من غير مشروع بيتسجل على المشروع اللي اخترته.', 'One file with the project sheets (units, schedules, treasury, vendors, obligations, leases, BOQ…). Each sheet is recognised from its name and headers; any row without a project goes to the chosen project.')}</p>
    <label class="f" style="max-width:420px">${L('ملف المشروع', 'Project file')}<input type="file" accept=".xlsx,.xls,.xlsm" data-file="pj"></label>${PJ.file ? `<p class="note" style="margin-top:6px">${esc(PJ.file)}${PJ.detected ? ` · ${L('المشروع في الملف', 'Project in the file')}: <b>${esc(PJ.detected)}</b> ${PJ.isNew ? L('(جديد — هيتعمل)', '(new — will be created)') : L('(موجود — اتختار تلقائياً)', '(existing — selected automatically)')}` : ''}</p>` : ''}</div>`;
  if (!PJ.sheets.length) return head + proj + up;
  const { ctx, per, miss } = pjBuild();
  const rowsHtml = PJ.sheets.map((sh, i) => {
    const p = per[i]; const H = (() => { pjUse(sh); return headers(); })();
    const colOpts = sel => `<option value="">${L('— لا يوجد —', '— none —')}</option>` + H.map((h, c) => `<option value="${c}"${String(sel) === String(c) ? ' selected' : ''}>${esc(colName(c))} · ${esc(String(h).slice(0, 34))}</option>`).join('');
    const status = sh.sensitive ? `<span class="pill bad">${L('بيانات حساسة (أرقام حسابات / باسوردات) — مش هتتقرا', 'Sensitive data (account numbers / passwords) — not read')}</span>` : sh.derived && sh.type === 'skip' ? `<span class="pill mut">${L('ملخص محسوب من الداتا — متجاهَل', 'Summary derived from the data — skipped')}</span>` : p?.covered ? `<span class="pill mut">${L('متغطي من الدفتر', 'Covered by the ledger')}</span>` : p?.cons ? `<span class="pill ok">${N(p.cons.certs)} ${L('بند أعمال', 'work items')} · ${N(p.cons.pays)} ${L('دفعة', 'payments')}</span>` : p?.shares != null ? `<span class="pill ok">${N(p.shares)} ${L('مشروع بنسب شركاء', 'projects with shares')}</span>` : sh.other && sh.type === 'skip' ? `<span class="pill mut">${L('مشروع تاني', 'Other project')}: ${esc(sh.other)} — ${L('متجاهَل', 'skipped')}</span>` : sh.dup ? `<span class="pill mut">${L('متجاهَل — مكرر', 'Skipped — duplicate')}</span>` : p?.linked ? `<span class="pill ok">${L('مربوط بالدفتر', 'Linked to ledger')}</span>` : p?.info ? `<span class="pill ok">${N(p.info.units)} ${L('وحدة', 'units')} · ${N(p.info.contracts)} ${L('عقد', 'contracts')} · ${N(p.info.txns)} ${L('حركة', 'movements')}${p.info.liabs ? ` · ${N(p.info.liabs)} ${L('مديونية', 'obligations')}` : ''}${p.info.skipped?.expected ? ` · ${N(p.info.skipped.expected)} ${L('متوقع (متسابة)', 'expected (left out)')}` : ''}</span>` : sh.type === 'skip' ? `<span class="pill mut">${L('متجاهَل', 'Skipped')}</span>` : p?.miss?.length ? `<span class="pill bad">${L('أعمدة ناقصة', 'Missing columns')}</span>` : `<span class="pill ok">${N(p?.made || 0)} ${L('سجل', 'records')}</span>`;
    return `<div class="card" style="padding:14px 16px"><div class="bar" style="margin:0"><b class="grow">${esc(sh.name)} <span class="note">· ${N(Math.max(0, sh.rows.length - sh.headRow - 1))} ${L('صف', 'rows')}</span></b>
      <select style="max-width:260px" data-chg="pjType" data-s="${i}">${typeOpts(sh.type)}</select>${status}</div>
      ${TYPES[sh.type] ? `<details style="margin-top:8px"><summary class="note">${L('ربط الأعمدة وصف العناوين', 'Column mapping & header row')}${p?.errs?.length ? ` · <span class="bad">${p.errs.length} ${L('صف به مشكلة', 'rows with problems')}</span>` : ''}</summary>
        <div class="fg" style="margin-top:10px"><label class="f">${L('صف العناوين', 'Header row')}<select data-chg="pjHead" data-s="${i}">${opt([['-1', L('بدون عناوين', 'No header row')], ...sh.rows.slice(0, 15).map((r, k) => [String(k), `${k + 1}: ${r.filter(Boolean).slice(0, 3).join(' · ').slice(0, 40)}`])], sh.noHead ? '-1' : String(sh.headRow))}</select></label>
        ${TYPES[sh.type].fields.map(f => `<label class="f">${L(f.ar, f.en)}${f.req ? ' *' : ''}<select data-chg="pjMap" data-s="${i}" data-k="${f.k}">${colOpts(sh.map[f.k])}</select></label>`).join('')}</div>
        ${p?.miss?.length ? `<div class="alert">${L('مطلوب', 'Required')}: ${p.miss.map(f => L(f.ar, f.en)).join('، ')}</div>` : ''}${(p?.errs || []).slice(0, 15).map(([n, m]) => `<div class="alert">${L('صف', 'Row')} ${esc(n)}: ${esc(m)}</div>`).join('')}</details>` : ''}</div>`;
  }).join('');
  const counts = by(ctx.ops.filter(o => !o.del), o => o.c), nDel = ctx.ops.filter(o => o.del).length;
  const existing = PJ.isNew || PJ.all ? 0 : list('txns').filter(t => t.pid === PJ.pid).length + list('contracts').filter(k => k.pid === PJ.pid).length;
  const CN = { txns: L('سند', 'vouchers'), contracts: L('عقد', 'contracts'), units: L('وحدة', 'units'), customers: L('عميل', 'customers'), vendors: L('مورد', 'vendors'), liabs: L('التزام', 'obligations'), leases: L('عقد إيجار', 'leases'), boq: L('بند مقايسة', 'BOQ items'), accounts: L('حساب', 'accounts'), projects: L('مشروع', 'projects'), partners: L('شريك', 'partners') };
  return head + proj + up + `<div class="card"><h2>${L('٣. الشيتات اللي اتعرف عليها', '3. Sheets recognised')}</h2><p class="sub">${L('غيّر نوع أي شيت لو التخمين مش مظبوط، أو اختار "تجاهل".', 'Change any sheet type if the guess is wrong, or choose "skip".')}</p></div>${rowsHtml}
    <div class="card"><h2>${L('٤. الاستيراد', '4. Import')}</h2>
    <p class="sub">${L('الشيت مفيهوش عمود حساب، فالحركات بتتوزع حسب طريقة الدفع: النقدي على خزينة (رئيسية أو فرعية)، والشيكات والتحويلات و«عند الاستلام» على بنك. اختار حساب موجود أو خلّي النظام يعمله.', 'The sheet has no account column, so movements are split by payment method: cash to a cash box (main or branch), cheques, transfers and “on receipt” to a bank. Pick existing accounts or have new ones created.')}</p>
    <div class="fg" style="margin-bottom:10px"><label class="f">${L('الحركات النقدية', 'Cash movements')}${accSelect('cash', 'impAccK', PJ.all ? '' : PJ.isNew ? PJ.code : PJ.pid)}</label><label class="f">${L('الشيكات والتحويلات', 'Cheques & transfers')}${accSelect('bank', 'impAccK', PJ.all ? '' : PJ.isNew ? PJ.code : PJ.pid)}</label>
    ${PJ.consCash != null ? `<label class="f">${L('مدفوعات المقاولين (دفتر الإنشاءات)', 'Contractor payments (construction ledger)')}<select data-chg="pjConsCash">${opt([['0', L('تتسجل على المورد فقط (الفلوس طالعة في دفتر الشركة)', 'Vendor only (cash already in the company ledger)')], ['1', L('تتسجل كسندات صرف من الخزينة/البنك', 'Post as payment vouchers from cash/bank')]], PJ.consCash ? '1' : '0')}</select></label>` : ''}
    ${CAN.approve ? `<label class="f">${L('حالة السجلات', 'Record status')}<select data-chg="impAppr">${opt([['0', L('مسودة للمراجعة', 'Draft for review')], ['1', L('معتمدة (أرصدة تاريخية)', 'Approved (historic balances)')]], IMP.approved ? '1' : '0')}</select></label>` : ''}</div>
    ${existing ? `<div class="alert">${L(`المشروع ده فيه بالفعل ${existing} حركة/عقد (زي الأرصدة الافتتاحية من الوثيقة). لو الملف ده بيحل محلها، فعّل الاستبدال عشان الأرقام متتكررش.`, `This project already has ${existing} movements/contracts (e.g. opening balances). If this file replaces them, turn on replace so figures are not doubled.`)}
      <label style="display:flex;gap:8px;align-items:center;margin-top:6px;font-weight:600"><input type="checkbox" data-chg="pjReplace" style="width:auto;min-height:0" ${PJ.replace ? 'checked' : ''}> ${L('استبدال حركات وعقود ووحدات المشروع الحالية', "Replace the project's current movements, contracts and units")}</label></div>` : ''}
    ${miss ? `<div class="alert">${miss}</div>` : `<p class="sub">${L('هيتعمل / يتحدث', 'Will create / update')}: ${Object.entries(counts).map(([c, a]) => `<b class="num">${a.length}</b> ${CN[c] || c}`).join(' · ') || '—'}${nDel ? ` · <span class="bad">${L('حذف', 'delete')} <b class="num">${nDel}</b></span>` : ''}</p>`}
    <div class="bar"><span class="grow note">${L('السندات بتدخل مسودة للمراجعة، والاستيراد كله دفعة واحدة تقدر تتراجع عنها.', 'Vouchers come in as drafts; the whole import is one batch you can undo.')}</span><button class="btn pri" data-act="pjRun" ${!miss && ctx.ops.length && CAN.write ? '' : 'disabled'}>${L('استيراد المشروع', 'Import project')} · ${N(ctx.ops.length)}</button></div></div>`;
}
ACT.pjStart = () => { PJ.open = true; PJ.result = null; PJ.detected = ''; if (!PJ.pid) PJ.pid = Q.project || [...list('projects')].sort((a, b) => list('txns').filter(t => t.pid === b.id).length - list('txns').filter(t => t.pid === a.id).length)[0]?.id || ''; if (!list('projects').length) PJ.isNew = true; render(); };
ACT.pjClose = () => { PJ.open = false; render(); };
ACT.pjAgain = () => { PJ.result = null; PJ.file = ''; render(); };
ACT.pjOpen = el => { PJ.open = false; PJ.result = null; Q.project = el.dataset.id; render(); };
ACT.pjTpl = () => pjTemplate();
ACT.pjRun = () => pjRun();
ACT.pjNew = el => { PJ.all = el.value === '2'; PJ.isNew = el.value === '1'; render(); };
ACT.pjConsCash = el => { PJ.consCash = el.value === '1'; render(); };
ACT.pjPid = el => { PJ.pid = el.value; render(); };
ACT.pjReplace = el => { PJ.replace = el.checked; render(); };
ACT.pjSector = el => { PJ.sector = el.value; render(); };
ACT.pjType = el => { const sh = PJ.sheets[+el.dataset.s]; sh.type = el.value; sh.dup = false; sh.other = ''; if (TYPES[sh.type]) { pjUse(sh); autoMap(); sh.map = { ...IMP.map }; } render(); };
ACT.pjHead = el => { const sh = PJ.sheets[+el.dataset.s], v = +el.value; sh.noHead = v < 0; sh.headRow = Math.max(0, v); pjUse(sh); autoMap(); sh.map = { ...IMP.map }; render(); };
ACT.pjMap = el => { const sh = PJ.sheets[+el.dataset.s]; sh.map[el.dataset.k] = el.value === '' ? null : +el.value; render(); };
document.addEventListener('input', e => { const n = e.target.dataset?.inp; if (n === 'pjCode') PJ.code = e.target.value; if (n === 'pjName') PJ.name = e.target.value; });
document.addEventListener('change', async e => {
  if (e.target.dataset?.file !== 'pj') return; const f = e.target.files?.[0]; if (!f) return;
  try { IMP.batch = null; await pjRead(f); render(); } catch (x) { console.error(x); toast(L('تعذر قراءة الملف', 'Could not read the file')); }
});

/* ---------- Crown project ledger ("listing") format ----------
   Ledger sheet: one row per movement with unit / customer / partner tags.
   Due sheet: uncollected installments (لم_يحصل).  Analysis sheet: per-unit totals and remaining per year. */
const SPECIAL = { cons: ['مصروفات إنشائية — دفتر المقاولين (مراحل وبنود)', 'Construction expenses ledger (stages & items)'], sharesMatrix: ['مصفوفة نسب الشركاء لكل مشروع', 'Partner-shares matrix'], ledger: ['دفتر حركة المشروع (Listing)', 'Project ledger (listing)'], due: ['الأقساط غير المحصلة (تتربط بالدفتر)', 'Uncollected installments (linked to ledger)'], analysis: ['التحليلي — إجمالي ورصيد كل وحدة', 'Analysis — unit totals & balances'] };
const hIdx = (H, ...names) => { const N = H.map(normA); for (const n of names) { const i = N.indexOf(normA(n)); if (i >= 0) return i; } for (const n of names) { const i = N.findIndex(h => h.includes(normA(n))); if (i >= 0) return i; } return -1; };
function specialType(sh) {
  const H = (sh.rows[sh.headRow] || []).map(c => normA(c)); const has = k => H.some(h => h === normA(k) || h.includes(normA(k)));
  if (has('نوع المتعامل') && has('بيان الحركه') && has('المبلغ') && has('موقف التحصيل')) return 'ledger';
  if (has('لم يحصل') && has('الوحده نوع الحركه')) return 'due';
  const years = (sh.rows[sh.headRow] || []).filter(c => /^(19|20)\d\d$/.test(String(c ?? '').trim())).length;
  const units = sh.rows.slice(sh.headRow + 1).filter(r => r.some(c => /شق[هة]|unit|محل/i.test(String(c ?? '')))).length;
  if ((years >= 5 || /تحليل/.test(normA(sh.name))) && units >= 2 && has('الوحده نوع الحركه')) return 'analysis';
  return null;
}
const cleanName = s => String(s ?? '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
const custName = s => cleanName(s).replace(/\s*C$/, '').trim();
const unitName = s => { const c = cleanName(s); const m = c.match(/^شق[هة]\s*رقم\s*\(?\s*(\d+)\s*\)?$/); return m ? `شقة رقم (${m[1].padStart(2, '0')})` : c; };
function buildLedger(ctx, sheets, errs) {
  const led = sheets.filter(s => s.type === 'ledger'), dues = sheets.filter(s => s.type === 'due'), ans = sheets.filter(s => s.type === 'analysis');
  const C = {}, U = {}, TX = [], LB = {}, PM = {}, skipped = { expected: 0, empty: 0 };
  let ledgerUnpaid = false;
  const kindOf = s => E.kind(s) === 'payment' && has(s, 'سنوي', 'سنويه') ? 'annual' : E.kind(s);
  led.forEach(sh => {
    const H = sh.rows[sh.headRow]; const g = (...n) => hIdx(H, ...n);
    const c = { rec: g('رقم الايصال'), date: g('التاريخ'), type: g('نوع المتعامل'), desc: g('بيان الحركه'), amt: g('المبلغ'), meth: g('سند السداد نوع التحصيل', 'سند السداد'), chq: g('رقم الشيك القائم بالتحصيل', 'رقم الشيك'), st: g('موقف التحصيل'), note: g('ملاحظات التحصيل'), cdate: g('تاريخ التحصيل'),
      month: g('الشهر'), grp: g('شراكه'), unit: g('الوحده نوع الحركه'), party: g('اسم المتعامل تفاصيل الحركه', 'اسم المتعامل'), floor: g('الدور'), code: g('كود الوحده'), dir: g('الاتجاه'), area: g('المساحه'), deliv: g('موعد التسليم'), proj: g('المشروع'), price: g('سعر الوحده'), ppm: g('سعر المتر'), loc: g('الموقع'), key: g('column2') };
    sh.rows.slice(sh.headRow + 1).forEach((r, k) => {
      const v = i => (i >= 0 ? r[i] : ''), n = sh.headRow + k + 2;
      const amt = pNum(v(c.amt)); if (amt == null || amt === 0) return;
      const pid = ref(ctx, 'project', v(c.proj) || IMP.forcePid), typ = String(v(c.type) || ''), desc = String(v(c.desc) || ''), st = normA(v(c.st));
      const isClient = has(typ, 'عميل'), uRaw = v(c.unit), uName = unitName(uRaw), cust = custName(v(c.party));
      const pm = PM[pid] = PM[pid] || {}; if (!pm.region && v(c.loc) && String(v(c.loc)).trim() !== '0') pm.region = cleanName(v(c.loc)); if (!pm.group && v(c.grp) && String(v(c.grp)).trim() !== '0') pm.group = cleanName(v(c.grp));
      if (!st) { skipped.empty++; return; }
      if (has(st, 'متوقع')) { skipped.expected++; return; }
      if (has(st, 'مديونيه')) {
        const cr = cleanName(uRaw) || cleanName(v(c.party)) || L('غير محدد', 'Unspecified'), d = pDate(v(c.date)) || pDate(v(c.month)) || TODAY;
        const g = LB[pid + '|' + normA(cr)] = LB[pid + '|' + normA(cr)] || { creditor: cr, type: E.liab(typ + ' ' + cr), pid, sched: [], note: '' };
        g.sched.push({ n: g.sched.length + 1, d, p: Math.abs(amt), i: 0, paid: false, m: cleanName(v(c.party)) }); return;
      }
      if (isClient && amt < 0) {
        const d = pDate(v(c.cdate)) || pDate(v(c.date)) || TODAY, mr = v(c.meth), isCash = !mr || has(mr, 'نقد', 'cash');
        TX.push({ n, pid, cat: 'sales', partner: '', party: cust, d, amt, desc: L('مرتجع / استرداد عميل', 'Customer refund') + (desc ? ' · ' + cleanName(desc) : ''), isCash, meth: isCash ? 'cash' : has(mr, 'شيك') ? 'cheque' : 'transfer', chq: String(v(c.chq) || ''), doc: String(v(c.rec) || v(c.key) || ''), ck: '', note: String(v(c.note) || '') });
        return;
      }
      if (isClient && uRaw) {
        const ukey = pid + '|' + normA(uName), u = U[ukey] = U[ukey] || { pid, name: uName };
        if (v(c.code)) u.ref = String(v(c.code)).trim(); if (v(c.floor)) u.floor = cleanName(String(v(c.floor)).split('_').slice(-1)[0] || v(c.floor));
        if (v(c.dir)) u.dir = cleanName(v(c.dir)); if (pNum(v(c.area))) u.area = pNum(v(c.area)); if (pNum(v(c.ppm))) u.ppm = pNum(v(c.ppm)); if (pNum(v(c.price))) u.price = pNum(v(c.price));
        if (pDate(v(c.deliv))) u.deliv = pDate(v(c.deliv)); if (v(c.loc)) u.loc = cleanName(v(c.loc));
        const ck = ukey + '|' + normA(cust), K = C[ck] = C[ck] || { pid, ukey, cust, inst: [], dates: [] };
        const paid = !has(st, 'لم'); if (!paid) ledgerUnpaid = true;
        const d = pDate(v(c.date)) || pDate(v(c.month)) || TODAY;
        K.inst.push({ d, a: Math.abs(amt), k: kindOf(desc), s: paid ? 'paid' : 'due', ...(paid ? { pd: pDate(v(c.cdate)) || d, tx: 'ledger' } : {}), pm: has(v(c.meth), 'نقد') ? 'cash' : 'bank', ins: has(v(c.meth), 'شيك') ? 'cheque' : has(v(c.meth), 'امانه') ? 'note' : '' });
        K.dates.push(d);
        if (!paid) return;
      }
      if (!/تم/.test(st) && !isClient) return;
      if (isClient && has(st, 'لم')) return;
      let cat = has(typ, 'شريك', 'شركاء') ? 'partners' : isClient ? 'sales' : has(typ, 'عمول') ? 'commission' : has(typ, 'تمويل داخلي') ? 'interco' : has(typ, 'تمويل', 'قرض', 'قروض', 'ممول') && !has(typ, 'ارض') ? 'loan' : has(typ, 'ارض') ? 'land' : has(typ, 'مصروفات مبيعات', 'تسويق', 'دعايه') ? (amt > 0 ? 'other' : 'salesExp') : has(typ, 'ادارة مشروع', 'اداره مشروع') ? 'admin' : has(typ, 'مصروف') ? (has(desc, 'انشائ', 'مقاول') ? 'construction' : 'admin') : E.cat(typ + ' ' + desc);
      let partner = '', party = isClient ? cust : cleanName(uRaw);
      if (cat === 'partners') { const pn = cleanName(String(uRaw).replace(new RegExp(String(pid).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '')); partner = ref(ctx, 'partner', pn); party = pn; }
      const d = pDate(v(c.cdate)) || pDate(v(c.date)) || TODAY, mr = v(c.meth), isCash = !mr || has(mr, 'نقد', 'cash');
      TX.push({ n, pid, cat, partner, party, d, amt, desc: cleanName(desc), isCash, meth: isCash ? 'cash' : has(mr, 'شيك', 'cheque') ? 'cheque' : 'transfer', chq: String(v(c.chq) || ''), doc: String(v(c.rec) || v(c.key) || ''), ck: (cat === 'sales' || cat === 'commission') && uRaw ? pid + '|' + normA(uName) + '|' + normA(cust) : '', note: String(v(c.note) || '') });
    });
  });
  (ledgerUnpaid ? [] : dues).forEach(sh => {
    const H = sh.rows[sh.headRow]; const g = (...n) => hIdx(H, ...n);
    const c = { proj: g('المشروع'), unit: g('الوحده نوع الحركه'), party: g('اسم المتعامل تفاصيل الحركه', 'اسم المتعامل'), date: g('التاريخ'), desc: g('بيان الحركه'), meth: g('سند السداد نوع التحصيل', 'سند السداد'), amt: g('لم يحصل') };
    let lastP = '';
    sh.rows.slice(sh.headRow + 1).forEach(r => {
      const v = i => (i >= 0 ? r[i] : '');
      if (r.some(x => /total/i.test(String(x ?? '')))) return;
      if (v(c.proj)) lastP = v(c.proj);
      const amt = pNum(v(c.amt)), d = pDate(v(c.date)); if (!amt || !d || !v(c.unit)) return;
      const pid = ref(ctx, 'project', lastP || IMP.forcePid), uName = unitName(v(c.unit)), cust = custName(v(c.party));
      const ukey = pid + '|' + normA(uName); U[ukey] = U[ukey] || { pid, name: uName };
      const ck = ukey + '|' + normA(cust), K = C[ck] = C[ck] || { pid, ukey, cust, inst: [], dates: [] };
      K.inst.push({ d, a: Math.abs(amt), k: kindOf(v(c.desc)), s: 'due', pm: has(v(c.meth), 'نقد') ? 'cash' : 'bank', ins: '' });
    });
  });
  const AN = {};
  (ledgerUnpaid ? [] : ans).forEach(sh => {
    const H = sh.rows[sh.headRow].map(x => String(x ?? '').trim()); const ui = hIdx(H, 'الوحده نوع الحركه'), pi = hIdx(H, 'اسم المتعامل تفاصيل الحركه', 'اسم المتعامل');
    const yrs = H.map((h, i) => /^(19|20)\d\d$/.test(h) ? i : -1).filter(i => i >= 0);
    const runs = []; yrs.forEach(i => { const last = runs[runs.length - 1]; if (last && i - last[last.length - 1] === 1) last.push(i); else runs.push([i]); });
    const remRun = runs.length > 1 ? runs[runs.length - 1] : [], colRun = runs.length > 1 ? runs[0] : [];
    sh.rows.slice(sh.headRow + 1).forEach(r => {
      const u = r[ui]; if (!u || !/شق|unit|محل|وحد/i.test(String(u))) return;
      const nums = r.map(pNum).filter(x => x != null && x > 0); const total = nums[nums.length - 1];
      AN[normA(unitName(u)) + '|' + normA(custName(r[pi]))] = { total, rem: remRun.map(i => ({ y: H[i], a: pNum(r[i]) || 0 })), col: colRun.map(i => ({ y: H[i], a: pNum(r[i]) || 0 })) };
    });
  });
  /* units */
  const uid2 = {};
  Object.entries(U).forEach(([k, u]) => {
    const exist = ctx.U[k]; const id = exist || uid('u'); uid2[k] = id; ctx.U[k] = id;
    const base = exist && get('units', id) ? (({ id: _i, by, at, ...d }) => d)(get('units', id)) : {};
    ctx.ops.push({ c: 'units', id, data: { ...base, pid: u.pid, code: u.name, ref: u.ref || base.ref || '', floor: u.floor || base.floor || '', dir: u.dir || base.dir || '', type: 'res', area: u.area || base.area || 0, ppm: u.ppm || base.ppm || (u.price && u.area ? Math.round(u.price / u.area) : 0), deliv: u.deliv || base.deliv || '', status: Object.values(C).some(K => K.ukey === k) ? 'sold' : base.status || 'available' } });
  });
  /* contracts */
  const cid = {};
  Object.entries(C).forEach(([ck, K]) => {
    const unit = uid2[K.ukey], cust = ref(ctx, 'customer', K.cust), u = U[K.ukey];
    const dup = list('contracts').find(x => x.unit === unit && x.cust === cust && x.status !== 'cancelled');
    if (dup) { errs.push(['—', `${L('يوجد عقد بالفعل', 'Contract already exists')}: ${K.cust} · ${u.name}`]); cid[ck] = dup.id; return; }
    const inst = K.inst.sort((a, b) => a.d.localeCompare(b.d));
    const an = AN[normA(u.name) + '|' + normA(K.cust)] || Object.entries(AN).find(([k]) => k.startsWith(normA(u.name) + '|'))?.[1];
    const price = an?.total || u.price || sum(inst, i => i.a);
    if (an) an.col.forEach(({ y, a }) => { const got = sum(inst.filter(i => i.s === 'paid' && i.d.startsWith(y)), i => i.a); const gap = Math.round(a - got); if (gap > 1) { const d = y === TODAY.slice(0, 4) ? TODAY : `${y}-12-31`; inst.push({ d, a: gap, k: 'payment', m: L('محصّل حسب التحليلي — غير مفصل في الدفتر', 'Collected per analysis — not itemised in the ledger'), s: 'paid', pd: d, tx: 'analysis', pm: 'bank', ins: '' }); } });
    if (an) an.rem.forEach(({ y, a }) => { const known = sum(inst.filter(i => i.s !== 'paid' && i.d.startsWith(y)), i => i.a); const gap = Math.round(a - known); if (gap > 1) inst.push({ d: `${y}-12-31`, a: gap, k: 'payment', m: L('رصيد السنة — غير مفصل في الشيت', 'Year balance — not itemised in the sheet'), s: 'due', pm: 'bank', ins: '' }); });
    else { const gap = Math.round(price - sum(inst, i => i.a)); if (gap > 1) inst.push({ d: u.deliv || addM(TODAY, 12), a: gap, k: 'payment', m: L('باقي التعاقد — غير مفصل في الشيت', 'Contract balance — not itemised'), s: 'due', pm: 'bank', ins: '' }); }
    inst.sort((a, b) => a.d.localeCompare(b.d));
    const commRow = TX.find(t => t.cat === 'commission' && t.ck === ck), cm = commRow ? Math.round(Math.abs(commRow.amt) / price * 1000) / 10 : 0;
    const id = uid('k'); cid[ck] = id;
    ctx.ops.push({ c: 'contracts', id, data: { unit, cust, pid: K.pid, date: inst[0]?.d || TODAY, price, cm, pen: 0, doc: `${K.pid}-${(u.ref || u.name).replace(/\s+/g, '')}`, status: 'active', st: IMP.approved ? 'approved' : 'draft', inst, note: L('مستورد من دفتر المشروع', 'Imported from the project ledger') } });
  });
  /* treasury */
  const docs = new Set(list('txns').map(t => normA(t.doc)).filter(Boolean));
  TX.forEach(t => {
    const doc = t.doc ? `${t.doc}` : `LST-${t.pid}-${t.n}`;
    if (t.doc && docs.has(normA(doc))) return errs.push([t.n, L('رقم المستند موجود من قبل — تم التخطي', 'Document no. already exists — skipped')]);
    ctx.ops.push({ c: 'txns', id: uid('t'), data: { date: t.d, dir: t.amt > 0 ? 'in' : 'out', cat: t.cat, sub: t.cat === 'partners' ? '' : t.desc, amount: Math.abs(t.amt), acc: accFor(ctx, t.isCash), pid: t.pid, party: t.party, method: t.meth, chequeNo: t.chq, doc, note: t.note, st: IMP.approved ? 'approved' : 'draft', ...(t.partner ? { partner: t.partner } : {}), ...(t.ck && cid[t.ck] ? { contract: cid[t.ck] } : {}) } });
  });
  Object.values(LB).forEach(g => { g.sched.sort((a, b) => a.d.localeCompare(b.d)); g.sched.forEach((s, i) => s.n = i + 1); ctx.ops.push({ c: 'liabs', id: uid('d'), data: { ...g, note: L('من دفتر الشركة (مديونيه)', 'From the company ledger (obligations)') } }); });
  Object.entries(PM).forEach(([pid, m]) => { const d = projData(ctx, pid); if (!d) return; if (m.region && !d.region) d.region = m.region; if (m.group && !d.group) d.group = m.group; });
  return { units: Object.keys(U).length, contracts: Object.keys(C).length, txns: TX.length, liabs: Object.keys(LB).length, skipped, ledgerUnpaid };
}

/* project record being built in this import (existing or new), to merge region / group / shares */
function projData(ctx, pid) {
  let op = ctx.ops.find(o => o.c === 'projects' && o.id === pid && !o.del);
  if (!op) { const cur = get('projects', pid); if (!cur) return null; const { id, by, at, ...d } = cur; op = { c: 'projects', id: pid, data: { ...d, shares: [...(d.shares || [])] } }; ctx.ops.push(op); }
  return op.data;
}
/* ---------- partner-shares matrix (project × partner fractions) ---------- */
function isShareMatrix(sh) {
  const H = (sh.rows[sh.headRow] || []).map(c => normA(c)); const has_ = k => H.some(h => h === normA(k));
  return has_('المشروع') && (has_('الموقع') || has_('شريك')) && (/%/.test(sh.name) || H.length >= 6) && sh.rows.slice(sh.headRow + 1, sh.headRow + 12).some(r => r.some(c => typeof c === 'number' && c > 0 && c <= 1));
}
function buildShares(ctx, sheets) {
  let n = 0;
  sheets.filter(s => s.type === 'sharesMatrix').forEach(sh => {
    const H = sh.rows[sh.headRow].map(c => String(c ?? '').trim()), pi = hIdx(H, 'المشروع'), gi = hIdx(H, 'شريك'), li = hIdx(H, 'الموقع');
    const start = Math.max(pi, gi, li) + 1; let end = H.findIndex((h, i) => i >= start && !h); if (end < 0) end = H.length;
    sh.rows.slice(sh.headRow + 1).forEach(r => {
      const code = String(r[pi] ?? '').trim(); if (!code) return;
      const shares = []; for (let i = start; i < end; i++) { const v = pNum(r[i]); if (v && v > 0) shares.push({ partner: ref(ctx, 'partner', cleanName(H[i])), pct: Math.round((v <= 1 ? v * 100 : v) * 100) / 100 }); }
      const pid = ref(ctx, 'project', code), d = projData(ctx, pid); if (!d) return;
      if (li >= 0 && r[li] && String(r[li]).trim() !== '0') d.region = cleanName(r[li]); if (gi >= 0 && r[gi]) d.group = cleanName(r[gi]);
      if (shares.length) { d.shares = shares; n++; }
    });
  });
  return n;
}
/* ---------- construction-expenses ledger (recurring per phase / project) ---------- */
function isConsLedger(sh) {
  const H = (sh.rows[sh.headRow] || []).map(c => normA(c)); const has_ = k => H.some(h => h === normA(k) || h.includes(normA(k)));
  return has_('المورد المقاول') && has_('الاجمالي') && has_('المدفوع') && has_('المشروع') && has_('التاريخ');
}
function buildCons(ctx, sheets, errs) {
  let certs = 0, pays = 0;
  sheets.filter(s => s.type === 'cons').forEach(sh => {
    const H = sh.rows[sh.headRow]; const g = (...n) => hIdx(H, ...n);
    const c = { date: g('التاريخ'), proj: g('المشروع'), stage: g('تحليلي', 'تحليل'), cat: g('النوع'), mov: g('الحركه'), vend: g('المورد المقاول'), desc: g('البيان'), qty: g('الكميه'), unit: g('وحده القياس'), rate: g('سعر الوحده'), total: g('الاجمالي'), paid: g('المدفوع'), st: g('كراون'), note: g('الملاحظات') };
    sh.rows.slice(sh.headRow + 1).forEach((r, k) => {
      const v = i => (i >= 0 ? r[i] : ''), n = sh.headRow + k + 2;
      const total = pNum(v(c.total)), paid = pNum(v(c.paid)); if (!total && !paid) return;
      if (!v(c.proj) && !v(c.vend) && !v(c.date)) return; /* totals row */
      if (/^(total|الاجمالي|اجمالي|grand total)/i.test(normA(r.find(x => typeof x === 'string' && x.trim()) || ''))) return;
      const pid = ref(ctx, 'project', v(c.proj) || IMP.forcePid), vname = cleanName(v(c.vend)) || L('مورد غير محدد', 'Unspecified vendor');
      const catTxt = cleanName(v(c.cat)), vend = ref(ctx, 'vendor', vname);
      const vop = ctx.ops.find(o => o.c === 'vendors' && o.id === vend); if (vop && !vop.typed) { vop.data.type = has(catTxt, 'مقاول') ? 'contractor' : catTxt ? 'supplier' : 'other'; vop.data.pid = pid; vop.typed = true; }
      const d = pDate(v(c.date)) || TODAY, stage = cleanName(v(c.stage)), desc = cleanName(v(c.desc)), mov = cleanName(v(c.mov));
      if (total) { certs++; ctx.ops.push({ c: 'certs', id: uid('r'), data: { kind: 'cert', vendor: vend, pid, desc: desc || catTxt, qty: pNum(v(c.qty)) || 0, unit: cleanName(v(c.unit)), rate: pNum(v(c.rate)) || 0, adv: 0, ret: 0, wht: 0, vat: 0, gross: Math.round(total), advA: 0, retA: 0, whtA: 0, vatA: 0, net: Math.round(total), date: d, doc: `CN-${pid}-${n}`, st: IMP.approved ? 'approved' : 'draft', stage, cat: catTxt, mov } }); }
      if (paid) {
        pays++;
        const isCash = has(mov, 'نقد'), method = has(mov, 'شيك') ? 'cheque' : isCash ? 'cash' : 'transfer';
        if (PJ.consCash) ctx.ops.push({ c: 'txns', id: uid('t'), data: { date: d, dir: paid > 0 ? 'out' : 'in', cat: 'construction', sub: catTxt || stage, amount: Math.abs(paid), acc: accFor(ctx, isCash), pid, party: vname, vendor: vend, method, doc: `CP-${pid}-${n}`, note: desc, st: IMP.approved ? 'approved' : 'draft', stage } });
        else ctx.ops.push({ c: 'vpay', id: uid('p'), data: { vendor: vend, pid, date: d, amount: paid, method, desc, stage, cat: catTxt, doc: `CP-${pid}-${n}`, status: cleanName(v(c.st)) } });
      }
    });
  });
  return { certs, pays };
}
