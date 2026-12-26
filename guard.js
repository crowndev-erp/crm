'use strict';
/* ================= No cash box / bank / custody may go below zero — for everyone, the owner included =================
   Every write of a payment that is (or becomes) posted is checked against the account balance at that moment.
   Covers approvals, transfers, bank charges, settlements, payroll and edits, whatever screen they come from. */
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'txns' && data && data.dir === 'out' && data.acc && posted(data) && !S.__noGuard) {
    const a = get('accounts', data.acc) || S.accounts?.[data.acc];
    if (a && a.type !== 'od') {   // overdraft facility accounts go negative by design (limit checked in finx.js)
      const old = S.txns?.[id], back = old && posted(old) && old.acc === data.acc ? (old.dir === 'out' ? 1 : -1) * (+old.amount || 0) : 0;
      const after = accBal({ id: data.acc, ...a }) + back - (+data.amount || 0);
      if (after < -0.5) {
        toast(L(`«${a.name}» مفيهاش رصيد كفاية — الرصيد ${N(accBal({ id: data.acc, ...a }) + back)} والصرف ${N(data.amount)}. حوّل لها فلوس الأول.`, `«${a.name}» has only ${N(accBal({ id: data.acc, ...a }) + back)} — transfer money to it first.`), 'bad');
        return false;
      }
    }
  }
  return base(c, id, data, action);
}; }
