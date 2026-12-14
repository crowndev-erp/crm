'use strict';
/* ================= default bank for cheques and transfers =================
   In any voucher / collection form: picking «شيك» or «تحويل بنكي» selects the default bank (البنك الأهلي) on its own.
   The default is settings.defbank.acc when set, otherwise the first bank account whose name has «الأهلي» / NBE. Still changeable. */
const defBank = () => {
  const s = S.settings?.defbank?.acc; if (s && S.accounts?.[s]) return s;
  const b = list('accounts').filter(a => a.type === 'bank' && !a.hide).find(a => /اهلي|ahly|nbe|national bank/i.test(normA(a.name)));
  return b?.id || '';
};
{ const base = modal; modal = function (title, body, actions, onMount) {
  const r = base(title, body, actions, onMount);
  try {
    const f = dlg()?.querySelector('#mf'), acc = f?.querySelector('select[name=acc]'), m = f?.querySelector('select[name=method]');
    if (acc && m && !/تعديل|Edit/.test(String(title))) {
      const isBank = id => get('accounts', id)?.type === 'bank';
      const pick = () => { if (!['cheque', 'transfer'].includes(m.value) || isBank(acc.value)) return; const id = defBank(); if (id && [...acc.options].some(o => o.value === id)) { acc.value = id; acc.dispatchEvent(new Event('change', { bubbles: true })); } };
      m.addEventListener('change', pick); pick();
    }
  } catch (e) {}
  return r;
}; }
