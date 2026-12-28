const hrAdmin = () => { const b = (window.ACCESS && ACCESS.base) || CAN; return !!b.owner || !window.ACCESS || !ACCESS.on() || ACCESS.lvl('hr') >= 3; };
'use strict';
/* ================= HR: employees, fingerprint attendance, leaves & permissions, monthly payroll, payslips, employee portal =================
   employees  {name, code (fingerprint no.), job, dept, phone, email, basic, allow, hireD, active, start?, end?}
   attm       id = emp|YYYY-MM  {emp, ym, days: {YYYY-MM-DD: {in:'HH:MM', out:'HH:MM'}}, src}
   leaves     {emp, type: leave|sick|perm|mission, from, to, hours, st: pending|approved|rejected, note}
   hrx        {emp, ym, type: adv|pen|bonus, amount, note}            advances, penalties, bonuses for a month
   payruns    {ym, lines:[…], total, acc, txn, st: draft|sent|paid, pub}
   slips      {emp, ym, run, line, att, pub, at}                        published payslips the employee can see */
const HR0 = { start: '09:00', end: '17:00', grace: 15, off: [5], otMin: 30, otX: 1.5, lateX: 1, absX: 1, earlyAsLate: true, perms: 2, permH: 2, autoPerm: true, forgive: 0, leaveDays: 21, monthDays: 30 };
const HRS = () => ({ ...HR0, ...(S.settings?.hr || {}) });
// department schedules (settings hr.depts: [{name, start, end, grace, off}]) — an employee's own start/end still wins
const deptKey = s => String(s || '').trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').toLowerCase();
const deptPol = name => (HRS().depts || []).find(d => d.name && deptKey(d.name) === deptKey(name));
const empPol = e => { const P = HRS(), d = deptPol(e?.dept); if (!d) return P; const o = { ...P }; ['start', 'end'].forEach(k => { if (d[k]) o[k] = d[k]; }); if (d.grace !== '' && d.grace != null) o.grace = +d.grace; if (Array.isArray(d.off)) o.off = d.off; return o; };
const DOW = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const toMin = t => { if (t == null || t === '') return null; if (typeof t === 'number') return Math.round((t % 1) * 1440); const m = String(t).trim().match(/(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(am|pm|ص|م)?/i); if (!m) return null; let h = +m[1]; const ap = (m[3] || '').toLowerCase(); if ((ap === 'pm' || ap === 'م') && h < 12) h += 12; if ((ap === 'am' || ap === 'ص') && h === 12) h = 0; return h * 60 + +m[2]; };
const mhm = m => m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const ymOf = d => String(d || '').slice(0, 7), ymNow = () => TODAY.slice(0, 7);
// payroll month: «يوم بداية شهر المرتبات» (cut) — e.g. 26 → payroll month 2026-12 = 26/11 … 25/12; 1 or empty = calendar month
const payDays = ym => { const c = +(HRS().cut || 0); if (!(c > 1 && c <= 28)) return ymDays(ym); const [y, m] = ym.split('-').map(Number), s = new Date(Date.UTC(y, m - 2, c)), e = new Date(Date.UTC(y, m - 1, c - 1)), out = [];
  for (let d = s; d <= e; d = new Date(d.getTime() + 864e5)) out.push(d.toISOString().slice(0, 10)); return out; };
const payRange = ym => { const ds = payDays(ym); return [ds[0], ds[ds.length - 1]]; };
const ymDays = ym => { const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`); };
const ymLabel = ym => { const [y, m] = (ym || '').split('-'); return `${['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'][+m - 1] || ''} ${y || ''}`; };
const empName = id => get('employees', id)?.name || '';
const isHR = () => { const b = (window.ACCESS && ACCESS.base) || CAN; return b.owner || !ACCESS.on?.() || ACCESS.lvl('hr') >= 2; };
const myEmp = () => { if ((ACCESS.base || CAN).owner && !ACCESS.me?.()?.emp) return Q.meE || ''; return ACCESS.me?.()?.emp || ''; };
const LV_T = { leave: ['إجازة اعتيادية', 'Annual leave'], sick: ['إجازة مرضية', 'Sick leave'], perm: ['إذن (ساعات)', 'Permission (hours)'], mission: ['مأمورية', 'Work mission'] };
const LV_S = { mgr: ['عند المدير المباشر', 'With direct manager', 'warn'], pending: ['عند شؤون العاملين', 'With HR', 'warn'], approved: ['معتمد', 'Approved', 'ok'], rejected: ['مرفوض', 'Rejected', 'bad'] };
const lvPill = l => { const x = LV_S[l.st] || LV_S.pending; return `<span class="pill ${x[2]}">${L(x[0], x[1])}</span>${l.mdec ? `<br><span class="note">${l.st === 'rejected' && l.mdec.s === 'rejected' ? L('رفضه', 'Rejected by') : L('وافق عليه', 'Approved by')} ${esc(empName(l.mdec.emp) || '')}</span>` : ''}`; };
const AST = { ok: ['منتظم', 'On time', 'ok'], late: ['متأخر', 'Late', 'warn'], perm: ['إذن', 'Permission', ''], forg: ['متأخر (متسامح فيه)', 'Late (forgiven)', ''], abs: ['غياب', 'Absent', 'bad'], leave: ['إجازة', 'Leave', ''], off: ['راحة', 'Day off', ''], miss: ['بصمة ناقصة', 'Missing punch', 'warn'], fut: ['—', '—', ''] };
// ---------- the attendance policy applied to one employee for one month ----------
// «معفي من البصمة» (مدير): مفيش غياب ولا تأخير ولا تحذير «من غير بصمة» — بياخد مرتبه كامل؛ الغياب أو الإضافي يدوي من «تعديلات الشهر»
const attExempt = eid => get('employees', eid)?.field === 'x' || S.employees?.[eid]?.field === 'x';
function attendance(eid, ym) { if (attExempt(eid)) { const r = attendance0(eid, ym); return { ...r, has: false, exempt: true }; } return attendance0(eid, ym); }
function attendance0(eid, ym) {
  const e = get('employees', eid) || {}, P = empPol(e), st = toMin(e.start || P.start), en = toMin(e.end || P.end), PD = payDays(ym), rec = {};
  [...new Set(PD.map(d => d.slice(0, 7)))].forEach(k => Object.assign(rec, S.attm?.[`${eid}|${k}`]?.days || {}));
  Object.keys(rec).forEach(d => { if (!PD.includes(d)) delete rec[d]; });
  const lv = Object.values(S.leaves || {}).filter(l => l.emp === eid && l.st === 'approved');
  const onLeave = d => lv.find(l => l.type !== 'perm' && d >= l.from && d <= (l.to || l.from));
  const permOn = d => lv.filter(l => l.type === 'perm' && l.from === d);
  let permUsed = 0, forgiven = 0;
  const rows = PD.map(d => {
    const r = rec[d] || {}, i = toMin(r.in), o = toMin(r.out), dow = parseD(d).getDay(), off = (P.off || []).map(Number).includes(dow);
    const x = { d, dow, in: i, out: o, late: 0, early: 0, ot: 0, st: 'ok', note: '', g: r.inG || r.outG ? r : null };
    if (e.hireD && d < e.hireD) { x.st = 'fut'; return x; }
    const L0 = onLeave(d); if (L0) { x.st = 'leave'; x.note = L(...LV_T[L0.type]); return x; }
    if (off && i == null) { x.st = 'off'; return x; }
    if (i == null && o == null) { x.st = d > TODAY ? 'fut' : off ? 'off' : 'abs'; return x; }
    if (i == null || o == null) x.st = 'miss';
    if (!off) {
      if (i != null && i > st + (+P.grace || 0)) x.late = i - st;
      if (o != null && o < en) x.early = en - o;
    }
    const ot = off ? (o != null && i != null ? o - i : 0) : (o != null ? o - en : 0); if (ot >= (+P.otMin || 0)) x.ot = ot;
    let short = x.late + (P.earlyAsLate ? x.early : 0);
    const pm = permOn(d); if (pm.length && short) { const cov = sum(pm, l => (+l.hours || 0) * 60); permUsed++; x.note = L('إذن معتمد', 'Approved permission'); short = Math.max(0, short - cov); if (!short) { x.st = 'perm'; x.late = x.early = 0; } }
    if (short && x.st !== 'miss') {
      if (P.autoPerm && permUsed < +P.perms && short <= (+P.permH || 0) * 60) { permUsed++; x.st = 'perm'; x.note = L('اتحسب من رصيد الأذونات', 'Counted as a permission'); x.late = x.early = 0; }
      else if (forgiven < +P.forgive && permUsed < +P.perms) { forgiven++; x.st = 'forg'; x.note = L('ضمن عدد التأخيرات المسموح بيها', 'Within the forgiven lateness'); x.late = x.early = 0; }
      else x.st = 'late';
    }
    if (x.st === 'ok' && !(x.late || x.early)) x.st = 'ok';
    return x;
  });
  const T = { days: rows.filter(r => ['ok', 'late', 'perm', 'forg', 'miss'].includes(r.st)).length, abs: rows.filter(r => r.st === 'abs').length, lateN: rows.filter(r => r.st === 'late').length, lateM: sum(rows, r => r.late + (P.earlyAsLate ? r.early : 0)), otM: sum(rows, r => r.ot), leave: rows.filter(r => r.st === 'leave').length, perm: permUsed, forgiven, miss: rows.filter(r => r.st === 'miss').length };
  return { rows, T, has: Object.keys(rec).length > 0 };
}
function leaveBal(eid, y) {
  const P = HRS(), used = sum(Object.values(S.leaves || {}).filter(l => l.emp === eid && l.st === 'approved' && l.type === 'leave' && String(l.from).startsWith(y)), l => ymDays(ymOf(l.from)).filter(d => d >= l.from && d <= (l.to || l.from)).length + (ymOf(l.to || l.from) !== ymOf(l.from) ? ymDays(ymOf(l.to)).filter(d => d <= l.to).length : 0));
  const e = get('employees', eid) || {}; const total = +(e.leaveDays || P.leaveDays);
  return { total, used, left: total - used };
}
// ---------- one payroll line ----------
function payLine(eid, ym) {
  const e = get('employees', eid) || {}, P = empPol(e), A = attendance(eid, ym), basic = +e.basic || 0, allow = +e.allow || 0;
  const day = basic / (+P.monthDays || 30), minute = day / Math.max(1, (toMin(e.end || P.end) - toMin(e.start || P.start)) / 60) / 60;
  const ot = Math.round(A.T.otM * minute * (+P.otX || 0)), late = Math.round(A.T.lateM * minute * (+P.lateX || 0)), abs = Math.round(A.T.abs * day * (+P.absX || 0));
  const x = Object.values(S.hrx || {}).filter(h => h.emp === eid && h.ym === ym), adv = sum(x.filter(h => h.type === 'adv'), h => +h.amount), pen = sum(x.filter(h => h.type === 'pen'), h => +h.amount), bonus = sum(x.filter(h => h.type === 'bonus'), h => +h.amount);
  const gross = basic + allow + ot + bonus, ded = late + abs + adv + pen;
  return { emp: eid, name: e.name || '', code: e.code || '', job: e.job || '', basic, allow, ot, bonus, late, abs, adv, pen, gross, ded, net: Math.round(gross - ded), T: A.T, hasAtt: A.has || !!A.exempt, exempt: !!A.exempt };
}
/* ================= HR screen ================= */
VIEWS.hr = {
  t: ['الموارد <b>البشرية والرواتب</b>', 'HR <b>& payroll</b>'],
  render() {
    const tab = Q.hrT || 'emp', ym = Q.hrM || ymNow();
    if (Q.hrT === 'set' && !hrAdmin()) Q.hrT = 'emp';
    const tabs = [['emp', L('الموظفين', 'Employees')], ['att', L('الحضور والبصمة', 'Attendance')], ['lv', L('الإجازات والأذونات', 'Leaves & permissions')], ['adj', L('سلف وجزاءات ومكافآت', 'Advances, penalties, bonuses')], ['run', L('مسير الرواتب', 'Payroll run')], ...(hrAdmin() ? [['set', L('لائحة الحضور والإعدادات', 'Attendance policy')]] : [])];
    const pendLv = list('leaves').filter(l => l.st === 'pending' || l.st === 'mgr').length;
    const head = `<div class="bar" style="flex-wrap:wrap;gap:6px">${tabs.map(([k, t]) => `<button class="btn ${k === tab ? 'pri' : 'ghost'}" data-act="hrT" data-k="${k}">${t}${k === 'lv' && pendLv ? ` <span class="pill warn">${pendLv}</span>` : ''}</button>`).join('')}<span class="grow"></span>
      ${tab !== 'emp' && tab !== 'set' ? `<label class="f" style="max-width:170px">${L('الشهر', 'Month')}<input type="month" value="${esc(ym)}" data-chg="hrM"></label>${+(HRS().cut || 0) > 1 ? `<span class="pill" style="align-self:flex-end">${L('فترة المرتبات', 'Payroll period')}: ${D(payRange(ym)[0])} → ${D(payRange(ym)[1])}</span>` : ''}` : ''}</div>`;
    return head + (this[tab] ? this[tab](ym) : '');
  },
  emp() {
    const q = nS(Q.hrQ || ''), es = list('employees').filter(e => !q || nS(`${e.name} ${e.code} ${e.job} ${e.dept}`).includes(q)).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    const linked = new Set(Object.values(S.members || {}).map(m => m.emp).filter(Boolean));
    return `<div class="kpis">${kpi(L('عدد الموظفين', 'Employees'), N(es.filter(e => e.active !== false).length), '', true)}${kpi(L('إجمالي الأساسي + البدلات', 'Basic + allowances'), M(sum(es.filter(e => e.active !== false), e => (+e.basic || 0) + (+e.allow || 0))))}</div>
      <div class="bar"><input class="search" placeholder="${L('بحث بالاسم أو كود البصمة', 'Search name or fingerprint no.')}" data-inp="hrQ" value="${esc(Q.hrQ || '')}"><span class="grow"></span><button class="btn ghost" data-act="hrTpl" data-k="employees">${list('employees').length ? L('تحميل شيت الموظفين (بالبيانات الحالية للتعديل)', 'Download employees (current data)') : L('تحميل نموذج شيت الموظفين', 'Employees template')}</button><button class="btn" data-act="hrImp" data-k="employees">${L('رفع شيت الموظفين', 'Import employees sheet')}</button>${wbtn('empEdit', L('+ موظف', '+ Employee'))}</div>
      ${es.length ? table([{ h: L('كود البصمة', 'Fingerprint no.') }, { h: L('الاسم', 'Name') }, { h: L('الوظيفة', 'Job') }, { h: L('القسم', 'Dept') }, { h: L('الأساسي', 'Basic'), n: 1 }, { h: L('البدلات', 'Allowances'), n: 1 }, { h: L('بوابة الموظف', 'Portal') }, { h: '' }],
        es.map(e => `<tr class="${e.active === false ? 'muted' : ''}">${td(esc(e.code || ''))}${td(`<b>${esc(e.name)}</b>${e.phone ? `<br><span class="note">${esc(e.phone)}</span>` : ''}`)}${td(esc(e.job || ''))}${td(esc(e.dept || ''))}${td(N(e.basic || 0), 1)}${td(N(e.allow || 0), 1)}${td(linked.has(e.id) ? `<span class="pill ok">${L('مربوط بمستخدم', 'Linked')}</span>` : `<span class="note">${L('من «المستخدمين» اختار دور «موظف» واربطه', 'Link from Users')}</span>`)}${td(`<button class="btn sm ghost" data-act="empEdit" data-id="${esc(e.id)}" ${CAN.write ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button> <button class="btn sm" data-act="meView" data-id="${esc(e.id)}">${L('صفحته', 'His page')}</button>`)}</tr>`), '', 'stack')
        : empty(L('ضيف الموظفين الأول، واكتب لكل واحد «كود البصمة» زي ما هو على جهاز البصمة عشان الاستيراد يربط تلقائي.', 'Add employees with their fingerprint numbers first.'))}`;
  },
  att(ym) {
    const es = list('employees').filter(e => e.active !== false), sel = Q.hrE && get('employees', Q.hrE) ? Q.hrE : '';
    const R = es.map(e => ({ e, A: attendance(e.id, ym) }));
    const top = `<div class="bar" style="flex-wrap:wrap">${wbtn('fpImport', L('استيراد ملف جهاز البصمة كما هو', 'Import the device file as is'), `data-m="${esc(ym)}"`, '')}<button class="btn ghost" data-act="hrTpl" data-k="attendance">${L('تحميل نموذج شيت الحضور', 'Attendance template')}</button><button class="btn" data-act="hrImp" data-k="attendance">${L('رفع شيت الحضور', 'Import attendance sheet')}</button><select data-chg="hrE" style="max-width:260px">${opt([['', L('ملخص كل الموظفين', 'All employees')], ...es.map(e => [e.id, e.name])], sel)}</select>${sel ? wbtn('attEdit', L('تعديل يوم', 'Edit a day'), `data-e="${esc(sel)}" data-m="${esc(ym)}"`, '') : ''}</div>`;
    if (sel) { const A = attendance(sel, ym); return top + attSummary(A.T) + attTable(A.rows, true, sel); }
    return top + (R.length ? table([{ h: L('الموظف', 'Employee') }, { h: L('أيام حضور', 'Days'), n: 1 }, { h: L('غياب', 'Absent'), n: 1 }, { h: L('مرات تأخير', 'Late'), n: 1 }, { h: L('دقائق تأخير/انصراف مبكر', 'Late / early min'), n: 1 }, { h: L('أذونات', 'Permissions'), n: 1 }, { h: L('إجازات', 'Leave'), n: 1 }, { h: L('إضافي (ساعة)', 'Overtime h'), n: 1 }, { h: L('بصمة ناقصة', 'Missing'), n: 1 }],
      R.map(({ e, A }) => `<tr data-act="hrE1" data-id="${esc(e.id)}" style="cursor:pointer">${td(`<b>${esc(e.name)}</b>${A.has ? '' : ` <span class="pill warn">${L('مفيش بصمة', 'no data')}</span>`}`)}${td(N(A.T.days), 1)}${td(A.T.abs ? `<b class="bad">${N(A.T.abs)}</b>` : '0', 1)}${td(N(A.T.lateN), 1)}${td(N(A.T.lateM), 1)}${td(`${N(A.T.perm)} / ${N(HRS().perms)}`, 1)}${td(N(A.T.leave), 1)}${td(N(Math.round(A.T.otM / 6) / 10), 1)}${td(A.T.miss ? `<b class="warn">${N(A.T.miss)}</b>` : '0', 1)}</tr>`), '', 'stack') : empty(L('مفيش موظفين', 'No employees')))
      + `<p class="note">${L('اضغط على موظف لتفاصيل كل يوم. الحسابات بتطبّق لائحة الحضور من تبويب «لائحة الحضور والإعدادات» وبتراعي الإجازات والأذونات المعتمدة.', 'Click an employee for the daily log.')}</p>`;
  },
  lv(ym) {
    const ls = list('leaves').filter(l => !ym || ymOf(l.from) === ym || l.st === 'pending' || l.st === 'mgr').sort((a, b) => (b.from || '').localeCompare(a.from || ''));
    return `<div class="bar"><span class="grow"></span>${wbtn('lvEdit', L('+ إجازة / إذن / مأمورية', '+ Leave / permission / mission'))}</div>
      ${ls.length ? table([{ h: L('الموظف', 'Employee') }, { h: L('النوع', 'Type') }, { h: L('من', 'From') }, { h: L('إلى / ساعات', 'To / hours') }, { h: L('ملاحظات', 'Note') }, { h: L('الحالة', 'Status') }, { h: '' }],
        ls.map(l => `<tr>${td(`<b>${esc(empName(l.emp))}</b>`)}${td(L(...LV_T[l.type] || ['', '']))}${td(D(l.from))}${td(l.type === 'perm' ? `${N(l.hours)} ${L('ساعة', 'h')}` : D(l.to || l.from))}${td(esc((l.place ? '📍 ' + l.place + ' · ' : '') + (l.note || '')))}${td(lvPill(l))}
          ${td(l.st === 'pending' || l.st === 'mgr' ? `<button class="btn sm pri" data-act="lvSt" data-id="${esc(l.id)}" data-s="approved" ${CAN.write ? '' : 'disabled'}>${L('اعتماد', 'Approve')}</button> <button class="btn sm ghost" data-act="lvSt" data-id="${esc(l.id)}" data-s="rejected" ${CAN.write ? '' : 'disabled'}>${L('رفض', 'Reject')}</button>` : `<button class="btn sm ghost" data-act="del" data-c="leaves" data-id="${esc(l.id)}" ${CAN.write ? '' : 'disabled'}>${L('حذف', 'Delete')}</button>`)}</tr>`), '', 'stack') : empty(L('مفيش إجازات أو أذونات في الشهر ده', 'None this month'))}`;
  },
  adj(ym) {
    const xs = list('hrx').filter(h => h.ym === ym && h.type !== 'in'), T = { adv: L('سلفة', 'Advance'), pen: L('جزاء', 'Penalty'), bonus: L('مكافأة / حافز', 'Bonus') };
    return `<div class="bar"><span class="grow"></span>${wbtn('hrxEdit', L('+ سلفة / جزاء / مكافأة', '+ Advance / penalty / bonus'), `data-m="${esc(ym)}"`)}</div>
      ${xs.length ? `<div class="kpis">${kpi(L('سلف', 'Advances'), M(sum(xs.filter(h => h.type === 'adv'), h => +h.amount)))}${kpi(L('جزاءات', 'Penalties'), M(sum(xs.filter(h => h.type === 'pen'), h => +h.amount)))}${kpi(L('إجمالي الخصم', 'Total deducted'), M(sum(xs.filter(h => h.type !== 'bonus'), h => +h.amount)), L('سلف + جزاءات', 'advances + penalties'), 1)}${kpi(L('مكافآت (بتتضاف)', 'Bonuses (added)'), M(sum(xs.filter(h => h.type === 'bonus'), h => +h.amount)))}</div>` : ''}
      ${xs.length ? table([{ h: L('الموظف', 'Employee') }, { h: L('النوع', 'Type') }, { h: L('خصم (سلف / جزاءات)', 'Deducted'), n: 1 }, { h: L('إضافة (مكافآت)', 'Added (bonus)'), n: 1 }, { h: L('البيان', 'Note') }, { h: '' }], xs.map(h => `<tr>${td(`<b>${esc(empName(h.emp))}</b>`)}${td(`<span class="pill ${h.type === 'bonus' ? 'ok' : 'warn'}">${T[h.type]}</span>`)}${td(h.type === 'bonus' ? '' : N(h.amount), 1)}${td(h.type === 'bonus' ? N(h.amount) : '', 1)}${td(esc(h.note || ''))}${td(runOf(ym)?.st === 'paid' ? '' : `${h.type === 'adv' && CAN.write ? `<button class="btn sm ghost" data-act="advDefer" data-id="${esc(h.id)}">${L('ترحيل جزء للشهر الجاي', 'Defer part')}</button> ` : ''}<button class="btn sm ghost" data-act="del" data-c="hrx" data-id="${esc(h.id)}" ${CAN.write ? '' : 'disabled'}>${L('حذف', 'Delete')}</button>`)}</tr>`),
        `${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td('')}${td(`<b>${N(sum(xs.filter(h => h.type !== 'bonus'), h => +h.amount))}</b>`, 1)}${td(`<b>${N(sum(xs.filter(h => h.type === 'bonus'), h => +h.amount))}</b>`, 1)}${td('')}${td('')}`, 'stack') : empty(L('مفيش حاجة للشهر ده', 'Nothing this month'))}
      <p class="note">${L('السلفة والجزاء بيتخصموا من صافي شهر', 'Advances and penalties are deducted in')} ${ymLabel(ym)}، ${L('والمكافأة بتتضاف.', 'bonuses are added.')}</p>`;
  },
  run(ym) {
    const r = runOf(ym), es = payEmps(), lines = r?.lines || es.map(e => payLine(e.id, ym));
    const tx = r?.txn ? S.txns?.[r.txn] : null, st = r ? (r.st === 'paid' ? 'paid' : tx && tx.st === 'rejected' ? 'rej' : 'sent') : 'draft';
    const STL = { draft: [L('مسودة (لسه محسوبة من البصمة)', 'Draft'), 'warn'], sent: [L('في الاعتمادات — بانتظار المدير المالي', 'Waiting for the finance manager'), 'warn'], rej: [L('مرفوض من المالية — عدّل وابعت تاني', 'Rejected by finance'), 'bad'], paid: [L('اتعتمد واتصرف واتنشر للموظفين', 'Approved, paid and published'), 'ok'] };
    const noAtt = lines.filter(l => !l.hasAtt).length;
    return `<div class="kpis">${kpi(L('صافي الرواتب', 'Net payroll'), M(sum(lines, l => l.net)), `${ymLabel(ym)} · ${N(lines.length)} ${L('موظف', 'staff')}`, true)}${kpi(L('الإضافي والمكافآت', 'Overtime & bonuses'), M(sum(lines, l => l.ot + l.bonus)))}${kpi(L('خصومات البصمة والغياب', 'Fingerprint deductions'), M(sum(lines, l => l.late + l.abs)))}${kpi(L('سلف وجزاءات', 'Advances & penalties'), M(sum(lines, l => l.adv + l.pen)))}</div>
      <div class="bar" style="flex-wrap:wrap"><span class="pill ${STL[st][1]}">${STL[st][0]}</span>${noAtt && st === 'draft' ? ` <span class="pill warn">${N(noAtt)} ${L('موظف من غير بصمة الشهر ده', 'without attendance')}</span>` : ''}<span class="grow"></span>
        ${st === 'draft' || st === 'rej' ? wbtn('runSend', L('إرسال المسير للاعتماد', 'Send for approval'), `data-m="${esc(ym)}"`) : ''}
        ${st === 'sent' && typeof canFin === 'function' && canFin() ? `<button class="btn pri" data-act="runPay" data-m="${esc(ym)}">${L('اعتماد وصرف الرواتب', 'Approve & pay salaries')}</button>` : ''}
        ${st === 'paid' ? `<button class="btn" data-act="slipsWa" data-m="${esc(ym)}">${L('إرسال القسائم واتساب', 'Send payslips on WhatsApp')}</button><button class="btn" data-act="slipsMail" data-m="${esc(ym)}">${L('إرسال القسائم بالإيميل', 'Email payslips')}</button>` : ''}</div>
      ${lines.length ? table([{ h: L('الموظف', 'Employee') }, { h: L('الأساسي', 'Basic'), n: 1 }, { h: L('البدلات', 'Allow.'), n: 1 }, { h: L('إضافي', 'Overtime'), n: 1 }, { h: L('مكافأة', 'Bonus'), n: 1 }, { h: L('خصم تأخير', 'Late'), n: 1 }, { h: L('خصم غياب', 'Absence'), n: 1 }, { h: L('سلف', 'Adv.'), n: 1 }, { h: L('جزاءات', 'Pen.'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }, { h: '' }],
        lines.map(l => `<tr>${td(`<b>${esc(l.name)}</b><br><span class="note">${N(l.T.days)} ${L('يوم', 'days')} · ${N(l.T.abs)} ${L('غياب', 'abs')} · ${N(l.T.lateM)} ${L('د تأخير', 'min late')}</span>`)}${td(N(l.basic), 1)}${td(N(l.allow), 1)}${td(N(l.ot), 1)}${td(N(l.bonus), 1)}${td(l.late ? `<span class="bad">${N(l.late)}</span>` : '0', 1)}${td(l.abs ? `<span class="bad">${N(l.abs)}</span>` : '0', 1)}${td(N(l.adv), 1)}${td(N(l.pen), 1)}${td(`<b>${N(l.net)}</b>`, 1)}
          ${td(`<button class="btn sm" data-act="slipPdf" data-e="${esc(l.emp)}" data-m="${esc(ym)}">PDF</button>${st === 'paid' ? ` <button class="btn sm ghost" data-act="slipWa" data-e="${esc(l.emp)}" data-m="${esc(ym)}">${L('واتساب', 'WhatsApp')}</button> <button class="btn sm ghost" data-act="slipMail" data-e="${esc(l.emp)}" data-m="${esc(ym)}">${L('إيميل', 'Email')}</button>` : ''}`)}</tr>`), `<tr><td><b>${L('الإجمالي', 'Total')}</b></td>${['basic', 'allow', 'ot', 'bonus', 'late', 'abs', 'adv', 'pen', 'net'].map(k => `<td class="num"><b>${N(sum(lines, l => l[k]))}</b></td>`).join('')}<td></td></tr>`, 'stack') : empty(L('مفيش موظفين', 'No employees'))}
      <p class="note">${L('الصافي = الأساسي + البدلات + الإضافي + المكافآت − خصم التأخير − خصم الغياب − السلف − الجزاءات. «إرسال للاعتماد» بيعمل سند صرف رواتب بيظهر في شاشة الاعتمادات، وأول ما المدير المالي يعتمده القسايم بتتنشر في صفحة كل موظف.', 'Net = basic + allowances + overtime + bonuses − deductions. Sending creates a salary payment voucher in Approvals; once approved the payslips are published.')}</p>`;
  },
  set() {
    const P = HRS();
    return `<div class="card"><h2>${L('لائحة الحضور والانصراف', 'Attendance policy')}</h2><form id="hrSet"><div class="fg">
      ${fld('cut', L('يوم بداية شهر المرتبات (مثلاً 26 = من 26 لـ 25 الشهر اللي بعده · فاضي = من أول الشهر لآخره)', 'Payroll month starts on day (26 = 26th → 25th)'), P.cut || '', 'number')}${fld('start', L('بداية الدوام', 'Start'), P.start, 'time')}${fld('end', L('نهاية الدوام', 'End'), P.end, 'time')}${fld('grace', L('فترة سماح التأخير (دقيقة)', 'Grace (min)'), P.grace, 'number')}
      <div class="f wide"><span>${L('أيام الراحة الأسبوعية', 'Weekly days off')}</span><div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px">${DOW.map((n, i) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="off" value="${i}" ${(P.off || []).map(Number).includes(i) ? 'checked' : ''}> ${n}</label>`).join('')}</div></div>
      ${fld('perms', L('عدد الأذونات المسموحة في الشهر', 'Permissions per month'), P.perms, 'number')}${fld('permH', L('أقصى مدة للإذن (ساعات)', 'Max hours per permission'), P.permH, 'number')}
      ${fld('autoPerm', L('التأخير اللي في حدود الإذن يتحسب إذن تلقائي', 'Count lateness as a permission automatically'), opt([['1', L('أيوه (لحد ما الرصيد يخلص)', 'Yes, until the quota runs out')], ['', L('لا — الإذن لازم يتسجل', 'No, must be recorded')]], P.autoPerm ? '1' : ''), 'select')}
      ${fld('forgive', L('عدد التأخيرات المسموح بيها من غير خصم (لو الأذونات مخلصتش)', 'Lateness forgiven per month if permissions are unused'), P.forgive, 'number')}
      ${fld('earlyAsLate', L('الانصراف المبكر يتحسب زي التأخير', 'Early leave counts as lateness'), opt([['1', L('أيوه', 'Yes')], ['', L('لا', 'No')]], P.earlyAsLate ? '1' : ''), 'select')}
      ${fld('lateMode', L('طريقة خصم التأخير', 'Lateness deduction'), opt([['min', L('بالدقيقة', 'By the minute')], ['step', L('بالمرات (ربع يوم / نص يوم …)', 'Per late day (¼ day, ½ day …)')]], P.lateMode || 'min'), 'select')}${fld('lateSteps', L('خصم كل مرة تأخير بالأيام — بالترتيب (آخر رقم بيتكرر)', 'Deduction per late day, in order (last repeats)'), P.lateSteps || '0.25, 0.5', 'text')}${fld('lateX', L('معامل خصم دقيقة التأخير (1 = بقيمتها)', 'Lateness factor'), P.lateX, 'number')}${fld('absX', L('خصم يوم الغياب (بالأيام)', 'Absence factor (days)'), P.absX, 'number')}
      ${fld('otMin', L('أقل مدة تتحسب إضافي (دقيقة)', 'Minimum overtime (min)'), P.otMin, 'number')}${fld('otX', L('معامل الساعة الإضافية', 'Overtime factor'), P.otX, 'number')}
      ${fld('monthDays', L('أيام الشهر في حساب اليومية', 'Days per month for the day rate'), P.monthDays, 'number')}${fld('leaveDays', L('رصيد الإجازة السنوي (يوم)', 'Annual leave days'), P.leaveDays, 'number')}
      </div><div class="bar"><span class="grow"></span><button class="btn pri" type="button" data-act="hrSave" ${isHR() && CAN.write ? '' : 'disabled'}>${L('حفظ اللائحة', 'Save policy')}</button></div></form>
      <p class="note">${L('مثال: إذنين في الشهر كل إذن ساعتين، والتأخير اللي أقل من ساعتين بيتحسب إذن لحد ما الرصيد يخلص، وبعدها أي تأخير بيتخصم بالدقيقة. لو حطيت «التأخيرات المسموح بيها» = 2، أول تأخيرين بعد ما الأذونات تخلص مش هيتخصموا طالما الموظف ما استخدمش كل أذوناته.', 'Example: 2 permissions of 2 hours each per month.')}</p></div>`;
  }
};
// payroll runs are per company: the company shown now (or the HR default company when «all» is shown)
const payCo = () => { const k = typeof curCo === 'function' ? curCo() : 'all'; return k !== 'all' ? k : (typeof hrCoDef === 'function' ? hrCoDef() : 'c'); };
const payEmps = () => list('employees').filter(e => e.active !== false && (typeof empCo !== 'function' || empCo(e) === payCo()));
const runOf = (ym, co) => { const k = co || payCo(); return Object.values(S.payruns || {}).find(r => r.ym === ym && r.st !== 'void' && (r.co && COMPANIES[r.co] ? r.co : (typeof hrCoDef === 'function' ? hrCoDef() : 'c')) === k); };
ACT.hrT = el => { Q.hrT = el.dataset.k; render(); };
ACT.hrM = el => { Q.hrM = el.value; render(); };
ACT.hrE = el => { Q.hrE = el.value; render(); };
ACT.hrE1 = el => { Q.hrE = el.dataset.id; render(); };
function attSummary(T) { return `<div class="kpis">${kpi(L('أيام حضور', 'Days present'), N(T.days), '', true)}${kpi(L('غياب', 'Absent'), N(T.abs))}${kpi(L('تأخير', 'Late'), `${N(T.lateN)} ${L('مرة', 'times')}`, `${N(T.lateM)} ${L('دقيقة', 'min')}`)}${kpi(L('أذونات مستخدمة', 'Permissions used'), `${N(T.perm)} / ${N(HRS().perms)}`)}${kpi(L('إضافي', 'Overtime'), `${N(Math.round(T.otM / 6) / 10)} ${L('ساعة', 'h')}`)}</div>`; }
function attTable(rows, edit, eid) {
  return table([{ h: L('التاريخ', 'Date') }, { h: L('اليوم', 'Day') }, { h: L('حضور', 'In') }, { h: L('انصراف', 'Out') }, { h: L('دقائق تأخير', 'Late min'), n: 1 }, { h: L('انصراف مبكر', 'Early'), n: 1 }, { h: L('إضافي', 'OT'), n: 1 }, { h: L('الحالة', 'Status') }],
    rows.filter(r => r.st !== 'fut').map(r => `<tr ${edit ? `data-act="attEdit" data-e="${esc(eid)}" data-d="${r.d}" style="cursor:pointer"` : ''}>${td(D(r.d))}${td(DOW[r.dow])}${td(mhm(r.in))}${td(mhm(r.out))}${td(r.late || '', 1)}${td(r.early || '', 1)}${td(r.ot || '', 1)}${td(`<span class="pill ${AST[r.st][2]}">${L(AST[r.st][0], AST[r.st][1])}</span>${r.note ? ` <span class="note">${esc(r.note)}</span>` : ''}${r.g && typeof geoBadge === 'function' ? geoBadge(r.g, eid, r.d) : ''}`)}</tr>`), '', 'stack');
}
ACT.hrSave = async () => {
  const f = document.getElementById('hrSet'), o = readForm(f), P = { ...HRS() };
  ['start', 'end'].forEach(k => P[k] = o[k] || P[k]); ['grace', 'perms', 'permH', 'forgive', 'lateX', 'absX', 'otMin', 'otX', 'monthDays', 'leaveDays'].forEach(k => P[k] = +o[k] || 0); P.cut = Math.min(28, Math.max(0, Math.round(+o.cut || 0))); if (P.cut === 1) P.cut = 0;
  P.lateMode = o.lateMode === 'step' ? 'step' : 'min'; P.lateSteps = String(o.lateSteps || '').replace(/[،;]/g, ',').split(',').map(x => +String(x).trim()).filter(x => x >= 0 && isFinite(x)).join(', ') || '0.25, 0.5'; P.autoPerm = !!o.autoPerm; P.earlyAsLate = !!o.earlyAsLate; P.off = [...f.querySelectorAll('[name=off]:checked')].map(x => +x.value);
  const cur = S.settings?.hr; const { id: _i, by: _b, at: _a, ...keep } = cur || {};
  if (await save('settings', 'hr', { ...keep, ...P }, 'hr-policy')) toast(L('اتحفظت اللائحة ✓', 'Policy saved ✓'));
};
ACT.empEdit = el => {
  const e0 = el.dataset.id ? get('employees', el.dataset.id) : null, e = e0 || { active: true, hireD: TODAY };
  modal(e0 ? L('تعديل موظف', 'Edit employee') : L('موظف جديد', 'New employee'), `<div class="fg">
    ${fld('name', L('الاسم', 'Name'), e.name || '', 'text', 'req')}${fld('code', L('كود البصمة (رقم الموظف على الجهاز)', 'Fingerprint no.'), e.code || '')}
    ${Object.keys(COMPANIES).length > 1 ? fld('co', L('الشركة اللي الموظف تبعها', 'Company'), opt(Object.keys(COMPANIES).map(k => [k, L(...COMPANIES[k])]), e.co || (typeof curCo === 'function' && curCo() !== 'all' ? curCo() : hrCoDef())), 'select') : ''}
    ${fld('job', L('الوظيفة', 'Job'), e.job || '')}${fld('dept', L('القسم / المشروع', 'Department'), e.dept || '')}${fld('phone', L('موبايل (للواتساب)', 'Mobile'), e.phone || '')}${fld('email', L('الإيميل', 'Email'), e.email || '', 'email')}
    ${fld('basic', L('الراتب الأساسي', 'Basic salary'), e.basic || '', 'number')}${fld('allow', L('البدلات الثابتة', 'Fixed allowances'), e.allow || '', 'number')}${fld('hireD', L('تاريخ التعيين', 'Hire date'), e.hireD || '', 'date')}
    ${fld('start', L('بداية دوام خاصة (اختياري)', 'Own start time'), e.start || '', 'time')}${fld('end', L('نهاية دوام خاصة (اختياري)', 'Own end time'), e.end || '', 'time')}${fld('leaveDays', L('رصيد إجازة خاص (اختياري)', 'Own leave days'), e.leaveDays || '', 'number')}
    ${fld('mgr', L('المدير المباشر (بيوافق على الإجازات والمأموريات)', 'Direct manager (approves leave & missions)'), opt([['', L('— مفيش (الطلبات تروح لشؤون العاملين على طول) —', '— none (requests go straight to HR) —')], ...list('employees').filter(x => x.id !== e0?.id && x.active !== false).map(x => [x.id, x.name + (x.job ? ' · ' + x.job : '')])], e.mgr || ''), 'select')}
    ${fld('field', L('طريقة تسجيل الحضور', 'How attendance is recorded'), opt([['', L('جهاز البصمة في المكتب', 'Fingerprint device')], ['x', L('معفي من البصمة (مدير — بياخد مرتبه كامل من غير خصم غياب أو تأخير)', 'Exempt from attendance (manager)')], ['1', L('من الموبايل في الموقع (الموقع الجغرافي + صورة)', 'Phone on site (location + photo)')]], e.field === 'x' ? 'x' : e.field ? '1' : ''), 'select')}
    <div class="f wide"><span>${L('مواقع البصمة المسموحة (سيبها فاضية = أي موقع مسجّل)', 'Allowed check-in sites (none = any site)')}</span><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px">${(S.settings?.hr?.sites || []).map(st => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" name="site_${esc(st.id)}" ${(e.sites || []).includes(st.id) ? 'checked' : ''}> ${esc(st.n)}</label>`).join('') || `<span class="note">${L('سجّل المواقع الأول من «لائحة الحضور والإعدادات ← مواقع الحضور»', 'Add sites first in the attendance settings')}</span>`}</div></div>
    ${fld('active', L('الحالة', 'Status'), opt([['1', L('على رأس العمل', 'Active')], ['', L('انتهت خدمته', 'Left')]], e.active === false ? '' : '1'), 'select')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!String(o.name || '').trim()) return toast(L('اكتب الاسم', 'Enter the name'));
      if (o.code && list('employees').some(x => x.id !== e0?.id && String(x.code) === String(o.code))) return toast(L('كود البصمة ده متسجل لموظف تاني', 'Fingerprint no. already used'));
      const { id: _i, by: _b, at: _a, ...keep } = e0 || {};
      if (await save('employees', e0?.id || uid('em'), { ...keep, ...Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('site_'))), sites: Object.keys(o).filter(k => k.startsWith('site_') && o[k]).map(k => k.slice(5)), name: o.name.trim(), active: !!o.active, field: o.field === 'x' ? 'x' : !!o.field }, e0 ? 'emp-edit' : 'emp-new')) { dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓')); }
    });
};
ACT.lvEdit = el => {
  const eid = el.dataset.e || '', self = !!el.dataset.self;
  modal(self ? L('طلب إجازة / إذن', 'Request leave / permission') : L('إجازة / إذن', 'Leave / permission'), `<div class="fg">
    ${self ? `<input type="hidden" name="emp" value="${esc(eid)}">` : fld('emp', L('الموظف', 'Employee'), opt([['', '—'], ...list('employees').filter(e => e.active !== false).map(e => [e.id, e.name])], eid), 'select')}
    ${fld('type', L('النوع', 'Type'), optMap(LV_T, 'leave'), 'select')}${fld('from', L('التاريخ (من)', 'Date (from)'), TODAY, 'date')}${fld('to', L('إلى (للإجازة)', 'To (leave)'), TODAY, 'date')}${fld('hours', L('عدد الساعات (للإذن)', 'Hours (permission)'), HRS().permH, 'number')}${fld('place', L('مكان المأمورية / المشروع (للمأمورية)', 'Mission place / project'), '')}${fld('note', L('السبب', 'Reason'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${self ? L('إرسال الطلب', 'Send request') : L('حفظ معتمد', 'Save approved')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.emp || !o.from) return toast(L('اختار الموظف والتاريخ', 'Choose employee and date'));
      if (o.type !== 'perm' && o.to < o.from) return toast(L('تاريخ النهاية قبل البداية', 'End before start'));
      if (o.type === 'perm') { const P = HRS(), used = list('leaves').filter(l => l.emp === o.emp && l.type === 'perm' && l.st !== 'rejected' && ymOf(l.from) === ymOf(o.from)).length; if (+o.hours > +P.permH) return toast(L(`أقصى مدة للإذن ${P.permH} ساعة`, 'Too many hours')); if (used >= +P.perms && !(await askYesNo(L(`الموظف استخدم ${used} أذونات من ${P.perms} الشهر ده. تسجّل إذن زيادة؟`, 'Permission quota used. Add anyway?')))) return; }
      const d = { emp: o.emp, type: o.type, from: o.from, to: o.type === 'perm' ? o.from : o.to, hours: o.type === 'perm' ? +o.hours : 0, note: o.note || '', ...(o.type === 'mission' && o.place ? { place: o.place } : {}), st: self ? (get('employees', o.emp)?.mgr ? 'mgr' : 'pending') : 'approved', req: ME.id || '' };
      if (await save('leaves', uid('lv'), d, self ? 'leave-request' : 'leave-new')) { dlg().close(); toast(self ? (d.st === 'mgr' ? L(`الطلب اتبعت لمديرك المباشر (${empName(get('employees', o.emp).mgr)}) ✓`, 'Sent to your manager ✓') : L('الطلب اتبعت لشؤون العاملين ✓', 'Request sent ✓')) : L('اتسجل ✓', 'Saved ✓')); }
    });
};
ACT.lvSt = async el => { const l = get('leaves', el.dataset.id); if (!l) return; const { id, by: _b, at: _a, ...d } = l; if (await save('leaves', id, { ...d, st: el.dataset.s, dec: { by: ME.id || '', at: new Date().toISOString() } }, 'leave-' + el.dataset.s)) toast(el.dataset.s === 'approved' ? L('اتعتمد ✓', 'Approved ✓') : L('اترفض', 'Rejected')); };
ACT.hrxEdit = el => {
  const ym = el.dataset.m || ymNow();
  modal(L('سلفة / جزاء / مكافأة', 'Advance / penalty / bonus'), `<div class="fg">${fld('emp', L('الموظف', 'Employee'), opt([['', '—'], ...list('employees').filter(e => e.active !== false).map(e => [e.id, e.name])]), 'select')}${fld('type', L('النوع', 'Type'), opt([['adv', L('سلفة (تتخصم)', 'Advance (deducted)')], ['pen', L('جزاء (يتخصم)', 'Penalty (deducted)')], ['bonus', L('مكافأة / حافز (تتضاف)', 'Bonus (added)')]]), 'select')}${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('nm', L('تتخصم على كام شهر؟ (للسلفة)', 'Repay over how many months (advance)'), 1, 'number')}${fld('ym', L('على مسير شهر', 'Payroll month'), ym, 'month')}${fld('note', L('البيان', 'Note'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.emp || !(o.amount > 0)) return toast(L('اختار الموظف واكتب المبلغ', 'Choose employee and amount'));
      if (runOf(o.ym)?.st === 'paid') return toast(L('مسير الشهر ده اتصرف خلاص — اختار الشهر الجاي', 'That month is already paid'));
      const n = o.type === 'adv' ? Math.max(1, Math.min(36, Math.round(+o.nm || 1))) : 1;
      if (n === 1) { if (await save('hrx', uid('hx'), { emp: o.emp, type: o.type, amount: +o.amount, ym: o.ym, note: o.note || '' }, 'hr-adj')) { dlg().close(); toast(L('اتسجل ✓', 'Saved ✓')); } return; }
      // advance repaid over n payroll months: one deduction per month, the last one takes the rounding
      const per = Math.floor(+o.amount / n), grp = uid('adv'); let ok = 0; const [y0, m0] = o.ym.split('-').map(Number);
      for (let i = 0; i < n; i++) { const d = new Date(Date.UTC(y0, m0 - 1 + i, 1)), ym = d.toISOString().slice(0, 7), amt = i < n - 1 ? per : +o.amount - per * (n - 1);
        if (await save('hrx', uid('hx'), { emp: o.emp, type: 'adv', amount: amt, ym, grp, total: +o.amount, part: `${i + 1}/${n}`, note: `${o.note ? o.note + ' — ' : ''}${L(`قسط ${i + 1} من ${n} (سلفة ${N(+o.amount)})`, `Instalment ${i + 1}/${n}`)}` }, 'hr-adj')) ok++; }
      dlg().close(); toast(L(`اتسجلت السلفة على ${ok} شهر — ${N(per)} في الشهر ✓`, `Advance over ${ok} months ✓`));
    });
};
// part of this month's advance moves to the next payroll month (the employee asked to pay less this month)
ACT.advDefer = el => { const h = get('hrx', el.dataset.id); if (!h || h.type !== 'adv') return; if (runOf(h.ym)?.st === 'paid') return toast(L('مسير الشهر ده اتصرف خلاص', 'Month already paid'));
  const [y, m] = h.ym.split('-').map(Number), nx = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  modal(L(`ترحيل جزء من سلفة ${empName(h.emp)}`, 'Defer part of the advance'), `<p class="sub">${L(`السلفة في ${ymLabel(h.ym)}: <b>${N(h.amount)}</b>. اكتب الجزء اللي يتأجل — بيتخصم في ${ymLabel(nx)} بدل الشهر ده.`, 'Amount to move to next month.')}</p><div class="fg">${fld('amt', L('المبلغ اللي يترحّل', 'Amount to defer'), Math.round(+h.amount / 2), 'number')}${fld('to', L('يتخصم في شهر', 'Deduct in'), nx, 'month')}</div>`,
    `<button class="btn pri" data-ok>${L('ترحيل', 'Defer')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), a = Math.round((+o.amt || 0) * 100) / 100; if (!(a > 0) || a > +h.amount) return toast(L('المبلغ لازم يكون أكبر من صفر ومش أكبر من السلفة', 'Invalid amount'));
      if (!o.to || o.to <= h.ym) return toast(L('اختار شهر بعد الشهر ده', 'Choose a later month')); if (runOf(o.to)?.st === 'paid') return toast(L('الشهر ده اتصرف', 'That month is paid'));
      const { id, by: _b, at: _a, ...d } = h, note = L(`مرحّل من ${ymLabel(h.ym)}`, `deferred from ${h.ym}`);
      if (!(await save('hrx', uid('hx'), { emp: h.emp, type: 'adv', amount: a, ym: o.to, grp: h.grp || h.id, note: `${h.note ? h.note + ' — ' : ''}${note}` }, 'hr-adj'))) return;
      if (a === +h.amount) await remove('hrx', id); else await save('hrx', id, { ...d, amount: Math.round((+h.amount - a) * 100) / 100, note: `${h.note || ''}${h.note ? ' — ' : ''}${L(`اترحّل منها ${N(a)}`, `${a} deferred`)}` }, 'hr-adj');
      dlg().close(); toast(L(`اترحّل ${N(a)} لـ ${ymLabel(o.to)} ✓`, 'Deferred ✓')); render(); }); };
ACT.attEdit = el => {
  const eid = el.dataset.e, d0 = el.dataset.d || TODAY, ym = el.dataset.m || ymOf(d0), r = S.attm?.[`${eid}|${ymOf(d0)}`]?.days?.[d0] || {};
  modal(`${L('تعديل حضور', 'Edit attendance')} — ${esc(empName(eid))}`, `<div class="fg">${fld('d', L('اليوم', 'Day'), d0, 'date')}${fld('in', L('حضور', 'In'), r.in || '', 'time')}${fld('out', L('انصراف', 'Out'), r.out || '', 'time')}${fld('why', L('سبب التعديل', 'Reason'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), k = `${eid}|${ymOf(o.d)}`; if (!String(o.why || '').trim()) return toast(L('اكتب سبب التعديل', 'Enter the reason'));
      if (runOf(ymOf(o.d))?.st === 'paid') return toast(L('مسير الشهر ده اتصرف — مينفعش تعديل البصمة', 'Payroll already paid'));
      const cur = S.attm?.[k] || { emp: eid, ym: ymOf(o.d), days: {} }, { id: _i, by: _b, at: _a, ...keep } = cur, days = { ...(keep.days || {}) };
      if (!o.in && !o.out) delete days[o.d]; else days[o.d] = { in: o.in || '', out: o.out || '', ed: o.why };
      if (await save('attm', k, { ...keep, emp: eid, ym: ymOf(o.d), days }, 'att-edit')) { dlg().close(); toast(L('اتعدل ✓', 'Updated ✓')); }
    });
};
/* ---------- fingerprint file import: one row per punch, or one row per day with in / out columns ---------- */
const FP_COL = { code: /^(ac[-\s.]*no|no\.?|emp(loyee)?\s*(id|no|code)?|user\s*id|id|badge|enroll|person\s*id|كود|الكود|رقم|رقم الموظف|رقم البصمه|كود البصمه)$/i, name: /^(name|الاسم|اسم|اسم الموظف|employee\s*name)$/i, date: /^(date|التاريخ|اليوم|تاريخ)$/i, time: /^(time|الوقت|ساعه|الساعه|punch)$/i, dt: /(date\s*\/?\s*time|datetime|check\s*time|التاريخ والوقت|وقت البصمه|time\s*stamp|timestamp|clock)/i, in: /^(clock\s*in|in|check\s*in|time\s*in|حضور|الحضور|دخول)$/i, out: /^(clock\s*out|out|check\s*out|time\s*out|انصراف|الانصراف|خروج)$/i };
const fpDate = v => {
  if (v == null || v === '') return ''; if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  if (v instanceof Date) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  const s = String(v).trim(); let m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; } return '';
};
async function fpParse(file) {
  await loadXLSX(); const txt = /\.(csv|txt)$/i.test(file.name);
  // text exports are read as UTF-8 and kept as text, so Arabic names stay readable and 05/11 stays day/month
  const wb = txt ? XLSX.read(new TextDecoder('utf-8').decode(await file.arrayBuffer()).replace(/^\uFEFF/, ''), { type: 'string', raw: true }) : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]], A = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  const hi = A.findIndex(r => r.some(c => FP_COL.code.test(nS(String(c)).trim()) || FP_COL.name.test(nS(String(c)).trim())) && r.some(c => FP_COL.date.test(nS(String(c)).trim()) || FP_COL.dt.test(String(c)) || FP_COL.time.test(nS(String(c)).trim())));
  if (hi < 0) throw new Error(L('مش لاقي صف العناوين (كود/اسم + تاريخ/وقت)', 'Header row not found'));
  const H = A[hi].map(c => nS(String(c)).trim()), col = k => H.findIndex(h => FP_COL[k].test(h)), C = { code: col('code'), name: col('name'), date: col('date'), time: col('time'), dt: H.findIndex(h => FP_COL.dt.test(h)), in: col('in'), out: col('out') };
  const per = {};
  A.slice(hi + 1).forEach(r => {
    const code = C.code >= 0 ? String(r[C.code]).trim() : '', name = C.name >= 0 ? String(r[C.name]).trim() : ''; if (!code && !name) return;
    let d = C.date >= 0 ? fpDate(r[C.date]) : '', t = C.time >= 0 ? r[C.time] : '';
    if (C.dt >= 0 && r[C.dt] !== '') { const v = r[C.dt]; if (v instanceof Date) { d = d || fpDate(v); t = t || `${v.getHours()}:${String(v.getMinutes()).padStart(2, '0')}`; } else if (typeof v === 'number') { d = d || fpDate(Math.floor(v)); t = t || v; } else { d = d || fpDate(v); t = t || (String(v).match(/\d{1,2}:\d{2}(?::\d{2})?\s*(am|pm|ص|م)?/i) || [''])[0]; } }
    if (!d) return; if (t instanceof Date) t = `${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')}`;
    const k = `${code}|${name}`, p = (per[k] = per[k] || { code, name, days: {} }), day = (p.days[d] = p.days[d] || []);
    if (C.in >= 0 || C.out >= 0) { const i = C.in >= 0 ? toMin(r[C.in] instanceof Date ? `${r[C.in].getHours()}:${r[C.in].getMinutes()}` : r[C.in]) : null, o = C.out >= 0 ? toMin(r[C.out] instanceof Date ? `${r[C.out].getHours()}:${r[C.out].getMinutes()}` : r[C.out]) : null; if (i != null) day.push(i); if (o != null) day.push(o); }
    else { const m = toMin(t); if (m != null) day.push(m); }
  });
  return Object.values(per);
}
ACT.fpImport = el => {
  const ym0 = el.dataset.m || ymNow();
  modal(L('استيراد ملف البصمة', 'Import fingerprint file'), `<p class="sub">${L('صدّر من برنامج جهاز البصمة ملف Excel أو CSV للشهر. النظام بيتعرف لوحده على أعمدة: رقم الموظف / الاسم / التاريخ / الوقت (أو حضور وانصراف). أول بصمة في اليوم = حضور وآخر بصمة = انصراف.', 'Export the month from the device as Excel or CSV.')}</p>
    <div class="fg"><label class="f wide">${L('الملف', 'File')}<input type="file" name="file" accept=".xlsx,.xls,.csv,.txt"></label></div><div id="fpPrev"></div>`,
    `<button class="btn pri" data-ok disabled>${L('حفظ الحضور', 'Save attendance')}</button>`, f => {
      let P = null; const ok = f.querySelector('[data-ok]'), es = list('employees');
      const match = p => es.find(e => p.code && String(e.code || '').trim() === p.code) || es.find(e => p.name && nS(e.name) === nS(p.name));
      f.querySelector('[name=file]').onchange = async ev => {
        const file = ev.target.files[0]; if (!file) return;
        try { P = await fpParse(file); } catch (e) { f.querySelector('#fpPrev').innerHTML = `<div class="alert">${esc(e.message || e)}</div>`; return; }
        const yms = {}; P.forEach(p => Object.keys(p.days).forEach(d => yms[ymOf(d)] = 1));
        const un = P.filter(p => !match(p));
        f.querySelector('#fpPrev').innerHTML = `<div class="kpis">${kpi(L('موظفين في الملف', 'People in file'), N(P.length), '', true)}${kpi(L('اتربطوا', 'Matched'), N(P.length - un.length))}${kpi(L('الشهور', 'Months'), Object.keys(yms).sort().map(ymLabel).join(' · ') || '—')}</div>
          ${un.length ? `<div class="alert">${L('دول مش لاقي لهم موظف بنفس كود البصمة أو الاسم — مش هيتسجلوا:', 'Not matched — skipped:')} ${un.map(p => esc(p.code + ' ' + p.name)).join('، ')}</div>` : ''}
          ${table([{ h: L('من الملف', 'From file') }, { h: L('الموظف', 'Employee') }, { h: L('أيام', 'Days'), n: 1 }], P.slice(0, 60).map(p => `<tr>${td(esc(`${p.code} ${p.name}`))}${td(match(p) ? esc(match(p).name) : `<span class="bad">${L('مش متربط', 'no match')}</span>`)}${td(N(Object.keys(p.days).length), 1)}</tr>`), '', 'stack')}`;
        ok.disabled = !(P.length - un.length);
      };
      ok.onclick = async () => {
        if (!P) return; let n = 0, locked = 0; S.__bulk = 1;
        try {
          for (const p of P) {
            const e = match(p); if (!e) continue; const by = {};
            Object.entries(p.days).forEach(([d, ms]) => { const s = [...new Set(ms)].sort((a, b) => a - b); (by[ymOf(d)] = by[ymOf(d)] || {})[d] = { in: mhm(s[0]), out: s.length > 1 ? mhm(s[s.length - 1]) : '' }; });
            for (const [ym, days] of Object.entries(by)) {
              if (runOf(ym)?.st === 'paid') { locked++; continue; }
              const k = `${e.id}|${ym}`, cur = S.attm?.[k], { id: _i, by: _b, at: _a, ...keep } = cur || {};
              const kept = Object.fromEntries(Object.entries(keep.days || {}).filter(([, v]) => v.ed || v.inG || v.outG)); // manual edits win over the file
              if (await save('attm', k, { ...keep, emp: e.id, ym, days: { ...days, ...kept }, src: 'fp', imp: new Date().toISOString() }, 'att-import')) n++;
            }
          }
        } finally { delete S.__bulk; }
        dlg().close(); toast(L(`اتسجل حضور ${n} موظف/شهر ✓`, `${n} saved ✓`) + (locked ? ' · ' + L(`${locked} اتجاهلوا لأن المسير اتصرف`, `${locked} skipped (paid)`) : ''));
        Q.hrT = 'att'; Q.hrM = Q.hrM || ym0; render();
      };
    });
};
/* ---------- payroll run: send to approvals, approve & pay, publish payslips ---------- */
async function hrPublish(rid) {
  const r = get('payruns', rid); if (!r || r.st === 'paid') return;
  const at = new Date().toISOString(); S.__bulk = 1;
  try {
    for (const l of r.lines || []) { const A = attendance(l.emp, r.ym); await save0('slips', `${l.emp}|${r.ym}`, { emp: l.emp, ym: r.ym, run: rid, line: l, att: A.rows.filter(x => x.st !== 'fut').map(x => ({ d: x.d, in: mhm(x.in), out: mhm(x.out), late: x.late + x.early, st: x.st })), pub: true, at, seen: false }, 'slip-publish'); }
    const { id: _i, by: _b, at: _a, ...keep } = r; await save0('payruns', rid, { ...keep, st: 'paid', pub: at }, 'payroll-paid');
  } finally { delete S.__bulk; }
}
// when the salary voucher is approved (from Approvals or the HR screen) the payslips are published
{ const _save = save; save = async function (c, id, data, action) { const ok = await _save(c, id, data, action); if (ok && c === 'txns' && data?.run && data.st === 'approved') await hrPublish(data.run); if (ok && c === 'txns' && data?.run && action === 'unapprove') { const r = get('payruns', data.run); if (r) { const { id: _i, by: _b, at: _a, ...keep } = r; await save0('payruns', r.id, { ...keep, st: 'sent' }, 'payroll-unapprove'); for (const l of r.lines || []) { const s = S.slips?.[`${l.emp}|${r.ym}`]; if (s) { const { id: _j, by: _c, at: _d, ...sk } = s; await save0('slips', `${l.emp}|${r.ym}`, { ...sk, pub: false }, 'slip-withdraw'); } } } } return ok; }; }
/* ---------- payslip: salary statement + daily attendance on one A4 page ---------- */
function slipData(eid, ym) { const s = S.slips?.[`${eid}|${ym}`]; if (s?.pub) return { l: s.line, att: s.att, pub: true }; const l = payLine(eid, ym); return { l, att: attendance(eid, ym).rows.filter(x => x.st !== 'fut').map(x => ({ d: x.d, in: mhm(x.in), out: mhm(x.out), late: x.late + x.early, st: x.st })), pub: false }; }
function slipHtml(eid, ym) {
  const e = get('employees', eid) || {}, { l, att, pub } = slipData(eid, ym), co = L('كراون للتطوير العقاري — Crown Developments', 'Crown Developments');
  const row = (a, b, cls) => `<tr><td style="padding:4px 8px;border-bottom:1px solid #eee">${a}</td><td style="padding:4px 8px;border-bottom:1px solid #eee;text-align:left;font-variant-numeric:tabular-nums" class="${cls || ''}">${b}</td></tr>`;
  const SC = { ok: '#1d7a3e', late: '#b26a00', perm: '#2457a6', forg: '#6b5a60', abs: '#b00020', leave: '#2457a6', off: '#999', miss: '#b26a00' };
  return `<div style="padding:26px 34px;font-size:11px;line-height:1.35;color:#2A1A20">
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #720F39;padding-bottom:10px">${logoImg(190)}<div style="text-align:left"><div style="font-size:17px;font-weight:700;color:#720F39">${L('قسيمة راتب', 'Payslip')}</div><div>${ymLabel(ym)}</div>${pub ? '' : `<div style="color:#b26a00">${L('مسودة — لم تُعتمد بعد', 'Draft')}</div>`}</div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:6px;margin:10px 0;background:#F8F1F3;padding:8px 10px;border-radius:6px"><div><b>${L('الاسم', 'Name')}:</b> ${esc(e.name || l.name)}</div><div><b>${L('كود', 'Code')}:</b> ${esc(e.code || '')}</div><div><b>${L('الوظيفة', 'Job')}:</b> ${esc(e.job || '')}</div><div><b>${L('القسم', 'Dept')}:</b> ${esc(e.dept || '')}</div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <table style="width:100%;border-collapse:collapse"><tr><th colspan="2" style="background:#720F39;color:#fff;padding:5px 8px;text-align:right">${L('المستحقات', 'Earnings')}</th></tr>${row(L('الراتب الأساسي', 'Basic'), N(l.basic))}${l.vr ? row(L('الراتب المتغير', 'Variable pay'), N(l.vr)) : ''}${row(L('البدلات', 'Allowances'), N(l.allow))}${row(`${L('إضافي', 'Overtime')} (${N(Math.round(l.T.otM / 6) / 10)} ${L('ساعة', 'h')})`, N(l.ot))}${row(L('مكافآت / حوافز', 'Bonuses'), N(l.bonus))}${row(`<b>${L('إجمالي المستحق', 'Gross')}</b>`, `<b>${N(l.gross)}</b>`)}</table>
      <table style="width:100%;border-collapse:collapse"><tr><th colspan="2" style="background:#720F39;color:#fff;padding:5px 8px;text-align:right">${L('الاستقطاعات', 'Deductions')}</th></tr>${row(`${L('تأخير / انصراف مبكر', 'Lateness')} (${l.lateN != null && HRS().lateMode === 'step' ? `${N(l.lateN)} ${L('مرة', 'times')} = ${N(l.lateDays)} ${L('يوم', 'day')}` : `${N(l.T.lateM)} ${L('د', 'min')}`}${''})`, N(l.late))}${row(`${L('غياب', 'Absence')} (${N(l.T.abs)} ${L('يوم', 'd')})`, N(l.abs))}${row(L('سلف', 'Advances'), N(l.adv))}${row(L('جزاءات', 'Penalties'), N(l.pen))}${l.empIns ? row(L('حصة الموظف في التأمينات', 'Social insurance'), N(l.empIns)) : ''}${l.health ? row(L('التأمين الصحي', 'Health insurance'), N(l.health)) : ''}${l.taxM ? row(L('ضريبة كسب العمل', 'Salary tax'), N(l.taxM)) : ''}${row(`<b>${L('إجمالي الاستقطاعات', 'Total deductions')}</b>`, `<b>${N(l.ded)}</b>`)}</table></div>
    <div style="margin:10px 0;background:#720F39;color:#fff;padding:9px 14px;border-radius:6px;display:flex;justify-content:space-between;font-size:15px"><b>${L('صافي الراتب', 'Net salary')}</b><b>${N(l.net)} ${L('ج.م', 'EGP')}</b></div>
    <div style="font-weight:700;color:#720F39;margin:6px 0 4px">${L('سجل الحضور اليومي', 'Daily attendance')} — ${L('أيام حضور', 'present')} ${N(l.T.days)} · ${L('غياب', 'absent')} ${N(l.T.abs)} · ${L('أذونات', 'permissions')} ${N(l.T.perm)} · ${L('إجازات', 'leave')} ${N(l.T.leave)}</div>
    <table style="width:100%;border-collapse:collapse;font-size:9.5px"><tr style="background:#F8F1F3">${[L('التاريخ', 'Date'), L('اليوم', 'Day'), L('حضور', 'In'), L('انصراف', 'Out'), L('دقائق تأخير', 'Late min'), L('الحالة', 'Status')].map(h => `<th style="padding:2px 6px;text-align:right;border-bottom:1px solid #E6D9DE">${h}</th>`).join('')}</tr>
      ${(att || []).map(a => `<tr><td style="padding:1.5px 6px;border-bottom:1px solid #f2f2f2">${a.d}</td><td style="padding:1.5px 6px;border-bottom:1px solid #f2f2f2">${DOW[parseD(a.d).getDay()]}</td><td style="padding:1.5px 6px;border-bottom:1px solid #f2f2f2">${a.in || ''}</td><td style="padding:1.5px 6px;border-bottom:1px solid #f2f2f2">${a.out || ''}</td><td style="padding:1.5px 6px;border-bottom:1px solid #f2f2f2">${a.late || ''}</td><td style="padding:1.5px 6px;border-bottom:1px solid #f2f2f2;color:${SC[a.st] || '#333'};font-weight:600">${L(AST[a.st]?.[0] || '', AST[a.st]?.[1] || '')}</td></tr>`).join('')}</table>
    <div style="margin-top:10px;display:flex;justify-content:space-between;color:#7A6870;font-size:9.5px"><span>${co}</span><span>${L('صدرت بتاريخ', 'Issued')} ${TODAY}</span></div></div>`;
}
const slipName = (eid, ym) => { const e = get('employees', eid); return `${String(e?.name || e?.code || eid).replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim()} - ${ym}.pdf`; };   // file saved under the employee's name
ACT.slipPdf = el => savePdf(slipHtml(el.dataset.e, el.dataset.m), slipName(el.dataset.e, el.dataset.m), true);
ACT.slipView = el => modal(`${L('قسيمة راتب', 'Payslip')} — ${ymLabel(el.dataset.m)}`, `<div class="vview" style="overflow:auto"><div style="width:794px;background:#fff;color:#111;direction:rtl;margin:auto">${slipHtml(el.dataset.e, el.dataset.m)}</div></div>`, `<button class="btn pri" data-act="slipPdf" data-e="${esc(el.dataset.e)}" data-m="${esc(el.dataset.m)}">${L('تنزيل PDF', 'Download PDF')}</button>`);
const slipMsg = (eid, ym) => { const { l } = slipData(eid, ym); return `${L('أهلاً', 'Hello')} ${get('employees', eid)?.name || ''}،\n${L('قسيمة راتب', 'Your payslip for')} ${ymLabel(ym)} ${L('اتنشرت على صفحتك في نظام كراون.', 'is published in the Crown system.')}\n${L('إجمالي المستحق', 'Gross')}: ${N(l.gross)}\n${L('الاستقطاعات', 'Deductions')}: ${N(l.ded)}\n${L('الصافي', 'Net')}: ${N(l.net)} ${L('ج.م', 'EGP')}\n${L('أيام حضور', 'Days')} ${l.T.days} · ${L('غياب', 'absent')} ${l.T.abs} · ${L('دقائق تأخير', 'late min')} ${l.T.lateM}\n${L('ادخل على «صفحتي» عشان تشوف التفاصيل وتنزل القسيمة PDF.', 'Open «My page» for details and the PDF.')}`; };
ACT.slipWa = el => { const e = get('employees', el.dataset.e); const u = typeof coWa === 'function' ? coWa(e?.phone, encodeURIComponent(slipMsg(el.dataset.e, el.dataset.m))) : ''; if (!u) return toast(L('مفيش رقم موبايل للموظف ده', 'No mobile number')); window.open(u, '_blank', 'noopener'); };
ACT.slipMail = el => { const e = get('employees', el.dataset.e); if (!e?.email) return toast(L('مفيش إيميل للموظف ده', 'No email')); window.open(`mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent(L('قسيمة راتب', 'Payslip') + ' ' + ymLabel(el.dataset.m))}&body=${encodeURIComponent(slipMsg(el.dataset.e, el.dataset.m))}`, '_blank'); };
ACT.slipsWa = el => {
  const r = runOf(el.dataset.m); if (!r) return;
  modal(L('إرسال القسائم واتساب', 'Send payslips on WhatsApp'), `<p class="sub">${L('اضغط على كل موظف يفتح واتساب برسالة جاهزة فيها ملخص القسيمة. القسيمة كاملة PDF موجودة في صفحته.', 'Each button opens WhatsApp with a ready message.')}</p>
    ${table([{ h: L('الموظف', 'Employee') }, { h: L('الصافي', 'Net'), n: 1 }, { h: '' }], (r.lines || []).map(l => { const e = get('employees', l.emp); return `<tr>${td(`<b>${esc(l.name)}</b><br><span class="note">${esc(e?.phone || L('مفيش موبايل', 'no mobile'))}</span>`)}${td(N(l.net), 1)}${td(`<button class="btn sm pri" data-act="slipWa" data-e="${esc(l.emp)}" data-m="${esc(r.ym)}" ${e?.phone ? '' : 'disabled'}>${L('واتساب', 'WhatsApp')}</button> <button class="btn sm ghost" data-act="slipMail" data-e="${esc(l.emp)}" data-m="${esc(r.ym)}" ${e?.email ? '' : 'disabled'}>${L('إيميل', 'Email')}</button> <button class="btn sm ghost" data-act="slipPdf" data-e="${esc(l.emp)}" data-m="${esc(r.ym)}">PDF</button>`)}</tr>`; }), '', 'stack')}`, '');
};
/* ================= Employee portal «صفحتي» ================= */
ACT.meView = el => { Q.meE = el.dataset.id; if (location.hash === '#me/main') render(); else location.hash = '#me/main'; };
VIEWS.me = {
  t: ['<b>صفحتي</b>', '<b>My page</b>'],
  render() {
    if (window.DOMAIN && ACCESS.on() && !ACCESS.me() && !(ACCESS.base || CAN).owner) return `<div class="card" style="text-align:center;padding:40px 20px;max-width:560px;margin:40px auto"><h2>${L('أهلاً بيك 👋 حسابك اتفعّل', 'Welcome — your account is active')}</h2><p class="sub">${L('المسئول لسه ماحددش صلاحياتك. أول ما يحددها هتظهرلك الشاشات بتاعتك هنا على طول — اعمل تحديث للصفحة بعدها.', 'The administrator has not set your access yet. Refresh after he does.')}</p></div>`;
    const owner = (ACCESS.base || CAN).owner || isHR(), eid = myEmp() || (owner ? Q.meE : '');
    if (!eid || !get('employees', eid)) return owner ? `<div class="card"><h2>${L('حسابك مش مربوط بموظف', 'Your account is not linked to an employee')}</h2><p class="sub">${L('«صفحتي» بتعرض بيانات الموظف وحضوره وإجازاته وقسائمه. عشان تظهرلك صفحتك، اربط حسابك بالموظف من «الإدارة والإعدادات ← المستخدمين والصلاحيات ← تعديل ← ربط بموظف».', 'Link your account to an employee from Users & permissions.')}</p><a class="btn" href="#admin/users">${L('المستخدمين والصلاحيات', 'Users & permissions')}</a></div><div class="card"><h2>${L('معاينة صفحة موظف (للمدير وشؤون العاملين)', 'Preview an employee page')}</h2><div class="bar"><select data-chg="meE" style="max-width:280px">${opt([['', L('— اختار موظف —', '— choose an employee —')], ...list('employees').map(e => [e.id, e.name])], Q.meE || '')}</select></div></div>` + empty(L('اختار موظف عشان تشوف صفحته زي ما هو شايفها', 'Choose an employee to preview his page'))
      : empty(L('حسابك مش مربوط بموظف لسه — كلّم شؤون العاملين.', 'Your account is not linked to an employee yet.'));
    const e = get('employees', eid), ym = Q.meM || ymNow(), A = attendance(eid, ym), LB = leaveBal(eid, ym.slice(0, 4));
    const slips = Object.values(S.slips || {}).filter(s => s.emp === eid && s.pub).sort((a, b) => b.ym.localeCompare(a.ym));
    let seen = {}; try { seen = JSON.parse(localStorage.getItem('crown-seen-slips') || '{}'); } catch (x) { }
    const fresh = slips.filter(s => !seen[`${eid}|${s.ym}|${s.at}`]);
    if (fresh.length && !owner) { try { fresh.forEach(s => seen[`${eid}|${s.ym}|${s.at}`] = 1); localStorage.setItem('crown-seen-slips', JSON.stringify(seen)); } catch (x) { } }
    const reqs = list('leaves').filter(l => l.emp === eid).sort((a, b) => (b.from || '').localeCompare(a.from || '')).slice(0, 12);
    return `${owner ? `<div class="bar"><select data-chg="meE" style="max-width:280px">${opt(list('employees').map(x => [x.id, x.name]), eid)}</select><span class="note">${L('معاينة صفحة الموظف زي ما هو شايفها', 'Previewing as the employee')}</span></div>` : ''}
      ${fresh.map(s => `<div class="alert" style="background:#F8F1F3;border-color:#720F39"><b>${L('قسيمة راتب جديدة', 'New payslip')}:</b> ${ymLabel(s.ym)} — ${L('الصافي', 'net')} ${N(s.line.net)} <button class="btn sm pri" data-act="slipView" data-e="${esc(eid)}" data-m="${esc(s.ym)}">${L('عرض', 'View')}</button></div>`).join('')}
      <div class="card"><h2>${esc(e.name)}</h2><div class="kpis">${kpi(L('الوظيفة', 'Job'), esc(e.job || '—'), esc(e.dept || ''))}${kpi(L('كود البصمة', 'Fingerprint no.'), esc(e.code || '—'))}${kpi(L('رصيد الإجازات', 'Leave balance'), `${N(LB.left)} ${L('يوم', 'days')}`, `${L('من', 'of')} ${N(LB.total)} · ${L('مستخدم', 'used')} ${N(LB.used)}`, true)}${kpi(L('أذونات الشهر', 'Permissions this month'), `${N(A.T.perm)} / ${N(HRS().perms)}`)}</div>
        <div class="bar"><span class="grow"></span><button class="btn" data-act="lvEdit" data-e="${esc(eid)}" data-self="1">${L('طلب إجازة / إذن / مأمورية', 'Request leave / permission / mission')}</button></div></div>${typeof fieldCard === 'function' ? fieldCard(e, owner) : ''}${typeof teamCard === 'function' ? teamCard(e) : ''}
      <div class="card"><h2>${L('قسائم الراتب', 'Payslips')}</h2>${slips.length ? table([{ h: L('الشهر', 'Month') }, { h: L('المستحق', 'Gross'), n: 1 }, { h: L('الاستقطاعات', 'Deductions'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }, { h: '' }], slips.map(s => `<tr>${td(`<b>${ymLabel(s.ym)}</b>`)}${td(N(s.line.gross), 1)}${td(N(s.line.ded), 1)}${td(`<b>${N(s.line.net)}</b>`, 1)}${td(`<button class="btn sm" data-act="slipView" data-e="${esc(eid)}" data-m="${esc(s.ym)}">${L('عرض', 'View')}</button> <button class="btn sm ghost" data-act="slipPdf" data-e="${esc(eid)}" data-m="${esc(s.ym)}">PDF</button>`)}</tr>`), '', 'stack') : empty(L('لسه مفيش قسائم منشورة', 'No payslips yet'))}</div>
      <div class="card"><h2>${L('سجل الحضور', 'Attendance log')}</h2><div class="bar"><label class="f" style="max-width:170px">${L('الشهر', 'Month')}<input type="month" value="${esc(ym)}" data-chg="meM"></label></div>${attSummary(A.T)}${attTable(A.rows, false, eid)}</div>
      ${reqs.length ? `<div class="card"><h2>${L('طلباتي', 'My requests')}</h2>${table([{ h: L('النوع', 'Type') }, { h: L('التاريخ', 'Date') }, { h: L('الحالة', 'Status') }], reqs.map(l => `<tr>${td(L(...LV_T[l.type] || ['', '']))}${td(D(l.from) + (l.type === 'perm' ? ` · ${N(l.hours)} ${L('ساعة', 'h')}` : l.to && l.to !== l.from ? ' → ' + D(l.to) : ''))}${td(lvPill(l))}</tr>`), '', 'stack')}</div>` : ''}`;
  }
};
ACT.meE = el => { Q.meE = el.value; render(); };
ACT.meM = el => { Q.meM = el.value; render(); };
/* ================= HR sheets in the standard «استيراد Excel» screen: employees and attendance, with ready templates ================= */
if (typeof TYPES === 'object' && typeof BUILD === 'object') {
  const tmin = v => v instanceof Date ? v.getHours() * 60 + v.getMinutes() : toMin(v);
  TYPES.employees = { ar: 'الموظفين (شؤون العاملين)', en: 'Employees (HR)', fields: [
    F('code', 'كود البصمة', 'Fingerprint no.', ['كود البصمه', 'كود', 'الكود', 'رقم الموظف', 'رقم البصمه', 'ac-no', 'emp id', 'code', 'id'], 'text'),
    F('name', 'اسم الموظف', 'Employee name', ['الاسم', 'اسم الموظف', 'name', 'employee'], 'text', 1), F('job', 'الوظيفة', 'Job', ['الوظيفه', 'المسمى الوظيفي', 'job', 'title'], 'text'),
    F('dept', 'القسم / المشروع', 'Department', ['القسم', 'الاداره', 'المشروع', 'dept', 'department'], 'text'), F('phone', 'الموبايل', 'Mobile', ['الموبايل', 'التليفون', 'الهاتف', 'phone', 'mobile'], 'text'),
    F('email', 'الإيميل', 'Email', ['الايميل', 'البريد', 'email', 'mail'], 'text'), F('basic', 'الراتب الأساسي', 'Basic salary', ['الاساسي', 'الراتب الاساسي', 'المرتب', 'الراتب', 'basic', 'salary'], 'num'),
    F('allow', 'البدلات الثابتة', 'Allowances', ['البدلات', 'بدلات', 'allowances', 'allow'], 'num'), F('hireD', 'تاريخ التعيين', 'Hire date', ['تاريخ التعيين', 'التعيين', 'hire', 'start date'], 'date'),
    F('start', 'بداية الدوام (اختياري)', 'Shift start', ['بدايه الدوام', 'الحضور الرسمي', 'start'], 'text'), F('end', 'نهاية الدوام (اختياري)', 'Shift end', ['نهايه الدوام', 'الانصراف الرسمي', 'end'], 'text'),
    F('leaveDays', 'رصيد الإجازة السنوي', 'Leave days', ['رصيد الاجازه', 'الاجازات', 'leave'], 'num')] };
  TYPES.attendance = { ar: 'الحضور والانصراف (البصمة)', en: 'Attendance (fingerprint)', fields: [
    F('code', 'كود البصمة', 'Fingerprint no.', ['كود البصمه', 'كود', 'الكود', 'رقم الموظف', 'رقم البصمه', 'ac-no', 'no', 'emp id', 'user id', 'code', 'id'], 'text'),
    F('name', 'اسم الموظف', 'Employee name', ['الاسم', 'اسم الموظف', 'name'], 'text'), F('date', 'التاريخ', 'Date', ['التاريخ', 'اليوم', 'date'], 'date', 1),
    F('in', 'وقت الحضور', 'Time in', ['الحضور', 'حضور', 'وقت الحضور', 'دخول', 'clock in', 'check in', 'in', 'time'], 'text', 1), F('out', 'وقت الانصراف', 'Time out', ['الانصراف', 'انصراف', 'وقت الانصراف', 'خروج', 'clock out', 'check out', 'out'], 'text')] };
  BUILD.employees = (rows, ctx, errs) => {
    const byCode = {}, byName = {}; list('employees').forEach(e => { if (e.code) byCode[String(e.code).trim()] = e.id; byName[nS(e.name)] = e.id; });
    rows.forEach(({ n, r }) => {
      const name = String(val(r, 'name') || '').trim(); if (!name) return errs.push([n, L('اسم الموظف ناقص', 'Missing name')]);
      const code = String(val(r, 'code') || '').trim(), id = (code && byCode[code]) || byName[nS(name)] || uid('em'); if (code) byCode[code] = id; byName[nS(name)] = id;
      const t = k => { const m = tmin(val(r, k)); return m == null ? '' : mhm(m); }, cur = get('employees', id) || {};
      ctx.ops.push({ c: 'employees', id, data: { ...cur, id: undefined, by: undefined, at: undefined, name, code: code || cur.code || '', job: String(val(r, 'job') || cur.job || ''), dept: String(val(r, 'dept') || cur.dept || ''), phone: String(val(r, 'phone') || cur.phone || ''), email: String(val(r, 'email') || cur.email || ''), basic: pNum(val(r, 'basic')) ?? cur.basic ?? 0, allow: pNum(val(r, 'allow')) ?? cur.allow ?? 0, hireD: pDate(val(r, 'hireD')) || cur.hireD || '', start: t('start') || cur.start || '', end: t('end') || cur.end || '', leaveDays: pNum(val(r, 'leaveDays')) ?? cur.leaveDays ?? '', active: cur.active !== false } });
    });
  };
  BUILD.attendance = (rows, ctx, errs) => {
    const es = list('employees'), find = (code, name) => es.find(e => code && String(e.code || '').trim() === code) || es.find(e => name && nS(e.name) === nS(name));
    const acc = {};
    rows.forEach(({ n, r }) => {
      const code = String(val(r, 'code') || '').trim(), name = String(val(r, 'name') || '').trim(), e = find(code, name);
      if (!e) return errs.push([n, L(`مفيش موظف بكود البصمة «${code || name}» — ضيفه الأول من شيت الموظفين`, 'Unknown employee')]);
      const d = pDate(val(r, 'date')); if (!d) return errs.push([n, L('التاريخ ناقص أو مش مفهوم', 'Bad date')]);
      const i = tmin(val(r, 'in')), o = tmin(val(r, 'out')); if (i == null && o == null) return errs.push([n, L('مفيش وقت حضور ولا انصراف', 'No times')]);
      if (runOf(ymOf(d))?.st === 'paid') return errs.push([n, L('مسير الشهر ده اتصرف — مينفعش تغيير الحضور', 'Month already paid')]);
      const k = `${e.id}|${ymOf(d)}`, rec = (acc[k] = acc[k] || { emp: e.id, ym: ymOf(d), days: {} }), p = (rec.days[d] = rec.days[d] || []);
      if (i != null) p.push(i); if (o != null) p.push(o);
    });
    Object.entries(acc).forEach(([k, a]) => {
      const cur = S.attm?.[k] || {}, kept = Object.fromEntries(Object.entries(cur.days || {}).filter(([, v]) => v.ed || v.inG || v.outG)), days = { ...(cur.days || {}) };
      Object.entries(a.days).forEach(([d, ms]) => { const s = [...new Set(ms)].sort((x, y) => x - y); days[d] = { in: mhm(s[0]), out: s.length > 1 ? mhm(s[s.length - 1]) : '' }; });
      ctx.ops.push({ c: 'attm', id: k, data: { ...cur, id: undefined, by: undefined, at: undefined, emp: a.emp, ym: a.ym, days: { ...days, ...kept }, src: 'sheet' } });
    });
  };
  const _pc = previewCols, _pr = previewRow;
  previewCols = t => t === 'employees' ? [{ h: L('الكود', 'Code') }, { h: L('الاسم', 'Name') }, { h: L('الوظيفة', 'Job') }, { h: L('الأساسي', 'Basic'), n: 1 }, { h: L('البدلات', 'Allow.'), n: 1 }]
    : t === 'attendance' ? [{ h: L('الموظف', 'Employee') }, { h: L('الشهر', 'Month') }, { h: L('أيام', 'Days'), n: 1 }] : _pc(t);
  previewRow = (t, o, ctx) => { const d = o.data; if (t === 'employees') return `<tr>${td(esc(d.code))}${td(esc(d.name))}${td(esc(d.job))}${td(M(d.basic), 1)}${td(M(d.allow), 1)}</tr>`; if (t === 'attendance') return `<tr>${td(esc(empName(d.emp)))}${td(ymLabel(d.ym))}${td(M(Object.keys(d.days).length), 1)}</tr>`; return _pr(t, o, ctx); };
}
// ready-to-fill templates with sample rows and a sheet of instructions
async function hrTemplate(kind) {
  const dl = await claude.use('downloads'); if (!dl) return toast(L('التنزيل غير متاح هنا', 'Downloads unavailable'));
  await loadXLSX();
  const T = TYPES[kind], head = T.fields.map(f => f.ar), ym = (Q.hrM || ymNow());
  const cur = kind === 'employees' ? list('employees').filter(e => e.active !== false).sort((a, b) => String(a.code || '').localeCompare(String(b.code || ''), undefined, { numeric: true })) : [];
  const sample = cur.length ? cur.map(e => T.fields.map(f => { const v = e[f.k ?? f.key ?? f.id]; return v == null ? '' : v; }))
    : kind === 'employees'
    ? [['101', 'أحمد سمير', 'محاسب', 'المالية', '01001234567', 'ahmed@example.com', 12000, 2000, '2025-01-01', '', '', 21], ['102', 'منى علي', 'مهندسة موقع', 'مشروع B77', '01112223334', '', 9000, 1000, '2025-03-15', '08:00', '16:00', '']]
    : [['101', 'أحمد سمير', `${ym}-01`, '09:05', '17:02'], ['101', 'أحمد سمير', `${ym}-02`, '09:40', '16:45'], ['102', 'منى علي', `${ym}-01`, '08:00', '16:10']];
  const notes = kind === 'employees'
    ? [['تعليمات شيت الموظفين'], ['• كل صف = موظف. «اسم الموظف» إلزامي.'], ['• «كود البصمة» لازم يكون نفس رقم الموظف على جهاز البصمة — بيه النظام بيربط الحضور.'], ['• لو الموظف موجود بنفس الكود أو الاسم، بياناته بتتحدث بدل ما يتكرر.'], ['• بداية ونهاية الدوام اختياري — لو فاضيين بيتطبق الدوام العام من لائحة الحضور.'], ['• التاريخ بالشكل 2025-01-31 أو 31/01/2025.']]
    : [['تعليمات شيت الحضور'], ['• كل صف = يوم لموظف: كود البصمة + التاريخ + وقت الحضور + وقت الانصراف.'], ['• ممكن بدل كده صف لكل بصمة (عمود «وقت الحضور» بس) — أول بصمة في اليوم حضور وآخر بصمة انصراف.'], ['• الوقت بالشكل 09:05 أو 9:05 AM.'], ['• الموظف لازم يكون متسجل قبلها في شيت الموظفين بنفس كود البصمة.'], ['• الأيام اللي اتعدلت يدوي في النظام مش بتتغير من الشيت، والشهور اللي رواتبها اتصرفت مقفولة.']];
  const ws = XLSX.utils.aoa_to_sheet([head, ...sample]); ws['!cols'] = head.map(() => ({ wch: 20 })); ws['!views'] = [{ RTL: true }];
  const wn = XLSX.utils.aoa_to_sheet(notes); wn['!cols'] = [{ wch: 95 }]; wn['!views'] = [{ RTL: true }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, kind === 'employees' ? 'الموظفين' : 'الحضور'); XLSX.utils.book_append_sheet(wb, wn, 'تعليمات');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  try { await dl.save({ filename: kind === 'employees' ? (cur.length ? `Crown-HR-Employees-${TODAY}.xlsx` : 'Crown-HR-Employees-Template.xlsx') : 'Crown-HR-Attendance-Template.xlsx', data: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }); toast(L('اتنزل النموذج ✓', 'Template downloaded ✓')); } catch (e) { toast(L('لم يتم التنزيل', 'Download cancelled')); }
}
ACT.hrTpl = el => hrTemplate(el.dataset.k);
ACT.hrImp = el => { if (typeof canImport === 'function' && !canImport()) return toast(L('استيراد الملفات مش من صلاحيتك — اطلبها من المدير', 'Not allowed')); location.hash = '#admin/import'; setTimeout(() => ACT.impType({ value: el.dataset.k }), 50); };
