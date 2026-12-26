'use strict';
/* ================= (1) receipts into a box that isn't yours · (2) pending payments held from the balance =================
   (1) An accountant who works on a branch box sometimes takes a collection that goes straight to the main box / bank.
       In receipt screens (سند قبض، تحصيل قسط، تحصيل فاتورة) the box list now also shows the other boxes by NAME only
       (no balances — from the server's acc_names), marked «بالاعتماد». The receipt is a draft for the finance manager
       like any other; the server allows it because the accountant is its creator. Payments stay on his own boxes only.
   (2) A payment voucher that is saved but not approved yet is «معلّق»: it doesn't move the books, but it is shown
       held from the box — balance, pending, available — and a new payment can't go over what is available. */
let ACX_EXT = null;
async function acxExt() {
  if (ACX_EXT) return ACX_EXT; ACX_EXT = [];
  if (window.DOMAIN && window.SB && !(window.ACCESS && ACCESS.fullFin())) { try { const { data } = await SB.rpc('acc_names'); const have = new Set(Object.keys(S.accounts || {})); ACX_EXT = (data || []).filter(a => a?.id && !have.has(a.id)).map(a => ({ id: a.id, name: a.name || a.id, cur: a.cur || 'EGP', type: a.type })); } catch (e) {} }
  return ACX_EXT;
}
const accName = id => get('accounts', id)?.name || S.accounts?.[id]?.name || (ACX_EXT || []).find(a => a.id === id)?.name || id || '';
async function acxAddExt(sel) {
  if (!sel || sel.dataset.acx) return; const ext = await acxExt(); if (!ext.length) return; sel.dataset.acx = 1;
  sel.insertAdjacentHTML('beforeend', `<optgroup label="${esc(L('خزائن تانية — بالاعتماد (من غير رصيد)', 'Other boxes — via approval'))}">${ext.map(a => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.cur)}) — ${esc(L('بالاعتماد', 'via approval'))}</option>`).join('')}</optgroup>`);
}
const acxHook = () => setTimeout(() => acxAddExt(document.querySelector('dialog[open] [name=acc]')), 30);
{ const b = ACT.newTx; ACT.newTx = el => { const r = b(el); if (el?.dataset?.d === 'in') acxHook(); return r; }; }
{ const b = payInst; payInst = function () { const r = b.apply(this, arguments); acxHook(); return r; }; }
if (ACT.collectInv) { const b = ACT.collectInv; ACT.collectInv = el => { const r = b(el); acxHook(); return r; }; }
// ---------- pending payments ----------
const accPend = id => sum(Object.values(S.txns || {}).filter(t => t.acc === id && t.dir === 'out' && !posted(t) && !['rejected', 'cancelled', 'void'].includes(t.st)), t => +t.amount || 0);
const accAvail = a => accBal(a) - accPend(a.id);
// treasury table: «معلّق» and «المتاح» columns
{ const T = VIEWS.treasury; if (T?.acc) { const base = T.acc; T.acc = function () { const h = base.apply(this, arguments), as = list('accounts');
    if (!as.some(a => accPend(a.id))) return h;
    const rows = as.filter(a => accPend(a.id)).map(a => `<tr>${td(`<b>${esc(a.name)}</b>`)}${td(M(accBal(a)), 1)}${td(`<span class="num warn">${N(accPend(a.id))}</span>`, 1)}${td(`<b class="num ${accAvail(a) < 0 ? 'bad' : ''}">${N(accAvail(a))}</b>`, 1)}</tr>`);
    return h + `<div class="card"><h2>${L('سندات صرف معلّقة (لسه ما اتعتمدتش)', 'Pending payments (not approved yet)')}</h2><p class="note">${L('السند اللي اتعمل ولسه ما اتعتمدش بيتحجز من رصيد الخزنة: «المتاح» = الرصيد − المعلّق. ومينفعش سند صرف جديد يعدّي المتاح.', 'Saved but not approved payments are held from the balance.')}</p>
      ${table([{ h: L('الخزنة / البنك', 'Box') }, { h: L('الرصيد المعتمد', 'Approved balance'), n: 1 }, { h: L('معلّق', 'Pending'), n: 1 }, { h: L('المتاح', 'Available'), n: 1 }], rows, '', 'stack')}</div>`; }; } }
// a new / edited payment that isn't approved yet can't go over what is available
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'txns' && data && data.dir === 'out' && data.acc && !posted(data) && !['rejected', 'cancelled', 'void'].includes(data.st) && !S.__bulk && !S.__noGuard && data.cat !== 'xfer') {
    const a = get('accounts', data.acc) || S.accounts?.[data.acc];
    if (a && a.type !== 'od') { const old = S.txns?.[id], back = old && old.acc === data.acc && old.dir === 'out' && !posted(old) ? +old.amount || 0 : 0, av = accAvail({ id: data.acc, ...a }) + back;
      if ((+data.amount || 0) > av + 0.5) { toast(L(`«${a.name}»: المتاح ${N(av)} بس (الرصيد ${N(accBal({ id: data.acc, ...a }))} − معلّق ${N(accPend(data.acc) - back)}). اعتمد أو الغي السندات المعلّقة الأول، أو حوّل فلوس للخزنة.`, `Only ${N(av)} available`), 'bad'); return false; } } }
  return base.apply(this, arguments); }; }
