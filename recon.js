'use strict';
/* ================= RECONCILIATION WITH THE EXCEL SOURCE + DATA-QUALITY CHECKS ================= */
let RECON = null;
const loadRecon = () => RECON || (window.CLEAN ? (RECON = { failed: true }, setTimeout(schedule), RECON) : fetch('crown-recon.json').then(r => r.json()).then(j => { RECON = j; schedule(); return j; }).catch(() => { RECON = { failed: true }; schedule(); return RECON; }));
const nK = s => normA(String(s || ''));
function reconRows() {
  const E = RECON, imp = list('txns').filter(t => t.imp), cs = list('contracts'), inst = cs.flatMap(c => c.inst || []);
  const accName = id => get('accounts', id)?.name || id || '—', projName = id => { const p = get('projects', id); return p ? (/^مشروع /.test(p.name) ? p.id : p.name) : id || ''; };
  const sumIn = a => sum(a.filter(t => t.dir === 'in'), t => t.amount), sumOut = a => sum(a.filter(t => t.dir === 'out'), t => t.amount);
  const head = [
    [L('الحسابات (خزائن وبنوك)', 'Accounts'), E.counts.accounts, list('accounts').length],
    [L('الموردون والمقاولون', 'Vendors'), E.counts.vendors, list('vendors').length],
    [L('الوحدات', 'Units'), E.counts.units, list('units').length],
    [L('العملاء', 'Customers'), E.counts.customers, list('customers').length],
    [L('عقود العملاء', 'Contracts'), E.counts.contracts, cs.length],
    [L('الأقساط (عدد)', 'Instalments (count)'), E.counts.inst, inst.length],
    [L('الأقساط المحصلة (مبلغ)', 'Instalments collected'), E.sum.instPaid, sum(inst.filter(i => i.s === 'paid'), i => i.a), 1],
    [L('الأقساط غير المحصلة (مبلغ)', 'Instalments outstanding'), E.sum.instDue, sum(inst.filter(i => i.s !== 'paid'), i => i.a), 1],
    [L('سندات القبض والصرف (عدد)', 'Vouchers (count)'), E.counts.txns, imp.length],
    [L('إجمالي المقبوضات', 'Total received'), E.sum.in, sumIn(imp), 1],
    [L('إجمالي المدفوعات', 'Total paid'), E.sum.out, sumOut(imp), 1]];
  const grp = (exp, keyf) => { const act = {}; imp.forEach(t => { const k = keyf(t); const a = act[nK(k)] = act[nK(k)] || { k, n: 0, i: 0, o: 0 }; a.n++; a[t.dir === 'in' ? 'i' : 'o'] += +t.amount || 0; });
    const keys = new Map(); Object.keys(exp).forEach(k => keys.set(nK(k), k)); Object.values(act).forEach(a => { if (!keys.has(nK(a.k))) keys.set(nK(a.k), a.k); });
    return [...keys].map(([nk, k]) => { const e = exp[k] || [0, 0, 0], a = act[nk] || { n: 0, i: 0, o: 0 }; return { k, e, a: [a.n, a.i, a.o], ok: e[0] === a.n && Math.abs(e[1] - a.i) < 1 && Math.abs(e[2] - a.o) < 1 }; }).sort((x, y) => x.ok - y.ok || x.k.localeCompare(y.k)); };
  return { head, acc: grp(E.acc, t => accName(t.acc)), proj: grp(E.proj, t => projName(t.pid)), cat: grp(Object.fromEntries(Object.entries(E.cat).map(([k, v]) => [cat(k), v])), t => cat(t.cat)) };
}
const QC_FIX = [];
function qualityChecks() {
  QC_FIX.length = 0;
  const tx = list('txns'), out = [], add = (sev, title, n, hint, amt, fix) => out.push({ sev, title, n, hint, amt, fix });
  const sus = list('accounts').filter(a => /تسويه|تسوية|غير محدد/.test(a.name));
  sus.forEach(a => { const b = accBal(a); const n = tx.filter(t => t.acc === a.id).length; if (n) add('bad', L(`حساب «${a.name}» فيه حركات قديمة بدون وسيلة سداد`, `Suspense account ${a.name}`), n, L('وزّع رصيده على الخزنة أو البنك الصح بسند تحويل، ثم يجب أن يصبح صفراً', 'Transfer to the right cash box / bank'), b); });
  const neg = list('accounts').filter(a => !sus.includes(a) && accBal(a) < -1); neg.forEach(a => add('bad', L(`رصيد «${a.name}» بالسالب`, `${a.name} is negative`), 1, L('خزنة أو بنك لا يمكن أن يكون رصيده سالباً: ناقص رصيد افتتاحي أو حركة متسجلة على حساب غلط', 'Opening balance missing or postings on the wrong account'), accBal(a), { k: 'go', to: '#finance/acc' }));
  const noP = tx.filter(t => !t.pid || !get('projects', t.pid)); if (noP.length) add('bad', L('سندات مش مربوطة بمشروع موجود', 'Vouchers not linked to an existing project'), noP.length, `${L('كل مصروف وإيراد لازم يتربط بمشروعه', 'Every income and expense must sit on its project')} <button class="btn sm pri" data-act="linkProj">${L('ربط الآن', 'Link now')}</button>`, sum(noP, t => t.amount), { k: 'tx', ids: noP.map(t => t.id) }); if (noP.length) out[out.length - 1].raw = 1;
  const noA = tx.filter(t => !t.acc || !get('accounts', t.acc)); if (noA.length) add('bad', L('سندات على حساب غير موجود', 'Vouchers on a missing account'), noA.length, L('اختر الخزنة / البنك', 'Choose the account'), sum(noA, t => t.amount), { k: 'tx', ids: noA.map(t => t.id) });
  const noSub = tx.filter(t => !t.sub && t.cat !== 'partners'); if (noSub.length) add('warn', L('سندات بدون بند فرعي', 'Vouchers without sub-item'), noSub.length, L('البند الفرعي هو اللي بيحدد الحساب في الشجرة', 'The sub-item sets the ledger account'), sum(noSub, t => t.amount), { k: 'tx', ids: noSub.map(t => t.id) });
  const tiny = tx.filter(t => +t.amount > 0 && +t.amount <= 1); if (tiny.length) add('bad', L('سندات بمبلغ 1 جنيه أو أقل (غالباً استيراد غلط)', 'Vouchers of 1 EGP or less'), tiny.length, L('راجعها واحذفها لو مش حقيقية', 'Review and delete if not real'), sum(tiny, t => t.amount), { k: 'tx', ids: tiny.map(t => t.id) });
  const dd = by(tx.filter(t => t.doc), t => t.doc); const dup = Object.values(dd).filter(a => a.length > 1); if (dup.length) add('warn', L('أرقام مستندات مكررة', 'Duplicate document numbers'), dup.length, L('كل مستند له رقم واحد', 'One number per document'), null, { k: 'tx', ids: dup.flat().map(t => t.id) });
  const drafts = tx.filter(t => t.st !== 'approved'); if (drafts.length) add('warn', L('سندات لسه مسودة (مش داخلة في التقارير المعتمدة)', 'Draft vouchers'), drafts.length, L('راجعها واعتمدها من الخزينة', 'Review and approve them'), sum(drafts, t => t.amount), { k: 'tx', ids: drafts.map(t => t.id) });
  list('projects').filter(p => p.sector !== 'hq').forEach(p => { const s = sum(p.shares || [], x => x.pct); if (s && Math.abs(s - 100) > .01) add('bad', L(`نسب شركاء ${p.id} مجموعها ${P(s)}`, `${p.id} shares total ${P(s)}`), 1, L('لازم المجموع = 100%', 'Must total 100%')); });
  const noSh = list('projects').filter(p => p.sector === 'res' && !(p.shares || []).length && tx.some(t => t.pid === p.id)); if (noSh.length) add('warn', L('مشروعات بحركات ومفيش لها نسب شركاء', 'Projects with activity but no partner shares'), noSh.length, noSh.map(p => p.id).join('، '), null, { k: 'go', to: '#finance/partners' });
  const canc = list('contracts').filter(c => c.status !== 'cancelled' && /ملغي|لاغي/.test(get('customers', c.cust)?.name || '')); if (canc.length) add('warn', L('عقود عملاء مكتوب عليهم (ملغي) ولسه شغالة', 'Cancelled-looking contracts still active'), canc.length, L('افتح العقد وغيّر حالته لملغي', 'Open and cancel the contract') + (CAN.owner ? ` <button class="btn sm pri" data-act="bulkCancel">${L('اعتبرهم ملغيين', 'Cancel all')}</button>` : ''), null, { k: 'ct', ids: canc.map(c => c.id) }); if (canc.length) out[out.length - 1].raw = 1;
  const orphan = list('contracts').filter(c => !get('units', c.unit) || !get('customers', c.cust)); if (orphan.length) add('bad', L('عقود مرتبطة بوحدة أو عميل محذوف', 'Contracts linked to a deleted unit or customer'), orphan.length, L('اربطها من جديد أو احذفها', 'Relink or delete'), null, { k: 'ct', ids: orphan.map(c => c.id) });
  if (typeof dupUnitCount === 'function') { const du = dupUnitCount(); if (du) add('bad', L('وحدات متسجلة مرتين (نفس المشروع ونفس الرقم)', 'Units entered twice'), du, L('ادمجها: العقود بتتنقل للوحدة الأصلية والنسخة بتتشال', 'Merge them into the original unit'), null, { k: 'du' }); }
  if (typeof salesGaps === 'function') { const g = salesGaps('').out; if (g.length) add('bad', L('أقساط متعلّمة «مدفوعة» في العقود ومالهاش سندات تحصيل', 'Paid instalments without receipts'), g.length, L('مش ظاهرة في «تم التحصيل» ولا الخزائن — اعمل لها سندات قبض', 'Create their receipts'), sum(g, x => +x.i.a), { k: 'gen' }); }
  const late = list('contracts').filter(c => c.status !== 'cancelled').flatMap(c => (c.inst || []).filter(i => i.s !== 'paid' && i.d < TODAY)); if (late.length) add('warn', L('أقساط متأخرة', 'Overdue instalments'), late.length, L('تابعها من المبيعات ← التحصيل', 'Follow up in Sales'), sum(late, i => i.a), { k: 'go', to: '#sales/late' });
  const names = by(list('partners'), p => nK(p.name).replace(/\s/g, '')); const dupP = Object.values(names).filter(a => a.length > 1); if (dupP.length) add('bad', L('شركاء مكررين بنفس الاسم', 'Duplicate partners'), dupP.length, dupP.map(a => a[0].name).join('، '));
  const cn = by(list('customers'), c => nK(c.name).replace(/\s/g, '')); const dupC = Object.values(cn).filter(a => a.length > 1); if (dupC.length) add('warn', L('عملاء مكررين بنفس الاسم', 'Duplicate customers'), dupC.length, dupC.slice(0, 6).map(a => a[0].name).join('، '), null, { k: 'cu', groups: dupC.map(a => a.map(c => c.id)) });
  return out.sort((a, b) => (a.sev === 'bad' ? 0 : 1) - (b.sev === 'bad' ? 0 : 1));
}
VIEWS.recon = {
  t: ['مطابقة البيانات <b>مع Excel</b>', 'Reconcile <b>with Excel</b>'],
  render() {
    if (!RECON) { loadRecon(); return `<p class="note">${L('جاري تحميل أرقام ملف Excel…', 'Loading the Excel figures…')}</p>`; }
    if (RECON.failed) { const q = qualityChecks(); return `<p class="note">${L('مفيش ملف Excel مرجعي للمقارنة في النسخة دي — الشاشة بتعرض مراجعة جودة البيانات بس.', 'No reference Excel file here — data checks only.')}</p>
      <div class="card"><h2>${L('ملاحظات قبل الإقفال', 'Issues before sign-off')}</h2><p class="sub">${L('بتتحسب لحظياً من البيانات اللي في النظام.', 'Computed live from the data in the system.')}</p>
      ${q.length ? table([{ h: '' }, { h: L('الملاحظة', 'Issue') }, { h: L('العدد', 'Count'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('المطلوب', 'Action') }], q.map(x => `<tr>${td(`<span class="pill ${x.sev}">${x.sev === 'bad' ? L('حرج', 'Critical') : L('مراجعة', 'Review')}</span>`)}${td(esc(x.title))}${td(N(x.n), 1)}${td(x.amt != null ? M(x.amt) : '', 1)}${td((x.raw ? x.hint : esc(x.hint || '')) + (x.fix ? ` <button class="btn sm" data-act="qcFix" data-i="${QC_FIX.push(x.fix) - 1}">${L('عرض وإصلاح', 'View & fix')}</button>` : ''))}</tr>`), '', 'stack') : empty(L('لا توجد ملاحظات', 'No issues'))}</div>`; }
    const r = reconRows(), q = qualityChecks();
    const okAll = r.head.every(([, e, a]) => Math.abs(e - a) < 1) && r.acc.every(x => x.ok) && r.proj.every(x => x.ok);
    const row = ([l, e, a, money]) => { const d = a - e, ok = Math.abs(d) < 1; return `<tr>${td(l)}${td(money ? M(e) : N(e), 1)}${td(money ? M(a) : N(a), 1)}${td(ok ? '' : `<b class="${d < 0 ? 'bad' : ''}">${money ? M(d) : N(d)}</b>`, 1)}${td(ok ? `<span class="pill ok">✓</span>` : `<span class="pill bad">✗</span>`)}</tr>`; };
    const grpT = (title, arr) => `<details class="card" ${arr.some(x => !x.ok) ? 'open' : ''}><summary><h2 style="display:inline">${title}</h2> <span class="pill ${arr.every(x => x.ok) ? 'ok' : 'bad'}">${arr.filter(x => x.ok).length} / ${arr.length}</span></summary>
      ${table([{ h: '' }, { h: L('عدد Excel', 'Excel n'), n: 1 }, { h: L('عدد النظام', 'ERP n'), n: 1 }, { h: L('قبض Excel', 'Excel in'), n: 1 }, { h: L('قبض النظام', 'ERP in'), n: 1 }, { h: L('صرف Excel', 'Excel out'), n: 1 }, { h: L('صرف النظام', 'ERP out'), n: 1 }, { h: '' }],
        arr.map(x => `<tr class="${x.ok ? '' : 'over'}">${td(esc(x.k))}${td(N(x.e[0]), 1)}${td(N(x.a[0]), 1)}${td(M(x.e[1]), 1)}${td(M(x.a[1]), 1)}${td(M(x.e[2]), 1)}${td(M(x.a[2]), 1)}${td(x.ok ? '✓' : '✗')}</tr>`), '', 'stack')}</details>`;
    return `<div class="kpis">${kpi(L('المطابقة مع Excel', 'Match with Excel'), okAll ? L('مطابق ✓', 'Matched ✓') : L('فيه فروق', 'Differences'), L('ملف Crown_ERP_Import.xlsx', 'Crown_ERP_Import.xlsx'), true)}${kpi(L('ملاحظات حرجة', 'Critical issues'), N(q.filter(x => x.sev === 'bad').length))}${kpi(L('ملاحظات للمراجعة', 'To review'), N(q.filter(x => x.sev !== 'bad').length))}</div>
      <div class="card"><h2>${L('ملاحظات قبل الإقفال', 'Issues before sign-off')}</h2><p class="sub">${L('بتتحسب لحظياً من البيانات اللي في النظام.', 'Computed live from the data in the system.')}</p>
      ${q.length ? table([{ h: '' }, { h: L('الملاحظة', 'Issue') }, { h: L('العدد', 'Count'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('المطلوب', 'Action') }], q.map(x => `<tr>${td(`<span class="pill ${x.sev}">${x.sev === 'bad' ? L('حرج', 'Critical') : L('مراجعة', 'Review')}</span>`)}${td(esc(x.title))}${td(N(x.n), 1)}${td(x.amt != null ? M(x.amt) : '', 1)}${td((x.raw ? x.hint : esc(x.hint || '')) + (x.fix ? ` <button class="btn sm" data-act="qcFix" data-i="${QC_FIX.push(x.fix) - 1}">${L('عرض وإصلاح', 'View & fix')}</button>` : ''))}</tr>`), '', 'stack') : empty(L('لا توجد ملاحظات', 'No issues'))}</div>
      <div class="card"><h2>${L('الإجماليات', 'Totals')}</h2>${table([{ h: '' }, { h: 'Excel', n: 1 }, { h: L('النظام', 'ERP'), n: 1 }, { h: L('الفرق', 'Difference'), n: 1 }, { h: '' }], r.head.map(row), '', 'stack')}
      <p class="note">${L('السندات المقارنة هي اللي اتسجلت بالاستيراد بس؛ السندات اللي بتدخلها بإيدك بعد كده مش بتدخل في المطابقة.', 'Only imported vouchers are compared; vouchers entered by hand later are excluded.')}</p></div>
      ${grpT(L('حسب الخزينة / البنك', 'By account'), r.acc)}${grpT(L('حسب المشروع', 'By project'), r.proj)}${grpT(L('حسب البند الرئيسي', 'By main item'), r.cat)}`;
  }
};
/* ---------- link vouchers to their project ---------- */
function unlinked() { return list('txns').filter(t => t.cat !== 'xfer' && t.cat !== 'ico' && (!t.pid || !get('projects', t.pid))); }
function guessProj(t) {
  const txt = `${t.note || ''} ${t.party || ''} ${t.sub || ''}`.toUpperCase(), ps = list('projects');
  const hit = ps.filter(p => p.id && p.id.length >= 2 && new RegExp(`(^|[^A-Z0-9])${p.id.replace(/[^A-Z0-9]/gi, '')}([^0-9]|$)`).test(txt.replace(/[-_ ]/g, ' ').replace(/\s+/g, ' ').replace(/ /g, ''))).sort((a, b) => b.id.length - a.id.length)[0];
  if (hit) return hit.id;
  if (['admin', 'salesExp', 'other'].includes(t.cat)) return ps.find(p => p.sector === 'hq')?.id || '';
  return '';
}
ACT.linkProj = () => {
  const rows = unlinked().sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 300);
  if (!rows.length) return toast(L('كل السندات مربوطة بمشروع ✓', 'Every voucher has a project ✓'));
  modal(L('ربط السندات بالمشروعات', 'Link vouchers to projects'), `<p class="sub">${L('النظام اقترح المشروع من البيان أو اسم الجهة؛ المصروفات الإدارية بتروح لمركز تكلفة الشركة. راجع وعدّل قبل الحفظ.', 'Suggested from the note / party; admin costs go to the company cost centre. Review before saving.')}</p>
    ${table([{ h: L('التاريخ', 'Date') }, { h: L('المستند', 'Doc') }, { h: L('البند', 'Item') }, { h: L('البيان', 'Detail') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('المشروع', 'Project') }],
      rows.map(t => `<tr>${td(D(t.date))}${td(esc(t.doc || ''))}${td(cat(t.cat))}${td(`<span class="sub">${esc(String(t.note || t.party || '').split(' | ')[0].slice(0, 70))}</span>`)}${td(M(t.amount), 1)}${td(`<select data-tx="${esc(t.id)}" style="min-width:150px"><option value="">—</option>${projOpts(guessProj(t))}</select>`)}</tr>`), '', 'stack')}
    ${unlinked().length > 300 ? `<p class="note">${L('ظاهر أكبر 300 سند؛ بعد الحفظ افتحها تاني للباقي.', 'Showing the 300 largest; reopen for the rest.')}</p>` : ''}`,
    `<button class="btn pri" data-ok>${L('حفظ الربط', 'Save links')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const ch = [...f.querySelectorAll('[data-tx]')].filter(s => s.value); if (!ch.length) return toast(L('اختار مشروع لسند واحد على الأقل', 'Pick a project for at least one voucher'));
      const btn = f.querySelector('[data-ok]'); btn.disabled = true; let n = 0;
      for (const s of ch) { const t = get('txns', s.dataset.tx); if (!t) continue; const { id, ...d } = t; if (await save('txns', id, { ...d, pid: s.value }, 'link-project')) n++; btn.textContent = `${n} / ${ch.length}`; }
      toast(L(`تم ربط ${n} سند`, `${n} vouchers linked`)); dlg().close();
    });
};
/* ---------- «عرض وإصلاح»: open the records behind a data-check row and fix them one by one ---------- */
ACT.qcFix = el => {
  const f = QC_FIX[+el.dataset.i]; if (!f) return;
  if (f.k === 'go') { location.hash = f.to; return; }
  if (f.k === 'gen') return ACT.genSalesTx();
  if (f.k === 'du') return ACT.dedupeUnits();
  const own = isMgr();
  if (f.k === 'tx') {
    const ts = f.ids.map(id => get('txns', id)).filter(Boolean).sort((a, b) => (b.amount || 0) - (a.amount || 0)).slice(0, 300);
    const acts = t => [`<button class="btn sm ghost" data-act="viewTx" data-id="${esc(t.id)}">${L('عرض', 'View')}</button>`,
      typeof canEditTx === 'function' && canEditTx(t) ? `<button class="btn sm pri" data-act="editTx" data-id="${esc(t.id)}">${L('تعديل', 'Edit')}</button>` : CAN.owner ? `<button class="btn sm pri" data-act="fixTx" data-id="${esc(t.id)}">${L('تصحيح التصنيف', 'Fix classification')}</button>` : '',
      t.st !== 'approved' && own && typeof canFin === 'function' && canFin() ? `<button class="btn sm" data-act="qcApprove" data-id="${esc(t.id)}">${L('اعتماد', 'Approve')}</button>` : '',
      own && t.st !== 'approved' && !t.imp ? `<button class="btn sm ghost" data-act="del" data-c="txns" data-id="${esc(t.id)}">${L('حذف', 'Delete')}</button>` : ''].join(' ');
    return modal(L('السندات اللي محتاجة مراجعة', 'Vouchers to review'), `<p class="sub">${L('«تعديل» للسند اللي لسه ما اتعتمدش. «تصحيح التصنيف» للسندات المستوردة أو المعتمدة: بيغيّر المشروع والبند والطرف والبيان بس، من غير ما يغيّر المبلغ أو الخزينة أو التاريخ، وبيتسجل باسمك.', 'Edit drafts; fix classification of imported / approved vouchers.')}</p>
      ${table([{ h: L('التاريخ', 'Date') }, { h: L('رقم', 'No.') }, { h: L('البند', 'Item') }, { h: L('المشروع', 'Project') }, { h: L('الطرف / البيان', 'Party / note') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الحالة', 'Status') }, { h: '' }],
        ts.map(t => `<tr>${td(D(t.date))}${td(esc(t.sn || t.doc || ''))}${td(`${cat(t.cat)}${t.sub ? ' · ' + esc(t.sub) : ` · <b class="bad">${L('بدون بند فرعي', 'no sub-item')}</b>`}`)}${td(t.pid && get('projects', t.pid) ? esc(t.pid) : `<b class="bad">${esc(t.pid || L('بدون مشروع', 'none'))}</b>`)}${td(`<span class="sub">${esc(String(t.party || t.note || '').slice(0, 60))}</span>`)}${td(M(t.amount), 1)}${td(t.st === 'approved' ? L('معتمد', 'Approved') : t.imp ? L('مستورد — مسودة', 'Imported draft') : L('مسودة', 'Draft'))}${td(acts(t))}</tr>`), '', 'stack')}`, '');
  }
  if (f.k === 'ct') {
    const cs = f.ids.map(id => get('contracts', id)).filter(Boolean);
    return modal(L('العقود اللي محتاجة مراجعة', 'Contracts to review'), `<p class="sub">${L('«فتح» يوريك العقد وأقساطه. «فسخ / تنازل» بيقفل العقد ويرجّع الوحدة متاحة أو ينقلها لعميل تاني.', 'Open, or cancel / transfer.')}</p>
      ${table([{ h: L('العقد', 'Contract') }, { h: L('العميل', 'Customer') }, { h: L('الوحدة', 'Unit') }, { h: L('القيمة', 'Value'), n: 1 }, { h: '' }],
        cs.map(c => { const u = get('units', c.unit), cu = get('customers', c.cust); return `<tr>${td(esc(c.doc || c.id))}${td(cu ? esc(cu.name) : `<b class="bad">${L('عميل محذوف', 'deleted')}</b>`)}${td(u ? `${esc(u.pid)} · ${esc(u.code)}` : `<b class="bad">${L('وحدة محذوفة', 'deleted')}</b>`)}${td(M(c.price), 1)}${td(`<button class="btn sm" data-act="qcOpenK" data-id="${esc(c.id)}">${L('فتح', 'Open')}</button> ${CAN.write ? `<button class="btn sm pri" data-act="qcCancelK" data-id="${esc(c.id)}">${L('فسخ / تنازل', 'Cancel / transfer')}</button>` : ''}`)}</tr>`; }), '', 'stack')}`, '');
  }
  if (f.k === 'cu') {
    const refs = id => list('contracts').filter(c => c.cust === id).length + list('units').filter(u => u.resBy === id).length;
    return modal(L('عملاء مكررين', 'Duplicate customers'), `<p class="sub">${L('في كل مجموعة اختار السجل اللي هيفضل واضغط «دمج الباقي فيه»: العقود والحجوزات بتتنقل له والسجلات المكررة بتتمسح. لو الاسمين لشخصين مختلفين سيبهم.', 'Pick the record to keep and merge the others into it.')}</p>
      ${f.groups.map(g => `<div class="card">${table([{ h: L('الاسم', 'Name') }, { h: L('موبايل', 'Mobile') }, { h: L('عقود / حجوزات', 'Contracts / holds'), n: 1 }, { h: '' }], g.map(id => get('customers', id)).filter(Boolean).map(c => `<tr>${td(esc(c.name))}${td(esc(c.phone || ''))}${td(N(refs(c.id)), 1)}${td(own ? `<button class="btn sm pri" data-act="qcMerge" data-keep="${esc(c.id)}" data-all="${esc(g.join(','))}">${L('دمج الباقي فيه', 'Merge others into this')}</button>` : '')}</tr>`), '', 'stack')}</div>`).join('')}`, '');
  }
};
ACT.qcOpenK = el => { dlg().close(); openContract(el.dataset.id); };
ACT.qcCancelK = el => { dlg().close(); cancelContract(el.dataset.id); };
ACT.qcApprove = async el => { if (await approveRec('txns', el.dataset.id)) { toast(L('اتعتمد ✓', 'Approved ✓')); el.closest('tr')?.remove(); } };
ACT.qcMerge = async el => {
  const keep = el.dataset.keep, drop = el.dataset.all.split(',').filter(id => id && id !== keep);
  if (!(await askYesNo(L(`دمج ${drop.length} سجل في «${get('customers', keep)?.name}»؟ العقود والحجوزات هتتنقل والمكرر هيتمسح.`, 'Merge?')))) return;
  for (const id of drop) {
    for (const c of list('contracts').filter(c => c.cust === id)) { const { id: cid, by, at, ...d } = c; await save('contracts', cid, { ...d, cust: keep }, 'merge-customer'); }
    for (const u of list('units').filter(u => u.resBy === id)) { const { id: uid0, by, at, ...d } = u; await save('units', uid0, { ...d, resBy: keep }, 'merge-customer'); }
    for (const t of list('txns').filter(t => t.cust === id)) { const { id: tid, by, at, ...d } = t; await save0('txns', tid, { ...d, cust: keep }, 'merge-customer'); }
    await remove('customers', id);
  }
  dlg().close(); toast(L('اتدمجوا ✓', 'Merged ✓')); render();
};
// owner: fix project / item / party / note of an imported or approved voucher without touching money
ACT.fixTx = el => {
  const t = get('txns', el.dataset.id); if (!t || !CAN.owner) return toast(L('التصحيح ده للمالك بس', 'Owner only'));
  modal(`${L('تصحيح تصنيف السند', 'Fix voucher classification')} ${esc(t.sn || t.doc || '')}`, `<p class="sub">${L('المبلغ', 'Amount')} <b>${M(t.amount)}</b> · ${D(t.date)} · ${esc(get('accounts', t.acc)?.name || t.acc || '')} — ${L('دول مش بيتغيروا هنا.', 'not changed here.')}</p><div class="fg">
    ${fld('pid', L('المشروع', 'Project'), opt([['', L('— اختر المشروع —', '— project —')]]) + projOpts(get('projects', t.pid) ? t.pid : ''), 'select')}
    ${fld('cat', L('البند الرئيسي', 'Main item'), opt(Object.entries(CATS).filter(([k]) => !['xfer', 'ico'].includes(k)).map(([k, v]) => [k, L(v[0], v[1])]), t.cat), 'select')}
    ${fld('sub', L('البند الفرعي', 'Sub-item'), subOpts(t.cat, t.dir, t.sub), 'select')}${fld('party', L('الطرف', 'Party'), t.party || '')}${fld('doc', L('رقم المستند', 'Document no.'), t.doc || '')}${fld('note', L('البيان', 'Description'), t.note || '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      const c = f.querySelector('[name=cat]'), sb = f.querySelector('[name=sub]'); c.onchange = () => { sb.innerHTML = subOpts(c.value, t.dir, ''); };
      if (t.sub && !sb.querySelector(`option[value="${CSS.escape(t.sub)}"]`)) sb.insertAdjacentHTML('beforeend', `<option value="${esc(t.sub)}" selected>${esc(t.sub)}</option>`);
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), cur = get('txns', t.id), keys = ['pid', 'cat', 'sub', 'party', 'doc', 'note'], chg = keys.filter(k => String(o[k] ?? '') !== String(cur[k] ?? ''));
        if (!chg.length) return toast(L('مفيش تغيير', 'Nothing changed'));
        const { id, by, at, ...d } = cur, what = L('تصحيح تصنيف: ', 'Reclassified: ') + chg.map(k => ({ pid: L('المشروع', 'project'), cat: L('البند الرئيسي', 'item'), sub: L('البند الفرعي', 'sub-item'), party: L('الطرف', 'party'), doc: L('رقم المستند', 'doc no.'), note: L('البيان', 'note') })[k]).join('، ');
        if (await save0('txns', id, { ...d, ...Object.fromEntries(chg.map(k => [k, o[k]])), hist: [...(d.hist || []), { by: ME.id || '', at: new Date().toISOString(), what }] }, 'reclassify')) { dlg().close(); toast(L('اتصحح ✓', 'Fixed ✓')); render(); }
      };
    });
};
