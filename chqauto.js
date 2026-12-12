'use strict';
/* ================= Any receipt / payment voucher paid by cheque goes to the cheque register first =================
   The voucher is kept inside the cheque; when the cheque is collected (in) or cashed (out) the voucher is created
   from it with the real date and goes to approvals — so the cheque register shows every open paper. */
{ const base = ACT.newTx; ACT.newTx = el => {
  base(el);
  const f = document.querySelector('#dlg #mf'); if (!f) return; const dir = el.dataset.d;
  const m = $n(f, 'method'); if (!m) return;
  m.closest('.f').insertAdjacentHTML('afterend', `<span id="cqx" style="display:none">${fld('chqNo', L('رقم الشيك', 'Cheque no.'), '')}${fld('chqDue', L('تاريخ الاستحقاق', 'Due date'), TODAY, 'date')}${dir === 'in' ? fld('chqBank', L('بنك الشيك (بتاع الدافع)', 'Drawer bank'), '') : ''}</span>`);
  const box = f.querySelector('#cqx'); const tog = () => { box.style.display = m.value === 'cheque' ? 'contents' : 'none'; }; m.addEventListener('change', tog); tog();
  const ok = f.querySelector('[data-ok]');
  ok.addEventListener('click', async e => {
    if (m.value !== 'cheque') return;
    e.stopImmediatePropagation(); e.preventDefault();
    const o = readForm(f);
    const rules = [[!o.cat, L('اختر البند الرئيسي', 'Choose the main item')], [!o.sub, L('اختر البند الفرعي', 'Choose the sub-item')], [!(+o.amount > 0), L('المبلغ مطلوب', 'Amount required')], [!o.acc, L('اختار الخزينة / البنك', 'Choose the account')], [!String(o.chqNo || '').trim(), L('رقم الشيك مطلوب', 'Cheque number required')], [!o.chqDue, L('تاريخ الاستحقاق مطلوب', 'Due date required')], [!String(o.party || '').trim(), L('اكتب اسم الطرف', 'Enter the party')], [!String(o.note || '').trim(), L('اكتب البيان', 'Write the description')]];
    if (o.cat === 'construction') rules.push([!o.vendor, L('اختر المقاول / المورد', 'Choose the vendor')]);
    if (o.cat === 'partners') rules.push([!o.partner, L('اختر الشريك', 'Choose the partner')]);
    if (!check(o, rules)) return;
    const { file: _f, chqNo, chqDue, chqBank, sn: _s, ...rest } = o;
    const tx = { ...rest, dir, doc: String(o.doc || '').trim(), coa: subCoa({ ...o, dir }) || '' };
    ok.disabled = true;
    if (await save('cheques', uid('q'), { dir, no: String(chqNo).trim(), due: chqDue, bank: chqBank || '', amount: +o.amount, party: o.party, acc: o.acc, pid: o.pid || '', vendor: o.vendor || '', note: o.note, doc: tx.doc, status: dir === 'in' ? 'portfolio' : 'issued', tx })) {
      dlg().close(); toast(dir === 'in' ? L('الشيك اتسجل في الحافظة ✓ — السند هيتعمل لما تعلّم إنه اتحصّل', 'Cheque added to the portfolio ✓') : L('الشيك اتسجل صادر ✓ — السند هيتعمل لما تعلّم إنه اتصرف', 'Cheque recorded as issued ✓'));
    } else ok.disabled = false;
  }, true);
}; }
// when the cheque clears, create the voucher that was kept inside it
{ const base = ACT.chqMove; ACT.chqMove = async el => {
  const q = get('cheques', el.dataset.id), s = el.dataset.s;
  if (!q?.tx || !['collected', 'cashed'].includes(s)) return base(el);
  const { id, by: _b, at: _a, ...d } = q;
  if (!(await save('cheques', id, { ...d, status: s }, 'cheque-' + s))) return;
  await save('txns', uid('t'), { ...q.tx, date: TODAY, amount: q.amount, method: 'cheque', chequeNo: q.no, doc: q.tx.doc || q.no, st: 'draft', chq: id }, 'cheque-' + s);
  toast(L('اتعمل السند وراح للاعتمادات ✓', 'Voucher created and sent for approval ✓'));
}; }
