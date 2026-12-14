'use strict';
/* ================= one place for payments: a payment voucher made in Finance lands in the contractor's account =================
   1) every payment voucher can be linked to a contractor / supplier (not only «مقاولات»)
   2) if the party typed matches a contractor's name, the link is made automatically on save
   3) «فحص الحسابات» lists old vouchers paid to a contractor but not linked, with one button to link them */
const vlNorm = s => String(s || '').replace(/[ً-ْ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
let _vlMap = null, _vlAt = 0;
const vlMap = () => { if (_vlMap && Date.now() - _vlAt < 3000) return _vlMap; const m = {}; list('vendors').forEach(v => { const k = vlNorm(v.name); if (k.length >= 4) (m[k] = m[k] || []).push(v.id); }); _vlAt = Date.now(); return (_vlMap = m); };
const vlGuess = party => { const a = vlMap()[vlNorm(party)]; return a && a.length === 1 ? a[0] : ''; };
if (!LOCK_OK.includes('vendor-link')) LOCK_OK.push('vendor-link');

// 1) a vendor box on every payment voucher
{ const base = ACT.newTx; ACT.newTx = el => {
  base(el);
  if (el?.dataset?.d !== 'out') return;
  const f = document.querySelector('#dlg #mf'); if (!f) return;
  const put = () => {
    const k = $n(f, 'cat')?.value, x = f.querySelector('#xtra');
    f.querySelector('#vlX')?.remove();
    if (!x || !k || k === 'construction' || k === 'partners' || k === 'xfer') return;
    const d = document.createElement('div'); d.id = 'vlX'; d.style.display = 'contents';
    d.innerHTML = fld('vendor', L('المقاول / المورد — لو الصرف ليه (عشان يظهر في حسابه)', 'Contractor / supplier — if paid to one'), vendOpts2(), 'select');
    x.appendChild(d);
  };
  f.addEventListener('change', e => { if (e.target.name === 'cat') setTimeout(put, 0); });
  f.addEventListener('input', e => { if (e.target.name !== 'party') return; const v = $n(f, 'vendor'); if (v && !v.value) { const g = vlGuess(e.target.value); if (g) v.value = g; } });
}; }
// 2) link automatically from the party name
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'txns' && data && data.dir === 'out' && !data.vendor && data.party && !['partners', 'xfer', 'ico', 'sales'].includes(data.cat) && !S.txns?.[id]) {
    const g = vlGuess(data.party); if (g) data = { ...data, vendor: g };
  }
  return base.call(this, c, id, data, action);
}; }
// 3) old vouchers not linked
const vlLoose = () => list('txns').filter(t => t.dir === 'out' && !t.vendor && t.party && !['partners', 'xfer', 'ico', 'sales'].includes(t.cat) && !['rejected', 'cancelled'].includes(t.st) && vlGuess(t.party));
ACT.vlLinkAll = async () => {
  const a = vlLoose(); if (!a.length) return toast(L('مفيش سندات محتاجة ربط', 'Nothing to link'));
  if (!(await askYesNo(L(`هيتربط ${N(a.length)} سند صرف بالمقاول / المورد اللي اسمه مكتوب في «الطرف». متأكد؟`, `Link ${a.length} vouchers?`)))) return;
  let n = 0; S.__bulk = 1;
  try { for (const t of a) { const { by: _b, at: _a, ...d } = S.txns[t.id] || {}; if (await save('txns', t.id, { ...d, vendor: vlGuess(t.party) }, 'vendor-link')) n++; } } finally { delete S.__bulk; }
  toast(L(`اتربط ${N(n)} سند ✓ — ظهروا في كشف حساب المقاولين`, `${n} linked`)); if (typeof chkRun === 'function' && CHK.res) chkRun(); render();
};
if (typeof chkRun === 'function') { const base = chkRun; chkRun = function () {
  const R = base.apply(this, arguments), a = vlLoose();
  R.splice(1, 0, { id: 'vlink', sev: 'bad', t: L('سندات صرف لمقاول / مورد مش ظاهرة في حسابه', 'Payments not linked to the contractor'), why: L('السند اتعمل في المالية واسم المقاول مكتوب في «الطرف»، بس مش مربوط بيه، فمش ظاهر في كشف حسابه ولا في المدفوع له. زرار «اربطهم كلهم» تحت بيصلحهم مرة واحدة.', 'Not linked, so missing from the contractor statement.'),
    cols: [L('التاريخ', 'Date'), L('المستند', 'Doc'), L('البند', 'Category'), L('الطرف', 'Party'), L('هيتربط بـ', 'Will link to'), L('المبلغ', 'Amount')],
    rows: a.map(t => [D(t.date), esc(t.doc || ''), CATS[t.cat] ? lab(CATS, t.cat) : esc(t.cat || ''), esc(t.party), esc(get('vendors', vlGuess(t.party))?.name || ''), M(egp(t))]), n: a.length, amt: sum(a, egp) });
  CHK.res = R; return R;
}; }
{ const base = VIEWS.check.render; VIEWS.check.render = function () { const h = base.apply(this, arguments); return CHK.res?.find(r => r.id === 'vlink' && r.n) && opsFin() ? h.replace('<b>🔴 ' + esc(L('سندات صرف لمقاول / مورد مش ظاهرة في حسابه', 'Payments not linked to the contractor')) + '</b>', '<b>🔴 ' + esc(L('سندات صرف لمقاول / مورد مش ظاهرة في حسابه', 'Payments not linked to the contractor')) + '</b> <button class="btn sm pri" data-act="vlLinkAll">' + L('اربطهم كلهم', 'Link them all') + '</button>') : h; }; }
