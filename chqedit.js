'use strict';
/* ================= Fix a cheque that is still open (not cashed / collected yet) =================
   number, amount, due date, bank, party, note — with a required reason. The change is kept in the cheque's history.
   Only the system administrator (owner) can edit. A cheque paid over several projects asks for each project's share so the total still matches.
   A cheque tied to a sales installment can't change its amount here (change the installment instead).
   Once cashed / collected the cheque is closed: fix the voucher it created instead (approvals → un-approve → edit). */
const CHQ_OPEN = ['issued', 'portfolio', 'deposited', 'bounced'];
const chqAdmin = () => !!((window.ACCESS && ACCESS.base) || CAN).owner;   // system administrator (owner) only
const chqCanEdit = q => !!q && CHQ_OPEN.includes(q.status) && chqAdmin();
ACT.chqEdit = el => {
  const q = get('cheques', el.dataset.id); if (!q) return;
  if (!chqCanEdit(q)) return toast(CHQ_OPEN.includes(q?.status) ? L('تعديل الشيكات لمسئول النظام بس', 'Only the system administrator can edit cheques') : L('الشيك اتصرف / اتحصّل خلاص — عدّل السند اللي اتعمل منه', 'Cheque already cleared — edit its voucher'));
  const split = q.split || [], lock = !!q.contract;
  modal(`${L('تعديل شيك', 'Edit cheque')} ${esc(q.no || '')}`, `<div class="fg">
    ${fld('no', L('رقم الشيك', 'Cheque no.'), q.no || '')}${fld('amount', L('المبلغ', 'Amount'), q.amount, 'number')}
    ${fld('due', L('تاريخ الاستحقاق', 'Due date'), q.due || '', 'date')}${fld('bank', L('البنك', 'Bank'), q.bank || '')}
    ${fld('party', L('الطرف', 'Party'), q.party || '')}${fld('note', L('البيان', 'Description'), q.note || '')}
    ${split.length ? `<div class="wide" style="grid-column:1/-1"><b>${L('نصيب كل مشروع', 'Share per project')}</b>${split.map((l, i) => fld('sp' + i, `${esc(l.pid)}${l.sub ? ' · ' + esc(l.sub) : ''}`, l.amount, 'number')).join('')}<p class="note" id="spT"></p></div>` : ''}
    ${fld('why', L('سبب التعديل (إجباري)', 'Reason (required)'), '', 'text', 'req')}</div>
    ${lock ? `<p class="note">${L('الشيك ده مربوط بقسط عميل — المبلغ يتعدّل من القسط نفسه.', 'Tied to an installment — change the amount there.')}</p>` : ''}
    <p class="note">${L('الشيك لسه ماتصرفش، فالتعديل مش بيأثر على أرصدة البنوك. التعديل بيتسجل باسمك ووقته.', 'Not cleared yet, so balances are not affected. The edit is logged.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ التعديل', 'Save changes')}</button>`, f => {
      if (lock) { const a = $n(f, 'amount'); a.readOnly = true; }
      const upd = () => { const t = f.querySelector('#spT'); if (!t) return; const o = readForm(f), s = sum(split, (l, i) => +o['sp' + i] || 0); t.innerHTML = `${L('المجموع', 'Total')} <b>${N(s)}</b> ${Math.abs(s - (+o.amount || 0)) > 0.5 ? `<span class="bad">${L('مش مساوي لمبلغ الشيك', 'does not match the cheque')}</span>` : '✓'}`; };
      f.addEventListener('input', upd); upd();
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), amt = +o.amount || 0;
        if (!check(o, [[!String(o.no || '').trim(), L('رقم الشيك مطلوب', 'Number required')], [!(amt > 0), L('المبلغ لازم يكون أكبر من صفر', 'Amount must be positive')], [!String(o.why || '').trim(), L('اكتب سبب التعديل', 'Write the reason')],
          [split.length && Math.abs(sum(split, (l, i) => +o['sp' + i] || 0) - amt) > 0.5, L('مجموع نصيب المشروعات لازم يساوي مبلغ الشيك', 'Shares must add up to the amount')]])) return;
        const nw = { no: String(o.no).trim(), amount: lock ? q.amount : amt, due: o.due, bank: o.bank.trim(), party: o.party.trim(), note: o.note.trim() };
        const ch = Object.keys(nw).filter(k => String(nw[k] ?? '') !== String(q[k] ?? ''));
        const nsplit = split.map((l, i) => ({ ...l, amount: +o['sp' + i] || 0 })), splitCh = split.some((l, i) => l.amount !== nsplit[i].amount);
        if (!ch.length && !splitCh) return toast(L('مفيش تغيير', 'Nothing changed'));
        const { id, by: _b, at: _a, ...d } = q;
        const rec = { ...d, ...nw, ...(split.length ? { split: nsplit } : {}), ...(q.tx ? { tx: { ...q.tx, amount: nw.amount, party: nw.party || q.tx.party, note: nw.note || q.tx.note } } : {}),
          hist: [...(q.hist || []), { by: ME.id || '', at: new Date().toISOString(), why: o.why.trim(), old: Object.fromEntries(ch.map(k => [k, q[k] ?? ''])), new: Object.fromEntries(ch.map(k => [k, nw[k]])) }] };
        if (await save('cheques', id, rec, 'cheque-edit')) { dlg().close(); toast(L('اتعدّل الشيك ✓', 'Cheque updated ✓')); }
      };
    });
};
