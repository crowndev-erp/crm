'use strict';
/* ================= input VAT on a payment voucher (purchase invoice paid as an expense) =================
   «فيها ضريبة قيمة مضافة» → the VAT inside the amount is saved as vatA; it shows in «الضرائب» as input VAT that is
   deducted from output VAT, and the journal books it to 1207 (ضريبة قيمة مضافة مدخلات) instead of the expense. */
{ const base = ACT.newTx; ACT.newTx = el => {
  base(el);
  if (el?.dataset?.d !== 'out') return;
  const f = document.querySelector('#dlg #mf'); if (!f || f.querySelector('#vatX')) return;
  const amt = $n(f, 'amount'); if (!amt) return;
  const d = document.createElement('div'); d.id = 'vatX'; d.className = 'fg'; d.style.gridColumn = '1 / -1';
  d.innerHTML = `<label class="f wide" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="vatOn"> ${L('الفاتورة فيها ضريبة قيمة مضافة (هتتخصم من الضريبة المستحقة)', 'The invoice includes VAT (deductible)')}</label>
    <span id="vatF" style="display:none">${fld('vatP', L('نسبة الضريبة %', 'VAT %'), '14', 'number')}${fld('vatA', L('قيمة الضريبة (جوه المبلغ)', 'VAT amount (included)'), '', 'number')}${fld('vatReg', L('رقم التسجيل الضريبي للمورد', 'Supplier VAT no.'), '')}</span>`;
  (amt.closest('.fg') || f.querySelector('.fg'))?.after(d);
  const calc = () => { if (!$n(f, 'vatOn').checked) return; const a = +String(amt.value).replace(/,/g, '') || 0, p = +$n(f, 'vatP').value || 0; $n(f, 'vatA').value = Math.round(a * p / (100 + p) * 100) / 100; };
  $n(f, 'vatOn').onchange = e => { d.querySelector('#vatF').style.display = e.target.checked ? 'contents' : 'none'; calc(); };
  amt.addEventListener('input', calc); $n(f, 'vatP').addEventListener('input', calc);
}; }
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'txns' && data && 'vatP' in data) {
    const on = data.vatOn === 'on' || data.vatOn === true, { vatOn: _o, vatP: _p, ...d } = data;
    if (!on) { delete d.vatA; delete d.vatReg; }
    else { d.vatA = Math.round((+String(d.vatA).replace(/,/g, '') || 0) * 100) / 100; d.vatP = +data.vatP || 14;
      if (!(d.vatA > 0) || d.vatA >= +d.amount) { toast(L('قيمة الضريبة مش مظبوطة', 'Check the VAT amount')); window.BUSYBTN?.release?.(); return false; } }
    data = d;
  }
  return base.call(this, c, id, data, action);
}; }
