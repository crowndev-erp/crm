'use strict';
/* ================= «فحص الحسابات»: looks through the real data for things that don't add up =================
   runs in the owner's browser on demand; nothing is changed — each finding says what is wrong and where to look */
const CHK = { res: null, at: '' };
const chkTx = () => PTX();
const chkNorm = s => String(s || '').replace(/\s+/g, ' ').trim();
const chkAcc = id => S.accounts?.[id]?.name || id || '—';
function chkRun() {
  const R = [], tx = chkTx(), all = list('txns'), add = (id, sev, t, why, cols, rows, amt) => R.push({ id, sev, t, why, cols, rows, n: rows.length, amt: amt ?? null });
  const txRow = t => [D(t.date), esc(t.doc || t.id), esc(chkAcc(t.acc)), (CATS[t.cat] ? lab(CATS, t.cat) : esc(t.cat || '')), esc(t.party || ''), M(egp(t))];
  const txCols = [L('التاريخ', 'Date'), L('المستند', 'Doc'), L('الحساب', 'Account'), L('البند', 'Category'), L('الطرف', 'Party'), L('المبلغ', 'Amount')];

  // 1) boxes and banks below zero
  const neg = list('accounts').map(a => ({ a, b: accBal(a) })).filter(x => x.b < -1);
  add('neg', 'bad', L('خزائن / بنوك رصيدها بالسالب', 'Negative balances'), L('مفيش خزنة تصرف أكتر من اللي فيها — غالباً فيه تحصيل أو إيداع ماتسجلش، أو صرف اتسجل على الخزنة الغلط.', 'Usually a missing receipt or a payment on the wrong box.'),
    [L('الحساب', 'Account'), L('الرصيد', 'Balance')], neg.map(x => [esc(x.a.name), `<b class="num bad">${N(x.b)}</b>`]));

  // 2) transfers with one side only, or the two sides differ
  const xf = all.filter(t => t.cat === 'xfer' && !['rejected', 'cancelled'].includes(t.st)), bad2 = [];
  xf.forEach(t => { const p = t.pair && S.txns?.[t.pair]; if (t.dir !== 'out') return; if (!p) bad2.push([...txRow(t), L('الطرف التاني مش موجود', 'Other side missing')]); else if (posted(t) !== posted(p)) bad2.push([...txRow(t), L('طرف معتمد والتاني لأ', 'Only one side approved')]); else if (Math.abs(+t.amount - +p.amount) > 0.01 && !(t.cur || p.cur)) bad2.push([...txRow(t), L(`المبلغين مختلفين: ${N(t.amount)} / ${N(p.amount)}`, 'Amounts differ')]); });
  add('xfer', 'bad', L('تحويلات بين الخزائن ناقصة', 'Broken transfers'), L('التحويل لازم يبقى طرفين: خروج من خزنة ودخول في التانية بنفس المبلغ ونفس الحالة. غير كده رصيد خزنة منهم غلط.', 'A transfer must have both sides, same amount and status.'), [...txCols, L('المشكلة', 'Issue')], bad2);

  // 3) possible double entries
  const g = {}; tx.forEach(t => { if (t.cat === 'xfer') return; const k = [t.acc, t.dir, Math.round(+t.amount * 100), t.date, chkNorm(t.party || t.vendor || t.cust || t.partner)].join('|'); (g[k] = g[k] || []).push(t); });
  const dup = Object.values(g).filter(a => a.length > 1);
  add('dup', 'warn', L('حركات ممكن تكون متسجلة مرتين', 'Possible double entries'), L('نفس الخزنة ونفس اليوم ونفس المبلغ ونفس الطرف. ممكن تكون صح (دفعتين فعلاً)، بس راجعها.', 'Same box, day, amount and party — check them.'),
    [...txCols, L('مرات', 'Times'), L('النسخ (اضغط للمراجعة)', 'Copies (click to review)')], dup.map(a => [...txRow(a[0]), `<b>${a.length}</b>`, a.map(t => `<a href="#" class="drill" data-act="viewTx" data-dup="1" data-id="${esc(t.id)}">${esc(t.doc || t.id)}${t.pid ? ' · ' + esc(t.pid) : ''}${t.st !== 'approved' ? ' · ' + L('مسودة', 'draft') : ''}</a>`).join('<br>')]), sum(dup, a => (a.length - 1) * egp(a[0])));

  // 4) approved with a future date / no account / zero amount
  const odd = tx.filter(t => t.date > TODAY || !t.acc || !S.accounts?.[t.acc] || !(+t.amount > 0));
  add('odd', 'bad', L('حركات معتمدة فيها بيانات ناقصة', 'Approved entries with missing data'), L('تاريخ في المستقبل، أو من غير خزنة، أو خزنة اتمسحت، أو مبلغ صفر.', 'Future date, no/deleted account, or zero amount.'), txCols, odd.map(txRow));

  // 5) partner shares that don't add to 100%
  const sh = list('projects').filter(p => (p.shares || []).length).map(p => ({ p, s: sum(p.shares, x => +x.pct || 0) })).filter(x => Math.abs(x.s - 100) > 0.01);
  add('shares', 'warn', L('نسب شركاء مجموعها مش 100%', 'Partner shares not 100%'), L('نصيب كل شريك بيتحسب من نسبته؛ لو المجموع مش 100% فيه فلوس مش متوزعة أو متوزعة زيادة. لو الباقي حصة كراون يبقى سليم.', 'If the rest is Crown’s own share this is fine.'),
    [L('المشروع', 'Project'), L('مجموع النسب', 'Total %')], sh.map(x => [esc(x.p.id), `<b class="num">${P(x.s)}</b>`]));

  // 6) partner draws on a project the partner has no share in
  const pd = tx.filter(t => t.cat === 'partners' && (!t.partner || (t.pid && !(get('projects', t.pid)?.shares || []).some(s => s.partner === t.partner))));
  add('pdraw', 'warn', L('مسحوبات / إيداعات شريك على مشروع مش شريك فيه', 'Partner movements outside his projects'), L('الحركة دي مش هتدخل في كشف الشريك صح. غالباً المشروع أو الشريك متسجل غلط.', 'It will not reach his statement correctly.'),
    [...txCols, L('الشريك', 'Partner'), L('المشروع', 'Project')], pd.map(t => [...txRow(t), esc(t.partner ? pstName(t.partner) : L('— مش محدد —', '— none —')), esc(t.pid || '—')]), sum(pd, egp));

  // 7) customer receipts without a project or a customer
  const sn = tx.filter(t => t.cat === 'sales' && t.dir === 'in' && (!t.pid || !(t.cust || t.party)));
  add('sales', 'warn', L('تحصيلات من غير مشروع أو عميل', 'Receipts without project / customer'), L('مش هتظهر في تحصيلات المشروع ولا في نصيب الشركاء.', 'They miss project collections and partner shares.'), txCols, sn.map(txRow), sum(sn, egp));

  // 8) contracts: installments marked paid but the receipt behind them is missing / not approved
  const ci = [];
  list('contracts').filter(c => c.status !== 'cancelled').forEach(c => (c.inst || []).forEach(i => { if (i.s === 'paid' && i.tx && i.tx !== 'import' && !posted(S.txns?.[i.tx] || {})) ci.push([esc(get('customers', c.cust)?.name || c.custName || ''), esc(c.pid || ''), esc(get('units', c.unit)?.code || ''), D(i.d), M(+i.a || 0), S.txns?.[i.tx] ? L('السند مش معتمد', 'Receipt not approved') : L('السند اتمسح', 'Receipt deleted')]); }));
  add('inst', 'bad', L('أقساط متعلّمة «مدفوعة» وسندها مش موجود أو مش معتمد', 'Paid installments without an approved receipt'), L('العميل باين إنه دفع، والفلوس مش داخلة أي خزنة.', 'Shows as paid but no money reached a box.'),
    [L('العميل', 'Customer'), L('المشروع', 'Project'), L('الوحدة', 'Unit'), L('الاستحقاق', 'Due'), L('المبلغ', 'Amount'), L('المشكلة', 'Issue')], ci);

  // 9) contract price ≠ sum of its installments
  const cp = list('contracts').filter(c => c.status !== 'cancelled' && +c.price > 0).map(c => ({ c, s: sum((c.inst || []).filter(i => i.k !== 'maintenance' && i.k !== 'penalty'), i => +i.a || 0) })).filter(x => Math.abs(x.s - +x.c.price) > 1);
  add('price', 'warn', L('عقود سعرها مختلف عن مجموع أقساطها', 'Contract price ≠ installments'), L('المتبقي على العميل هيطلع غلط.', 'The customer balance will be wrong.'),
    [L('العميل', 'Customer'), L('المشروع', 'Project'), L('الوحدة', 'Unit'), L('سعر العقد', 'Price'), L('مجموع الأقساط', 'Installments'), L('الفرق', 'Diff')],
    cp.map(x => [esc(get('customers', x.c.cust)?.name || x.c.custName || ''), esc(x.c.pid || ''), esc(get('units', x.c.unit)?.code || ''), M(+x.c.price), M(x.s), `<b class="num bad">${N(x.s - +x.c.price)}</b>`]));

  // 10) vendors paid more than their approved certificates
  const vo = list('vendors').map(v => ({ v, s: vendorStats(v) })).filter(x => (x.s.net || 0) > 1000);
  add('vend', 'warn', L('موردين / مقاولين اتدفعلهم أكتر من مستخلصاتهم', 'Vendors paid above their certificates'), L('ممكن تكون دفعة مقدمة (سليم)، أو مستخلص ماتسجلش، أو دفعة اتسجلت على المورد الغلط.', 'An advance, a missing certificate, or a payment on the wrong vendor.'),
    [L('المورد', 'Vendor'), L('مدفوع زيادة', 'Overpaid')], vo.map(x => [esc(x.v.name), `<b class="num">${N(x.s.net)}</b>`]), sum(vo, x => x.s.net));

  // 11) cheques: cashed with no movement / overdue and still open
  const qs = list('cheques'), q1 = qs.filter(q => !q.imp && ['cashed', 'collected', 'cashout'].includes(q.status) && !(q.txId || q.tx?.id || all.some(t => t.chq === q.id)));
  add('chq1', 'warn', L('شيكات اتصرفت / اتحصّلت ومفيش حركة خزنة ليها', 'Cleared cheques without a movement'), L('الشيك اتقفل بس الفلوس مادخلتش / ماخرجتش من أي بنك في السيستم.', 'The money never reached a bank in the system.'),
    [L('رقم الشيك', 'No.'), L('الطرف', 'Party'), L('الاستحقاق', 'Due'), L('المبلغ', 'Amount'), L('الحالة', 'Status')], q1.map(q => [esc(q.no), esc(q.party || ''), D(q.due), M(q.amount), esc(q.status)]), sum(q1, q => +q.amount));
  const q2 = qs.filter(q => q.due && q.due < addD(TODAY, -7) && ((q.dir === 'out' && q.status === 'issued') || (q.dir === 'in' && q.status === 'portfolio')));
  add('chq2', 'warn', L('شيكات عدّى ميعادها بأكتر من أسبوع ولسه مفتوحة', 'Cheques overdue over a week, still open'), L('شيك صادر ماتصرفش، أو شيك عميل ماتودعش — حدّث حالته.', 'Update their status.'),
    [L('رقم الشيك', 'No.'), L('صادر / وارد', 'Out / in'), L('الطرف', 'Party'), L('الاستحقاق', 'Due'), L('المبلغ', 'Amount')], q2.map(q => [esc(q.no), q.dir === 'out' ? L('صادر', 'Out') : L('وارد', 'In'), esc(q.party || ''), D(q.due), M(q.amount)]), sum(q2, q => +q.amount));

  // 12) drafts waiting over 30 days
  const old = all.filter(t => !posted(t) && !['rejected', 'cancelled'].includes(t.st) && t.date && t.date < addD(TODAY, -30));
  add('draft', 'warn', L('سندات مستنية اعتماد من أكتر من شهر', 'Vouchers pending over 30 days'), L('مش داخلة في أي رصيد ولا تقرير لحد ما تتعتمد أو تترفض.', 'Not in any balance until approved or rejected.'), txCols, old.map(txRow), sum(old, egp));

  // 13) «قسط استلمه الشركاء»: the receipt and the partner draws must match
  const pg = {}; all.filter(t => t.pcol && !['rejected', 'cancelled'].includes(t.st)).forEach(t => (pg[t.pcol] = pg[t.pcol] || []).push(t));
  const pm = Object.values(pg).map(a => ({ r: a.find(t => t.cat === 'sales'), d: sum(a.filter(t => t.cat === 'partners'), t => +t.amount) })).filter(x => !x.r || Math.abs(+x.r.amount - x.d) > 0.5);
  add('pcol', 'bad', L('أقساط استلمها الشركاء والتوزيع مش مساوي للتحصيل', 'Partner-taken installments not matching'), L('مجموع اللي أخده الشركاء لازم يساوي التحصيل نفسه.', 'Partner draws must equal the receipt.'),
    [L('التاريخ', 'Date'), L('العميل', 'Customer'), L('التحصيل', 'Receipt'), L('مسحوبات الشركاء', 'Partner draws')], pm.map(x => [D(x.r?.date), esc(x.r?.party || '—'), x.r ? M(x.r.amount) : '—', M(x.d)]));

  // 14) receipts on a project the customer has no contract in
  const cc = {}; list('contracts').forEach(c => { (cc[c.cust] = cc[c.cust] || new Set()).add(c.pid); });
  const wp = tx.filter(t => t.cat === 'sales' && t.dir === 'in' && t.cust && cc[t.cust] && t.pid && !cc[t.cust].has(t.pid));
  add('wproj', 'warn', L('تحصيلات على مشروع العميل مالوش عقد فيه', 'Receipts on a project the customer has no contract in'), L('غالباً المشروع اتسجل غلط في السند — بيأثر على تحصيلات المشروعين ونصيب الشركاء.', 'Probably the wrong project on the voucher.'),
    [...txCols, L('مشروع السند', 'Voucher project'), L('مشروع العقد', 'Contract project')], wp.map(t => [...txRow(t), esc(t.pid), esc([...cc[t.cust]].join('، '))]), sum(wp, egp));

  CHK.res = R; CHK.at = new Date().toLocaleString(LANG === 'en' ? 'en-GB' : 'ar-EG-u-nu-latn');
  return R;
}
ACT.chkRun = () => { toast(L('جاري الفحص…', 'Checking…')); setTimeout(() => { chkRun(); render(); }, 30); };
ACT.chkXls = () => {
  if (!CHK.res) return; const wb = XLSX.utils.book_new(), strip = h => String(h ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['الفحص', 'العدد', 'المبلغ', 'السبب'], ...CHK.res.map(r => [r.t, r.n, r.amt ?? '', r.why])]), 'الملخص');
  CHK.res.filter(r => r.n).forEach((r, i) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([r.cols, ...r.rows.map(x => x.map(strip))]), `${i + 1}-${r.id}`.slice(0, 30)));
  wb.Workbook = { Views: [{ RTL: true }] }; XLSX.writeFile(wb, `فحص الحسابات ${TODAY}.xlsx`);
};
VIEWS.check = { render() {
  if (!opsFin()) return `<div class="card">${L('الشاشة دي للمالك والمدير المالي بس.', 'Owner / finance manager only.')}</div>`;
  const R = CHK.res, bad = R ? R.filter(r => r.n) : [];
  return `<div class="card"><div class="bar"><h2 class="grow">🔎 ${L('فحص الحسابات', 'Accounts health check')}</h2>${R ? `<button class="btn" data-act="chkXls">${L('تنزيل Excel', 'Download Excel')}</button>` : ''}<button class="btn pri" data-act="chkRun">${R ? L('افحص تاني', 'Run again') : L('ابدأ الفحص', 'Run the check')}</button></div>
    <p class="sub">${L('بيدوّر في كل البيانات على حاجات مش منطقية حسابياً: أرصدة بالسالب، تحويلات ناقصة، حركات متكررة، أقساط متعلمة مدفوعة من غير سند، شيكات مقفولة من غير حركة، نسب شركاء ناقصة… الفحص مش بيغيّر أي حاجة، بيوريك بس فين تبص.', 'Looks for things that do not add up. It changes nothing.')}</p>
    ${R ? `<p class="note">${L('آخر فحص', 'Last run')}: ${esc(CHK.at)} — ${bad.length ? L(`لقى ${N(bad.length)} نوع ملاحظة`, `${bad.length} kinds of findings`) : L('كله سليم ✓', 'All clear ✓')}</p>` : ''}</div>
    ${R ? `<div class="kpis">${R.map(r => `<div class="kpi" style="${r.n ? (r.sev === 'bad' ? 'border-color:var(--bad,#b3261e)' : 'border-color:var(--gold)') : ''}"><span>${esc(r.t)}</span><b class="num ${r.n && r.sev === 'bad' ? 'bad' : ''}">${r.n ? N(r.n) : '✓'}</b>${r.amt ? `<small class="num">${N(r.amt)}</small>` : ''}</div>`).join('')}</div>
    ${bad.map(r => `<details class="card" ${r.sev === 'bad' ? 'open' : ''}><summary style="cursor:pointer"><b>${r.sev === 'bad' ? '🔴' : '🟡'} ${esc(r.t)}</b> — ${N(r.n)}${r.amt ? ` · ${N(r.amt)}` : ''}</summary><p class="sub" style="margin-top:8px">${esc(r.why)}</p>
      ${table(r.cols.map((h, i) => ({ h, n: i === r.cols.length - 1 && /المبلغ|Amount|رصيد|Balance|زيادة|Overpaid/.test(h) ? 1 : 0 })), r.rows.slice(0, 200).map(x => `<tr>${x.map(c => td(c)).join('')}</tr>`), '', 'stack')}${r.n > 200 ? `<p class="note">${L(`ظاهر أول 200 من ${N(r.n)} — نزّل الـ Excel للكل.`, `First 200 of ${r.n}.`)}</p>` : ''}</details>`).join('')}` : ''}`;
} };
