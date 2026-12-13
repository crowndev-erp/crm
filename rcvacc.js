'use strict';
/* ================= receive-only boxes / banks =================
   members.racc: accounts a cashier may put RECEIPT vouchers on (e.g. a customer paid by bank transfer) without seeing their
   balance or movements and without paying or transferring out of them. The voucher is a draft for the finance manager. */
const myRacc = () => { if (!window.ACCESS || !ACCESS.on() || ACCESS.fullFin?.()) return []; const m = ACCESS.me(); const own = new Set(m?.accs || []); return (m?.racc || []).filter(id => S.accounts?.[id] && !own.has(id)); };
{ const base = ACT.newTx; ACT.newTx = el => {
  base(el);
  if (el?.dataset?.d !== 'in') return;
  const r = myRacc(); if (!r.length) return;
  const sel = document.querySelector('#dlg #mf [name=acc]'); if (!sel) return;
  const have = new Set([...sel.options].map(o => o.value));
  const g = document.createElement('optgroup'); g.label = L('استلام فقط', 'Receive only');
  r.filter(id => !have.has(id)).forEach(id => { const a = S.accounts[id], o = document.createElement('option'); o.value = id; o.textContent = `${a.name} (${a.cur || 'EGP'}) — ${L('استلام فقط', 'receive only')}`; g.appendChild(o); });
  if (g.children.length) sel.appendChild(g);
}; }
