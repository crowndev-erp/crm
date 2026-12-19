'use strict';
/* An installment marked «تم التحصيل» whose receipt was never saved (or was deleted) goes back to «لم يُحصّل»
   so it can be collected again the right way (cash / transfer / cheque). Owner / finance only; logged on the contract. */
if (!LOCK_OK.includes('inst-reopen')) LOCK_OK.push('inst-reopen');
ACT.instReopen = async el => {
  const cid = el.dataset.c, n = +el.dataset.n, c = get('contracts', cid), i = c?.inst?.[n]; if (!i) return;
  if (!(CAN.owner || (typeof canFin === 'function' && canFin()))) return toast(L('للمدير المالي', 'Finance only'));
  if (i.s !== 'paid' || !i.tx || i.tx === 'import' || S.txns?.[i.tx]) return toast(L('القسط ده له سند — مش محتاج يرجع', 'This installment has a receipt'));
  if (!(await askYesNo(L(`القسط ${n + 1} (${M(+i.a)} — ${D(i.d)}) متعلّم «تم التحصيل» بس سند التحصيل بتاعه مش موجود.<br>هيرجع «لم يُحصّل» عشان تحصّله تاني صح (نقدي / تحويل / شيك). كمّل؟`, 'Reopen this installment?')))) return;
  const { id: _i, by: _b, at: _a, ...d } = c, inst = c.inst.map(x => ({ ...x }));
  const { tx: _t, pd: _p, ...rest } = inst[n]; inst[n] = { ...rest, s: 'due' };
  const log0 = [...(c.reopen || []), { n, a: i.a, d: i.d, tx: i.tx, pd: i.pd || '', by: ME.id || '', at: new Date().toISOString() }];
  if (await save('contracts', cid, { ...d, inst, reopen: log0 }, 'inst-reopen')) { toast(L('القسط رجع «لم يُحصّل» ✓ — حصّله تاني', 'Reopened ✓')); openContract(cid); }
};
