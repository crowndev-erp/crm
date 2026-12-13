'use strict';
/* ================= employee advance paid from the treasury → deducted automatically in HR =================
   Payment voucher: main item «مصروفات إدارية» / sub-item «سلفة موظف» → choose the employee, the number of months and the first month.
   When the voucher is approved (the money really left), the advance is written in HR as «سلفة» per month, so payroll deducts it.
   If the voucher is later reversed / rejected, the not-yet-deducted months are removed again. */
const ADV_SUB = 'سلفة موظف';
['advance-to-hr', 'advance-undone'].forEach(a => { if (!LOCK_OK.includes(a)) LOCK_OK.push(a); });
if (SUBS.admin && !SUBS.admin.some(s => s[0] === ADV_SUB)) SUBS.admin.push([ADV_SUB, '1206', 'out']);
const advYm = (ym, k) => { const [y, m] = String(ym).split('-').map(Number), d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const advNow = () => TODAY.slice(0, 7);
const advPaidRun = ym => typeof runOf === 'function' && runOf(ym)?.st === 'paid';

// the extra fields in the payment voucher
{ const base = ACT.newTx; ACT.newTx = el => {
  base(el);
  if (el?.dataset?.d !== 'out') return;
  const f = document.querySelector('#dlg #mf'); if (!f) return;
  const box = () => f.querySelector('#advX');
  const sync = () => {
    const on = $n(f, 'cat')?.value === 'admin' && $n(f, 'sub')?.value === ADV_SUB;
    if (!on) { box()?.remove(); return; }
    if (box()) return;
    const d = document.createElement('div'); d.id = 'advX'; d.className = 'fg'; d.style.gridColumn = '1 / -1';
    d.innerHTML = `${fld('advEmp', L('الموظف', 'Employee'), opt([['', L('— اختر الموظف —', '— employee —')], ...list('employees').filter(e => e.active !== false).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map(e => [e.id, e.name])]), 'select')}
      ${fld('advN', L('تتخصم على كام شهر', 'Deduct over how many months'), '1', 'number')}${fld('advFrom', L('أول شهر خصم', 'First deduction month'), advNow(), 'month')}
      <p class="note" style="grid-column:1/-1">${L('أول ما السند يتعتمد، السلفة بتتسجل لوحدها في «الموارد البشرية ← المرتبات» وتتخصم من مرتبه على الشهور دي.', 'Once approved, the advance is written in HR and deducted over these months.')}</p>`;
    (f.querySelector('#xtra') || f.querySelector('.fg'))?.after(d);
    $n(f, 'advEmp').onchange = e => { const nm = get('employees', e.target.value)?.name || '', p = $n(f, 'party'), n = $n(f, 'note'); if (p && nm) p.value = nm; if (n && nm && (!n.value || /^سلفة للموظف /.test(n.value))) n.value = `سلفة للموظف ${nm}`; };
  };
  f.addEventListener('change', e => { if (['cat', 'sub'].includes(e.target.name)) setTimeout(sync, 0); });
}; }

{ const base = save; save = async function (c, id, data, action) {
  if (c === 'txns' && data?.sub === ADV_SUB && data.dir === 'out' && !S.txns?.[id]) {
    if (!data.advEmp) { toast(L('اختار الموظف اللي خد السلفة', 'Choose the employee')); window.BUSYBTN?.release?.(); return false; }
    if (!(+data.advN >= 1)) data = { ...data, advN: 1 };
    if (!/^\d{4}-\d{2}$/.test(data.advFrom || '')) data = { ...data, advFrom: advNow() };
  }
  const ok = await base.call(this, c, id, data, action);
  if (!ok || c !== 'txns' || data?.sub !== ADV_SUB || !data.advEmp || S.__advBusy) return ok;
  const t = S.txns?.[id]; if (!t) return ok;
  try {
    S.__advBusy = 1;
    if (t.rev) {
      // the reversing voucher of an advance: once approved, the months not yet deducted go away
      if (posted(t) && !t.advUndone) {
        for (const h of list('hrx').filter(h => h.tx === t.rev && !advPaidRun(h.ym))) await remove('hrx', h.id);
        const { by: _b, at: _a, ...d } = S.txns[id]; await base.call(this, 'txns', id, { ...d, advUndone: true }, 'advance-undone');
        toast(L('اتشالت أقساط السلفة اللي لسه ماتخصمتش من الموارد البشرية', 'Remaining advance months removed from HR'));
      }
    } else if (t.dir === 'out' && posted(t) && !t.advDone) {
      // write the months in HR (a month whose payroll is already paid moves to the next one)
      const n = Math.max(1, Math.round(+t.advN || 1)), amt = egp(t); let ym = t.advFrom || advNow(), left = amt;
      for (let i = 0; i < n; i++) {
        while (advPaidRun(ym)) ym = advYm(ym, 1);
        const a = i === n - 1 ? Math.round(left * 100) / 100 : Math.round(amt / n * 100) / 100; left -= a;
        await base.call(this, 'hrx', uid('hx'), { emp: t.advEmp, type: 'adv', amount: a, ym, tx: id, note: L(`سلفة من سند صرف ${t.doc || ''}${n > 1 ? ` — قسط ${i + 1} من ${n}` : ''}`, `Advance, voucher ${t.doc || ''}`) }, 'advance-from-voucher');
        ym = advYm(ym, 1);
      }
      const { by: _b, at: _a, ...d } = S.txns[id]; await base.call(this, 'txns', id, { ...d, advDone: true }, 'advance-to-hr');
      toast(L(`السلفة اتسجلت في الموارد البشرية — هتتخصم على ${n} شهر`, `Advance written to HR over ${n} month(s)`));
    } else if (t.dir === 'out' && !posted(t) && t.advDone) {
      // voucher reversed / rejected: remove the months not yet deducted
      for (const h of list('hrx').filter(h => h.tx === id && !advPaidRun(h.ym))) await remove('hrx', h.id);
      const { by: _b, at: _a, ...d } = S.txns[id]; await base.call(this, 'txns', id, { ...d, advDone: false }, 'advance-undone');
    }
  } finally { delete S.__advBusy; }
  return ok;
}; }
