'use strict';
/* ================= payroll per Crown's salary sheet =================
   employees: basic (bank, charged to Crown HQ) · varPay (cash, charged to projects: vpid or vsplit "B116 60, C95 40")
              ecode (employee code) · fpName · nid · bank · bankAcc · insNo · insWage · health (monthly) · allow
   monthly inputs (hrx type 'in', id in|emp|ym): abs (days) · oth (overtime hours) · pen2 (other penalties, EGP; negative = addition) · allowM
   absence = days × total ÷ 30 · overtime = hours × total ÷ 240 × 2 · insurance: employee 11 %, company 18.75 % of insured wage
   annual tax base = (basic − absence − penalties − employee insurance) × 12 − 20,000 (never below 0)
   monthly salary tax = brackets on the annual base ÷ 12 · bank part = basic − employee insurance − health − tax (statutory deductions come off the bank salary); cash part = net − bank part */
const PAY0 = { absDiv: 30, otDiv: 240, otRate: 2, empIns: 11, coIns: 18.75, taxEx: 20000, hqPid: 'CROWN-HQ' };
// Egyptian salary tax (Law 7/2024) on the annual base after the personal exemption — monthly = annual ÷ 12
const TAXB = [[40000, 0], [55000, .10], [70000, .15], [200000, .20], [400000, .225], [1200000, .25], [Infinity, .275]];
const salTax = base => { let t = 0, lo = 0; for (const [hi, r] of TAXB) { if (base <= lo) break; t += (Math.min(base, hi) - lo) * r; lo = hi; } return t; };
const PAYS = () => ({ ...PAY0, ...(S.settings?.hr?.pay || {}) });
const payIn = (eid, ym) => S.hrx?.[`in|${eid}|${ym}`] || null;
const r2 = v => Math.round(v * 100) / 100;
function vSplit(e) {
  const out = []; String(e.vsplit || '').split(/[,،\n]+/).forEach(p => { const m = p.trim().match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*%?$/); if (m) { const pid = list('projects').find(x => normA(x.id) === normA(m[1]) || normA(x.name) === normA(m[1]))?.id; if (pid) out.push({ pid, pct: +m[2] }); } });
  const t = sum(out, x => x.pct); if (out.length && t > 0) return out.map(x => ({ pid: x.pid, pct: x.pct / t }));
  return [{ pid: e.vpid || PAYS().hqPid, pct: 1 }];
}
payLine = function (eid, ym) {
  const e = get('employees', eid) || {}, P = empPol(e), Y = PAYS(), A = attendance(eid, ym), I = payIn(eid, ym) || {};
  const basic = +e.basic || 0, vr = +e.varPay || 0, total = basic + vr || +e.total || 0, allow = (+e.allow || 0) + (+I.allowM || 0);
  const absD = I.abs !== undefined && I.abs !== '' ? +I.abs : A.has ? A.T.abs : 0;
  const otH = I.oth !== undefined && I.oth !== '' ? +I.oth : A.has ? Math.round(A.T.otM / 60 * 100) / 100 : 0;
  const abs = Math.round(absD * total / Y.absDiv), ot = Math.round(otH * total / Y.otDiv * Y.otRate);
  const minute = total / Y.absDiv / Math.max(1, (toMin(e.end || P.end) - toMin(e.start || P.start)) / 60) / 60, late0 = A.has && I.abs === undefined && !I.noLate ? Math.round(A.T.lateM * minute * (+P.lateX || 0)) : 0;
  // «بالمرات»: 1st late day = first step (e.g. ¼ day), 2nd = next (½ day) … the last step repeats; after permissions / forgiven ones
  const steps = String(P.lateSteps || '0.25, 0.5').split(',').map(Number).filter(x => isFinite(x) && x >= 0), lateN = A.has && I.abs === undefined && !I.noLate ? (A.rows || []).filter(r => r.st === 'late').length : 0;
  const lateDays = P.lateMode === 'step' && steps.length ? Array.from({ length: lateN }, (_, k) => steps[Math.min(k, steps.length - 1)]).reduce((a, b) => a + b, 0) : 0;
  const late = P.lateMode === 'step' ? Math.round(lateDays * total / Y.absDiv) : late0;
  const x = Object.values(S.hrx || {}).filter(h => h.emp === eid && h.ym === ym), adv = sum(x.filter(h => h.type === 'adv'), h => +h.amount), penH = sum(x.filter(h => h.type === 'pen'), h => +h.amount), bonus = sum(x.filter(h => h.type === 'bonus'), h => +h.amount);
  const pen2 = +I.pen2 || 0, pen = penH + pen2, insW = +e.insWage || 0, empInsX = insW * Y.empIns / 100, empIns = Math.round(empInsX), coIns = Math.round(insW * Y.coIns / 100), health = Math.round(+e.health || 0);
  const taxBase = Math.max(0, Math.round((basic - absD * total / Y.absDiv - pen - empInsX) * 12 - Y.taxEx));
  const taxM = Y.tax === 0 ? 0 : Math.round(salTax(taxBase) / 12);
  const gross = total + allow + ot + bonus, ded = late + abs + adv + pen + empIns + health + taxM, net = Math.round(gross - ded);
  const bank = Math.max(0, Math.min(net, basic - empIns - health - taxM)), cash = net - bank;
  return { emp: eid, name: e.name || '', code: e.code || '', job: e.job || '', basic, vr, total, allow, ot, otH, bonus, late, lateN, lateDays, abs, absD, adv, pen, pen2, empIns, coIns, insW, health, taxBase, taxM, gross, ded, net, bank, cash, split: vSplit(e), T: A.T, hasAtt: A.has || !!A.exempt, exempt: !!A.exempt };
};
/* ---------- employee card: payroll fields ---------- */
(function () {
  const base = ACT.empEdit;
  ACT.empEdit = el => {
    base(el);
    const f = dlg().querySelector('form') || dlg(), e = (el.dataset.id && get('employees', el.dataset.id)) || {};
    const grid = f.querySelector('.fg'); if (!grid) return;
    const lb = grid.querySelector('[name=basic]')?.closest('label'); if (lb && lb.firstChild) lb.firstChild.textContent = L('الراتب الأساسي (بنك — على حساب كراون)', 'Basic (bank — charged to Crown)');
    const pj = [['', L('— كراون (الإدارة العامة) —', '— Crown head office —')], ...list('projects').map(p => [p.id, p.id + (p.name && p.name !== p.id ? ' · ' + p.name : '')])];
    grid.insertAdjacentHTML('beforeend', `<h3 class="wide" style="grid-column:1/-1;margin:10px 0 0">${L('بيانات المرتب', 'Payroll details')}</h3>
      ${fld('varPay', L('الراتب المتغير (نقدي — على المشروعات)', 'Variable pay (cash — charged to projects)'), e.varPay || '', 'number')}
      ${fld('vpid', L('المتغير على مشروع', 'Variable charged to'), opt(pj, e.vpid || ''), 'select')}
      ${fld('vsplit', L('أو توزيعه على أكتر من مشروع (مثال: B116 60, C95 40)', 'Or split, e.g. B116 60, C95 40'), e.vsplit || '')}
      ${fld('insWage', L('الأجر التأميني', 'Insured wage'), e.insWage || '', 'number')}${fld('health', L('التأمين الصحي (شهري)', 'Health insurance (monthly)'), e.health || '', 'number')}
      ${fld('ecode', L('كود الموظف', 'Employee code'), e.ecode || '')}${fld('fpName', L('الاسم على جهاز البصمة', 'Name on the device'), e.fpName || '')}
      ${fld('nid', L('الرقم القومي', 'National ID'), e.nid || '')}${fld('insNo', L('الرقم التأميني', 'Insurance no.'), e.insNo || '')}
      ${fld('bank', L('البنك', 'Bank'), e.bank || '')}${fld('bankAcc', L('رقم الحساب', 'Account no.'), e.bankAcc || '')}`);
  };
})();
/* ---------- monthly inputs grid ---------- */
ACT.payIn = el => {
  const ym = el.dataset.m, es = payEmps().sort((a, b) => String(a.ecode || a.code || '').localeCompare(String(b.ecode || b.code || ''), 'en', { numeric: true }));
  if (runOf(ym)?.st === 'paid') return toast(L('مسير الشهر ده اتصرف خلاص', 'That month is already paid'));
  const inp = (e, k, ph) => `<input type="number" step="0.25" data-e="${esc(e.id)}" data-k="${k}" value="${esc(payIn(e.id, ym)?.[k] ?? '')}" placeholder="${esc(ph)}" style="width:90px">`;
  modal(L('مدخلات الشهر', 'Monthly inputs') + ' — ' + ymLabel(ym), `<p class="sub">${L('سيب الخانة فاضية عشان تتحسب من البصمة (الرقم الرمادي). «جزاءات أخرى» بالجنيه، والسالب بيتضاف للموظف.', 'Leave empty to use the fingerprint figure.')}</p>
    ${table([{ h: L('الموظف', 'Employee') }, { h: L('أيام الغياب', 'Absent days') }, { h: L('ساعات الإضافي', 'OT hours') }, { h: L('جزاءات أخرى (ج)', 'Other penalties') }, { h: L('بدلات الشهر', 'Month allowances') }, { h: L('خصم التأخير', 'Late deduction') }],
      es.map(e => { const A = attendance(e.id, ym); return `<tr>${td(`<b>${esc(e.name)}</b> <span class="note">${esc(e.ecode || e.code || '')}</span>`)}${td(inp(e, 'abs', A.has ? A.T.abs : 0))}${td(inp(e, 'oth', A.has ? Math.round(A.T.otM / 6) / 10 : 0))}${td(inp(e, 'pen2', 0))}${td(inp(e, 'allowM', 0))}${td((() => { const lm = A.has ? A.T.lateM : 0, off = !!payIn(e.id, ym)?.noLate; return `<label style="display:flex;gap:6px;align-items:center;white-space:nowrap"><input type="checkbox" data-nolate="${esc(e.id)}" ${off ? '' : 'checked'} style="width:auto">${lm ? `${L('يتخصم', 'deduct')} <span class="note">(${N(lm)} ${L('د', 'min')})</span>` : `<span class="note">${L('مفيش تأخير', 'none')}</span>`}</label>`; })())}</tr>`; }), '', 'stack')}<p class="note">${L('شيل علامة «خصم التأخير» عشان تلغي خصم التأخير والانصراف المبكر للموظف ده الشهر ده بالكامل.', 'Untick to cancel the late deduction for this month.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const by = {}; f.querySelectorAll('input[data-e]').forEach(i => { (by[i.dataset.e] = by[i.dataset.e] || {})[i.dataset.k] = i.value === '' ? undefined : +i.value; }); f.querySelectorAll('input[data-nolate]').forEach(c => { const k = c.dataset.nolate, was = !!payIn(k, ym)?.noLate; if (!c.checked || was) (by[k] = by[k] || {}).noLate = c.checked ? 0 : 1; });
      S.__bulk = 1; let n = 0;
      try { for (const [eid, v] of Object.entries(by)) { const id = `in|${eid}|${ym}`, cur = S.hrx?.[id], d = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)); if (!cur && !Object.keys(d).length) continue; if (await save('hrx', id, { emp: eid, ym, type: 'in', ...d }, 'pay-inputs')) n++; } } finally { delete S.__bulk; }
      dlg().close(); toast(L(`اتحفظت مدخلات ${n} موظف ✓`, `${n} saved ✓`)); render();
    });
};
/* ---------- payroll run screen ---------- */
VIEWS.hr.run = function (ym) {
  const r = runOf(ym), es = payEmps(), lines = r?.lines || es.map(e => payLine(e.id, ym));
  const ids = r ? (r.txns || [r.txn]).filter(Boolean) : [], txs = ids.map(id => S.txns?.[id]).filter(Boolean);
  const st = r ? (r.st === 'paid' ? 'paid' : txs.some(t => t.st === 'rejected') ? 'rej' : 'sent') : 'draft';
  const STL = { draft: [L('مسودة', 'Draft'), 'warn'], sent: [L('في الاعتمادات — بانتظار المدير المالي', 'Waiting for finance'), 'warn'], rej: [L('مرفوض من المالية — عدّل وابعت تاني', 'Rejected'), 'bad'], paid: [L('اتعتمد واتصرف واتنشر للموظفين', 'Paid & published'), 'ok'] };
  const gone = st !== 'paid' && r ? lines.filter(l => get('employees', l.emp)?.active === false) : [];   // left the company after the run was prepared
  const T = k => sum(lines, l => +l[k] || 0), byP = {};
  lines.forEach(l => (l.split || [{ pid: PAYS().hqPid, pct: 1 }]).forEach(s => byP[s.pid] = (byP[s.pid] || 0) + Math.round((l.cash || 0) * s.pct)));
  const H = [L('الموظف', 'Employee'), L('الأساسي (بنك)', 'Basic (bank)'), L('المتغير (نقدي)', 'Variable (cash)'), L('إجمالي الأجر', 'Total'), L('غياب (يوم / خصم)', 'Absence'), L('تأخير / انصراف مبكر', 'Lateness'), L('جزاءات', 'Penalties'), L('سلف', 'Advances'), L('بدلات ومكافآت (غير خاضعة للضريبة)', 'Allow. & bonus (tax-free)'), L('إضافي (ساعة / مبلغ)', 'Overtime'), L('تأمين الموظف 11%', 'Emp. insurance'), L('حصة الشركة', 'Co. insurance'), L('تأمين صحي', 'Health'), L('ضريبة كسب العمل', 'Salary tax'), L('بنك', 'Bank'), L('نقدي', 'Cash'), L('الصافي', 'Net')];
  return `<div class="kpis">${kpi(L('صافي الرواتب', 'Net payroll'), M(T('net')), `${ymLabel(ym)} · ${N(lines.length)} ${L('موظف', 'staff')}`, true)}${kpi(L('تحويلات بنكية (على كراون)', 'Bank transfers (Crown)'), M(T('bank')))}${kpi(L('نقدي (على المشروعات)', 'Cash (projects)'), M(T('cash')), Object.entries(byP).filter(([, v]) => v).map(([p, v]) => `${esc(p)} ${N(v)}`).join(' · '))}${kpi(L('التأمينات (موظف + شركة)', 'Social insurance (emp + co)'), M(T('empIns') + T('coIns')))}</div>
    <div class="bar" style="flex-wrap:wrap"><span class="pill ${STL[st][1]}">${STL[st][0]}</span><span class="grow"></span>
      ${st === 'draft' || st === 'rej' ? `<button class="btn" data-act="payIn" data-m="${esc(ym)}">${L('مدخلات الشهر (غياب / إضافي / جزاءات)', 'Monthly inputs')}</button><button class="btn ghost" data-act="hrImp" data-k="payroll" data-m="${esc(ym)}">${L('استيراد شيت المرتبات', 'Import salary sheet')}</button>${wbtn('runSend', L('إرسال المسير للاعتماد', 'Send for approval'), `data-m="${esc(ym)}"`)}` : ''}
      ${st === 'sent' && typeof canFin === 'function' && canFin() ? `<button class="btn pri" data-act="runPay" data-m="${esc(ym)}">${L('اعتماد وصرف الرواتب', 'Approve & pay')}</button>` : ''}
      ${st === 'paid' ? `<button class="btn" data-act="slipsWa" data-m="${esc(ym)}">${L('إرسال القسائم واتساب', 'Send payslips on WhatsApp')}</button><button class="btn" data-act="slipsMail" data-m="${esc(ym)}">${L('إرسال القسائم بالإيميل', 'Email payslips')}</button>` : ''}</div>
    ${gone.length ? `<div class="card" style="border-color:#c0392b"><b class="bad">${L(`في المسير ${gone.length} موظف انتهت خدمته: `, `${gone.length} staff who left are in this run: `)}${gone.map(l => esc(l.name)).join('، ')}</b><p class="note">${L('المسير ده اتجهز قبل ما تنهي خدمتهم. اضغط «تحديث المسير وإعادة الإرسال» — السندات القديمة اللي لسه ما اتعتمدتش بتتلغي وبيتعمل مسير جديد من غيرهم.', 'This run was prepared before they left. Rebuild and resend it without them.')}</p>${!txs.some(t => t.st === 'approved') && isHR() && CAN.write ? `<button class="btn pri" data-act="runSend" data-m="${esc(ym)}">${L('تحديث المسير وإعادة الإرسال', 'Rebuild & resend')}</button>` : `<p class="note">${L('فيه سند من المسير اتعتمد خلاص — كلّم المدير المالي.', 'A voucher is already approved — contact finance.')}</p>`}</div>` : ''}
    ${lines.length ? table(H.map((h, i) => ({ h, n: i ? 1 : 0 })).concat([{ h: '' }]), lines.map(l => `<tr>${td(`<div style="min-width:170px"><b>${esc(l.name)}</b></div><span class="note">${esc(get('employees', l.emp)?.ecode || l.code || '')}${(l.split || []).length ? ' · ' + l.split.map(s => esc(s.pid) + (l.split.length > 1 ? ' ' + Math.round(s.pct * 100) + '%' : '')).join('، ') : ''}</span>`)}${td(N(l.basic || 0), 1)}${td(N(l.vr || 0), 1)}${td(N(l.total || l.basic || 0), 1)}${td(l.abs ? `<span class="bad">${N(l.absD)} / ${N(l.abs)}</span>` : '—', 1)}${td(l.late ? `<span class="bad">${N(l.late)}</span>` : '—', 1)}${td(l.pen ? `<span class="bad">${N(l.pen)}</span>` : '—', 1)}${td(l.adv ? `<span class="bad">${N(l.adv)}</span>` : '—', 1)}${td(l.allow + l.bonus ? N(l.allow + l.bonus) : '—', 1)}${td(l.ot ? `${N(l.otH)} / ${N(l.ot)}` : '—', 1)}${td(l.empIns ? `<span class="bad">${N(l.empIns)}</span>` : '0', 1)}${td(N(l.coIns || 0), 1)}${td(l.health ? `<span class="bad">${N(l.health)}</span>` : '0', 1)}${td(l.taxM ? `<span class="bad">${N(Math.round(l.taxM))}</span>` : '0', 1)}${td(N(Math.round(l.bank || 0)), 1)}${td(N(Math.round(l.cash ?? l.net)), 1)}${td(`<b>${N(Math.round(l.net))}</b>`, 1)}${td(`<button class="btn sm" data-act="slipPdf" data-e="${esc(l.emp)}" data-m="${esc(ym)}">PDF</button>`)}</tr>`),
      `<td><b>${L('الإجمالي', 'Total')}</b></td>${['basic', 'vr', 'total', 'abs', 'late', 'pen', 'adv', null, 'ot', 'empIns', 'coIns', 'health', 'taxM', 'bank', 'cash', 'net'].map(k => `<td class="num"><b class="${['abs', 'late', 'pen', 'adv', 'empIns', 'health', 'taxM'].includes(k) && T(k) ? 'bad' : ''}">${k ? N(Math.round(T(k))) : ''}</b></td>`).join('')}<td></td>`, 'stack') : empty(L('ضيف الموظفين الأول', 'Add employees first'))}
    <p class="note">${L('خصم الغياب = الأيام × إجمالي الأجر ÷ 30 · الإضافي = الساعات × إجمالي الأجر ÷ 240 × 2 · تأمين الموظف 11% وحصة الشركة 18.75% من الأجر التأميني · الوعاء الضريبي = (الأساسي − الغياب − الجزاءات − تأمين الموظف) × 12 − 20,000. الجزء البنكي = الأساسي − التأمينات − التأمين الصحي، وبيتصرف على حساب كراون. الباقي نقدي وبيتحمّل على مشروع الموظف. المعدلات بتتغير من «لائحة الحضور والإعدادات».', 'Formulas as in the salary sheet.')}</p>`;
};
/* ---------- send: bank part → Crown HQ, cash part → projects, optional insurance voucher ---------- */
ACT.runSend = el => {
  const ym = el.dataset.m, old = runOf(ym), lines = payEmps().map(e => payLine(e.id, ym)), Y = PAYS();
  if (!lines.length) return toast(L('مفيش موظفين', 'No employees'));
  const bankT = sum(lines, l => l.bank), byP = {}; lines.forEach(l => l.split.forEach(s => byP[s.pid] = (byP[s.pid] || 0) + Math.round(l.cash * s.pct)));
  const ins = sum(lines, l => l.empIns + l.coIns), taxT = Math.round(sum(lines, l => l.taxM || 0)), accs = list('accounts');
  const bankAcc = accs.find(a => a.type === 'bank')?.id || '', cashAcc = accs.find(a => a.type === 'cash')?.id || '';
  const hq = get('projects', Y.hqPid) ? Y.hqPid : '';
  modal(L('إرسال مسير الرواتب للاعتماد', 'Send payroll for approval'), `<p class="sub">${ymLabel(ym)} · ${N(lines.length)} ${L('موظف', 'staff')} · ${L('الصافي', 'net')} <b>${N(sum(lines, l => l.net))}</b></p>
    <div class="fg">${fld('accB', L(`الجزء البنكي ${N(bankT)} — من بنك`, `Bank part ${N(bankT)} — from`), opt([['', '—']]) + accOpts(bankAcc), 'select')}${fld('hq', L('على مركز تكلفة', 'Cost centre'), opt([['', '—'], ...list('projects').map(p => [p.id, p.id])], hq), 'select')}
      ${fld('accC', L('الجزء النقدي — من خزينة', 'Cash part — from'), opt([['', '—']]) + accOpts(cashAcc), 'select')}${fld('date', L('تاريخ الصرف', 'Pay date'), TODAY, 'date')}
      ${fld('ins', L(`سند تأمينات اجتماعية ${N(ins)} (حصة الموظف + الشركة)`, `Social insurance voucher ${N(ins)}`), opt([['', L('لأ — هيتسجل لوحده وقت السداد', 'No')], ['1', L('أيوه — على نفس البنك ومركز التكلفة', 'Yes')]]), 'select', 'wide')}${taxT ? fld('tx', L(`سند ضريبة كسب العمل ${N(taxT)} (المستقطع من الموظفين)`, `Salary tax voucher ${N(taxT)}`), opt([['', L('لأ — هيتسجل لوحده وقت السداد', 'No')], ['1', L('أيوه — على نفس البنك ومركز التكلفة', 'Yes')]]), 'select', 'wide') : ''}</div>
    ${table([{ h: L('النقدي على', 'Cash charged to') }, { h: L('المبلغ', 'Amount'), n: 1 }], Object.entries(byP).filter(([, v]) => v).map(([p, v]) => `<tr>${td(esc(p))}${td(M(v), 1)}</tr>`))}
    <p class="note">${L('هيتعمل سند بنكي على كراون وسند نقدي لكل مشروع، وكلهم بيروحوا «الاعتمادات». القسايم بتتنشر لما كلهم يتعتمدوا.', 'One bank voucher on Crown and one cash voucher per project go to Approvals.')}</p>`,
    `<button class="btn pri" data-ok>${L('إرسال', 'Send')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if ((bankT && !o.accB) || (sum(Object.values(byP), v => v) && !o.accC)) return toast(L('اختار البنك والخزينة', 'Choose the accounts'));
      const rid = old?.id || uid('pr'), ids = [], base = { dir: 'out', cat: 'admin', date: o.date, method: 'transfer', run: rid, st: 'draft' }, lab = L(`مسير رواتب ${ymLabel(ym)}`, `Payroll ${ym}`);
      S.__bulk = 1;
      try {
        if (bankT) { const id = uid('t'); if (await save('txns', id, { ...base, sub: L('رواتب الموظفين', 'Staff salaries'), amount: bankT, acc: o.accB, pid: o.hq || '', party: lab, note: `${lab} — ${L('الجزء البنكي (الأساسي)', 'bank part (basic)')}` }, 'payroll-send')) ids.push(id); }
        for (const [pid, v] of Object.entries(byP)) { if (!v) continue; const id = uid('t'); if (await save('txns', id, { ...base, method: 'cash', sub: L('رواتب الموظفين', 'Staff salaries'), amount: v, acc: o.accC, pid: pid === Y.hqPid && !get('projects', pid) ? '' : pid, party: lab, note: `${lab} — ${L('الجزء النقدي (المتغير)', 'cash part (variable)')}` }, 'payroll-send')) ids.push(id); }
        if (o.ins && ins) { const id = uid('t'); if (await save('txns', id, { ...base, sub: L('تأمينات اجتماعية', 'Social insurance'), amount: ins, acc: o.accB, pid: o.hq || '', party: L('الهيئة القومية للتأمين الاجتماعي', 'Social insurance authority'), note: `${lab} — ${L('تأمينات (موظف + شركة)', 'insurance')}` }, 'payroll-send')) ids.push(id); }
        if (o.tx && taxT) { const id = uid('t'); if (await save('txns', id, { ...base, cat: 'tax', sub: L('ضريبة كسب العمل', 'Salary tax'), amount: taxT, acc: o.accB, pid: o.hq || '', party: L('مصلحة الضرائب المصرية', 'Egyptian Tax Authority'), note: `${lab} — ${L('ضريبة كسب العمل المستقطعة', 'salary tax withheld')}` }, 'payroll-send')) ids.push(id); }
        for (const t of (old?.txns || [old?.txn]).filter(Boolean)) { const x = S.txns?.[t]; if (x && x.st !== 'approved') { const { id: _x, by: _b, at: _a, ...pd } = x; await save0('txns', t, { ...pd, st: 'cancelled' }, 'payroll-replace'); } }
        const { id: _i, by: _b, at: _a, ...keep } = old || {};
        await save('payruns', rid, { ...keep, co: keep.co || payCo(), ym, lines, total: sum(lines, l => l.net), acc: o.accB || o.accC, txn: ids[0] || '', txns: ids, st: 'sent', sentBy: ME.id || '', sentAt: new Date().toISOString() }, 'payroll-run');
      } finally { delete S.__bulk; }
      dlg().close(); toast(L(`المسير راح للاعتمادات ✓ (${ids.length} سند)`, `Sent ✓ (${ids.length} vouchers)`)); render();
    });
};
ACT.runPay = async el => {
  const r = runOf(el.dataset.m); if (!r) return; const ids = (r.txns || [r.txn]).filter(id => S.txns?.[id] && S.txns[id].st !== 'approved');
  if (!(await askYesNo(L(`اعتماد وصرف رواتب ${ymLabel(r.ym)} بإجمالي ${N(r.total)}؟ (${ids.length} سند)`, 'Approve and pay?')))) return;
  let ok = 0; for (const id of ids) if (await approveRec('txns', id)) ok++;
  toast(ok === ids.length ? L('اتعتمد واتصرف ✓ — القسايم اتنشرت', 'Approved & paid ✓') : L(`اتعتمد ${ok} من ${ids.length}`, `${ok}/${ids.length} approved`));
};
{ const base = hrPublish; hrPublish = async rid => { const r = get('payruns', rid); if (!r) return; const ids = (r.txns || [r.txn]).filter(Boolean); if (ids.some(id => S.txns?.[id] && S.txns[id].st !== 'approved')) return; return base(rid); }; }
/* ---------- settings: rates ---------- */
(function () {
  const base = VIEWS.hr.set;
  VIEWS.hr.set = function () {
    const Y = PAYS(), can = isHR() && CAN.write;
    return base.call(this) + `<div class="card"><h2>${L('معادلات المرتبات', 'Payroll formulas')}</h2><form id="paySet"><div class="fg">
      ${fld('absDiv', L('خصم الغياب: إجمالي الأجر ÷', 'Absence: total ÷'), Y.absDiv, 'number')}${fld('otDiv', L('الإضافي: إجمالي الأجر ÷', 'Overtime: total ÷'), Y.otDiv, 'number')}${fld('otRate', L('معامل الإضافي', 'Overtime factor'), Y.otRate, 'number')}
      ${fld('empIns', L('حصة الموظف في التأمينات %', 'Employee insurance %'), Y.empIns, 'number')}${fld('coIns', L('حصة الشركة %', 'Company insurance %'), Y.coIns, 'number')}${fld('taxEx', L('الحد السنوي للإعفاء الشخصي', 'Annual personal exemption'), Y.taxEx, 'number')}
      ${fld('hqPid', L('مركز تكلفة كراون (الأساسي)', 'Crown cost centre (basic)'), opt(list('projects').map(p => [p.id, p.id + (p.name && p.name !== p.id ? ' · ' + p.name : '')]), Y.hqPid), 'select')}</div>
      <div class="bar"><span class="grow"></span><button class="btn pri" type="button" data-act="paySetSave" ${can ? '' : 'disabled'}>${L('حفظ', 'Save')}</button></div></form></div>`;
  };
})();
ACT.paySetSave = async () => { const o = readForm(document.getElementById('paySet')), pay = {}; for (const k of Object.keys(PAY0)) pay[k] = k === 'hqPid' ? o[k] : +o[k]; const cur = S.settings?.hr; const { id: _i, by: _b, at: _a, ...keep } = cur || {}; if (await save('settings', 'hr', { ...HR0, ...keep, pay }, 'hr-policy')) toast(L('اتحفظ ✓', 'Saved ✓')); };
/* ---------- import the salary sheet as is ---------- */
if (typeof TYPES !== 'undefined') {
  TYPES.payroll = { ar: 'شيت المرتبات (الموظفين + مدخلات الشهر)', en: 'Salary sheet', fields: [
    F('code', 'كود البصمة', 'Fingerprint no.', ['كود البصمه', 'رقم البصمه'], 'text'), F('fpName', 'اسم البصمة', 'Name on device', ['اسم البصمه'], 'text'),
    F('ecode', 'كود الموظف', 'Employee code', ['كود الموظف', 'رقم الموظف'], 'text'), F('name', 'اسم الموظف', 'Employee name', ['اسم الموظف', 'الاسم'], 'text', 1),
    F('nid', 'الرقم القومي (ID)', 'National ID', ['id', 'الرقم القومي'], 'text'), F('bank', 'حساب البنك', 'Bank', ['حساب البنك', 'البنك'], 'text'), F('bankAcc', 'رقم الحساب', 'Account no.', ['رقم الحساب'], 'text'),
    F('insNo', 'الرقم التأميني', 'Insurance no.', ['الرقم التاميني'], 'text'), F('basic', 'الراتب الأساسي (بنك)', 'Basic (bank)', ['الراتب الاساسي بنك', 'الراتب الاساسي'], 'num'),
    F('varPay', 'الراتب المتغير (نقدي)', 'Variable (cash)', ['الراتب المتغير نقدي', 'الراتب المتغير'], 'num'), F('total', 'إجمالي الأجر', 'Total', ['اجمالي الاجر'], 'num'),
    F('abs', 'أيام الغياب', 'Absent days', ['ايام الغياب'], 'num'), F('pen2', 'جزاءات أخرى', 'Other penalties', ['جزاءات اخرى', 'جزاءات اخري'], 'num'), F('allowM', 'البدلات', 'Allowances', ['البدلات'], 'num'),
    F('oth', 'ساعات الإضافي', 'Overtime hours', ['ساعات الاضافي'], 'num'), F('insWage', 'الأجر التأميني', 'Insured wage', ['الاجر التاميني'], 'num'), F('health', 'التأمين الصحي', 'Health insurance', ['التامين الصحي'], 'num'),
    F('vpid', 'مشروع المتغير (اختياري)', 'Variable project', ['المشروع', 'مشروع المتغير'], 'text')] };
  BUILD.payroll = (rows, ctx, errs) => {
    const ym = Q.payImpM || Q.hrM || ymNow(), es = list('employees');
    if (runOf(ym)?.st === 'paid') { errs.push([0, L(`مسير ${ymLabel(ym)} اتصرف خلاص`, 'Month already paid')]); return; }
    const find = (code, ec, name) => es.find(e => code && String(e.code || '') === code) || es.find(e => ec && String(e.ecode || '') === ec) || es.find(e => name && nS(e.name) === nS(name));
    const seen = new Set();
    rows.forEach(({ n, r }) => {
      const name = String(val(r, 'name') || '').trim(); if (!name || /اجمال/.test(normA(name))) return;
      const code = String(val(r, 'code') || '').trim(), ec = String(val(r, 'ecode') || '').trim(), ex = find(code, ec, name), id = ex?.id || uid('em');
      if (seen.has(id)) return errs.push([n, L(`«${name}» متكرر في الشيت — اتاخد أول صف بس`, 'Duplicate row')]); seen.add(id);
      const num = k => { const v = pNum(val(r, k)); return v == null ? undefined : v; }, txt = k => String(val(r, k) ?? '').trim();
      let basic = num('basic') || 0, vr = num('varPay') || 0; const tot = num('total') || 0; if (!basic && !vr && tot) vr = tot;
      const vp = txt('vpid'), vpid = vp ? (list('projects').find(p => normA(p.id) === normA(vp) || normA(p.name) === normA(vp))?.id || '') : (ex?.vpid || '');
      const { id: _i, by: _b, at: _a, ...cur } = ex || { active: true };
      const d = { ...cur, name, code: code || cur.code || '', ecode: ec || cur.ecode || '', fpName: txt('fpName') || cur.fpName || '', nid: txt('nid') || cur.nid || '', bank: txt('bank') || cur.bank || '', bankAcc: txt('bankAcc') || cur.bankAcc || '', insNo: txt('insNo') || cur.insNo || '', basic, varPay: vr, insWage: num('insWage') || 0, health: num('health') || 0, vpid, active: cur.active !== false };
      ctx.ops.push({ c: 'employees', id, data: d });
      const I = { emp: id, ym, type: 'in' }; for (const k of ['abs', 'oth', 'pen2', 'allowM']) { const v = num(k); if (v != null && v !== 0) I[k] = v; }
      ctx.ops.push({ c: 'hrx', id: `in|${id}|${ym}`, data: I });
    });
  };
  const _pc = previewCols, _pr = previewRow;
  previewCols = t => t === 'payroll' ? [{ h: L('الكود', 'Code') }, { h: L('الاسم', 'Name') }, { h: L('أساسي (بنك)', 'Basic'), n: 1 }, { h: L('متغير (نقدي)', 'Variable'), n: 1 }, { h: L('غياب', 'Abs.'), n: 1 }, { h: L('إضافي س', 'OT h'), n: 1 }, { h: L('أجر تأميني', 'Insured'), n: 1 }] : _pc(t);
  previewRow = (t, o, ctx) => { if (t !== 'payroll') return _pr(t, o, ctx); const d = o.data; if (o.c === 'hrx') return ''; const I = ctx.ops.find(x => x.c === 'hrx' && x.data.emp === o.id)?.data || {}; return `<tr>${td(esc(d.ecode || d.code))}${td(esc(d.name))}${td(M(d.basic), 1)}${td(M(d.varPay), 1)}${td(N(I.abs || 0), 1)}${td(N(I.oth || 0), 1)}${td(M(d.insWage), 1)}</tr>`; };
  const _imp = ACT.hrImp; ACT.hrImp = el => { if (el.dataset.k === 'payroll') Q.payImpM = el.dataset.m || Q.hrM || ymNow(); return _imp(el); };
}
