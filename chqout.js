'use strict';
/* ================= Issued cheques: cashed / withdrawn and paid in cash / bounced — and due-date alerts =================
   Out cheque actions:
     issued  → منصرف (cashed at the bank: the voucher is created from the bank)
             → سحب لصرف نقدي (we took the cheque back and paid cash: the voucher is created from the chosen cash box)
             → مرتد (bounced: nothing posted, the cheque stays owed)
     bounced → إعادة تقديم (back to issued) · سحب لصرف نقدي · إلغاء الشيك (void, nothing owed through it any more)
   Alerts: every open cheque (ours or received) whose due date is within N days (default 3) or already passed shows in
   the bell, and once a day a pop-up lists them. */
CHQ_ST.cashout = ['اتسحب واتصرف نقدي', 'Withdrawn — paid in cash', 'ok'];
CHQ_ST.cancelled = ['ملغي', 'Cancelled', 'mut'];
const chqBtnLab = (q, s) => q.dir === 'out' ? ({ cashed: L('منصرف', 'Cashed'), cashout: L('سحب لصرف نقدي', 'Paid in cash'), bounced: L('مرتد', 'Bounced'), issued: L('إعادة تقديم', 'Re-present'), void: L('إلغاء الشيك', 'Void') }[s] || lab(CHQ_ST, s)) : lab(CHQ_ST, s);
// the payment voucher(s) an issued cheque stands for, paid from account `acc`
async function chqOutTx(q, acc, date, method) {
  const tag = method === 'cash' ? L(`بدل شيك مسحوب رقم ${q.no || ''}`, `Instead of withdrawn cheque ${q.no || ''}`) : '';
  const base = { date, dir: 'out', acc, method, chequeNo: q.no, st: 'draft', chq: q.id };
  if (q.tx) return save('txns', uid('t'), { ...q.tx, ...base, amount: q.amount, doc: q.tx.doc || q.no, note: [q.tx.note, tag].filter(Boolean).join(' — ') }, 'cheque-' + (method === 'cash' ? 'cashout' : 'cashed'));
  if (q.split?.length) { const grp = uid('g'); let i = 0; for (const l of q.split) await save('txns', uid('t'), { ...base, cat: 'construction', sub: l.sub, stage: l.stage || '', amount: l.amount, pid: l.pid, party: q.party, vendor: q.vendor, doc: l.doc || q.doc || q.no, grp, att: q.att || [], note: [L(`جزء من شيك ${q.no || ''} بقيمة ${N(q.amount)} على ${q.split.length} مشروعات`, `Part of cheque ${q.no || ''}`), tag].filter(Boolean).join(' — ') }, i++ ? 'split' : 'cheque-cashout'); return true; }
  return save('txns', uid('t'), { ...(q.onacc ? { onacc: 1 } : {}), ...base, cat: 'construction', sub: q.sub, amount: q.amount, pid: q.pid, party: q.party, vendor: q.vendor, cert: q.cert || '', rel: q.rel || '', stage: q.stage, mat: q.mat, doc: q.doc || q.no, note: [q.note, tag].filter(Boolean).join(' — ') }, 'cheque-cashout');
}
{ const base = ACT.chqMove; ACT.chqMove = async el => {
  const q = get('cheques', el.dataset.id), s = el.dataset.s;
  if (!q || q.dir !== 'out' || !['cashout', 'void', 'issued'].includes(s)) return base(el);
  const { id, by: _b, at: _a, ...d } = q;
  if (s === 'issued') { if (await save('cheques', id, { ...d, status: 'issued', reissued: (q.reissued || 0) + 1 }, 'cheque-reissue')) toast(L('الشيك رجع صادر ✓', 'Cheque re-presented ✓')); return; }
  if (s === 'void') {
    if (!(await askYesNo(L(`إلغاء الشيك ${q.no || ''} بقيمة ${N(q.amount)}؟ مفيش سند هيتعمل بيه، والمبلغ هيرجع مستحق للطرف من غير شيك.`, 'Void this cheque?')))) return;
    if (await save('cheques', id, { ...d, status: 'cancelled' }, 'cheque-void')) toast(L('الشيك اتلغى ✓', 'Cheque voided ✓')); return;
  }
  const cash = list('accounts').filter(a => a.type === 'cash' && !a.hide);
  modal(L('الشيك اتسحب واتصرف نقدي', 'Cheque withdrawn — paid in cash'), `<p class="sub">${L('الشيك رقم', 'Cheque')} <b class="num">${esc(q.no || '')}</b> (${M(q.amount)}) ${L('لـ', 'to')} ${esc(q.party || '')} ${L('اتسحب واتدفع قيمته كاش. الشيك هيتقفل ومش هيخصم من البنك، والسند هيتعمل على الخزينة اللي هتختارها ويروح للاعتمادات.', 'was taken back and paid in cash. The bank is not charged; the voucher is made on the cash box you choose.')}</p>
    <div class="fg">${fld('acc', L('الخزينة اللي دفعت الكاش', 'Cash box'), opt([['', '—'], ...cash.map(a => [a.id, `${a.name} — ${L('رصيد', 'balance')} ${N(accBal(a))}`])]), 'select')}${fld('date', L('تاريخ الصرف', 'Date'), TODAY, 'date')}</div>`,
    `<button class="btn pri" data-ok>${L('تسجيل', 'Record')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.acc) return toast(L('اختار الخزينة', 'Choose the cash box'));
      const a = get('accounts', o.acc); if (accBal(a) < (+q.amount || 0) - 0.5) return toast(L(`رصيد ${a.name} (${N(accBal(a))}) أقل من قيمة الشيك`, 'Not enough cash in this box'));
      if (!(await save('cheques', id, { ...d, status: 'cashout', cashD: o.date, cashAcc: o.acc }, 'cheque-cashout'))) return;
      await chqOutTx(q, o.acc, o.date, 'cash');
      dlg().close(); toast(L('اتسجل ✓ — سند الصرف النقدي في الاعتمادات', 'Recorded ✓')); render();
    });
}; }
/* ---------- due-date alerts ---------- */
const chqDays = () => +(S.settings?.chq?.days) || 3;
const chqAddD = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
function chqDue() {
  const lim = chqAddD(TODAY, chqDays());
  return list('cheques').filter(q => q.due && q.due <= lim && (q.dir === 'in' ? ['portfolio', 'deposited'].includes(q.status) : ['issued', 'bounced'].includes(q.status)))
    .sort((a, b) => a.due.localeCompare(b.due));
}
const chqDaysAr = n => n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوم`;
const chqWhen = d => { const n = Math.round((new Date(d + 'T00:00:00') - new Date(TODAY + 'T00:00:00')) / 864e5); return n < 0 ? L(`متأخر ${chqDaysAr(-n)}`, `${-n} days overdue`) : n === 0 ? L('النهارده', 'today') : n === 1 ? L('بكره', 'tomorrow') : L(`بعد ${chqDaysAr(n)}`, `in ${n} days`); };
const chqLine = q => `${q.dir === 'in' ? L('شيك لينا', 'Cheque to collect') : L('شيك علينا', 'Cheque to pay')} ${N(q.amount)} — ${q.party || ''} — ${chqWhen(q.due)}${q.dir === 'out' && q.status === 'bounced' ? ` (${L('مرتد', 'bounced')})` : ''}`;
const chqSeeFin = () => { const b = (window.ACCESS && ACCESS.base) || CAN; return b.owner || (typeof canFin === 'function' ? canFin() : b.approve); };
{ const base = notifs; notifs = function () {
  const out = base(); if (!chqSeeFin()) return out;
  const Q_ = chqDue(); Q_.slice(0, 8).reverse().forEach(q => out.unshift([q.due < TODAY ? '⚠️' : '🧾', chqLine(q), '#finance/chq']));
  if (Q_.length > 8) out.splice(8, 0, ['🧾', L(`و${N(Q_.length - 8)} شيك تاني مستحقين قريب`, `and ${Q_.length - 8} more`), '#finance/chq']);
  return out;
}; }
// once a day, on opening the system: one pop-up with the cheques due soon
let chqPopTry = 0;
setTimeout(function chqPop() {
  if ((typeof S === 'undefined' || !Object.keys(S.txns || {}).length) && ++chqPopTry < 8) return setTimeout(chqPop, 3000);   // wait for the data to load, then check once
  try { const k = 'crown-chq-pop', today = TODAY + ':' + (ME.id || ''); if (localStorage.getItem(k) === today || !chqSeeFin() || document.querySelector('dialog[open]')) return; const Q_ = chqDue(); if (!Q_.length) return; localStorage.setItem(k, today);
    modal(L('🧾 شيكات مستحقة قريب', '🧾 Cheques due soon'), `<p class="sub">${L(`الشيكات اللي استحقاقها خلال ${chqDays()} أيام أو عدّى ميعادها:`, `Due within ${chqDays()} days or overdue:`)}</p>${table([{ h: L('النوع', 'Type') }, { h: L('رقم الشيك', 'No.') }, { h: L('الطرف', 'Party') }, { h: L('الاستحقاق', 'Due') }, { h: L('المبلغ', 'Amount'), n: 1 }],
      Q_.map(q => `<tr class="${q.due < TODAY ? 'bad' : ''}">${td(q.dir === 'in' ? L('لينا', 'To collect') : L('علينا', 'To pay'))}${td(`<span class="num">${esc(q.no || '')}</span>`)}${td(esc(q.party || ''))}${td(`${D(q.due)} <span class="note">${chqWhen(q.due)}</span>`)}${td(M(q.amount), 1)}</tr>`), '', 'stack')}`,
      `<button class="btn pri" data-go>${L('افتح حافظة الشيكات', 'Open cheques')}</button>`, f => f.querySelector('[data-go]').onclick = () => { dlg().close(); location.hash = 'finance/chq'; });
  } catch (e) {}
}, 3000);
ACT.chqDaysSet = () => modal(L('تنبيه استحقاق الشيكات', 'Cheque due alert'), fld('days', L('نبهني قبل ميعاد الاستحقاق بكام يوم؟', 'Alert how many days before the due date?'), chqDays(), 'number'), `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
  const d = Math.max(0, Math.round(+readForm(f).days || 0)); const { id: _i, by: _b, at: _a, ...keep } = S.settings?.chq || {}; if (await save('settings', 'chq', { ...keep, days: d }, 'chq-policy')) { dlg().close(); render(); } });
{ const base = VIEWS.treasury.chq; VIEWS.treasury.chq = function () {
  const due = chqDue();
  return `<div class="bar" style="margin-bottom:8px"><span class="note">🔔 ${L(`التنبيه قبل الاستحقاق بـ ${chqDays()} أيام`, `Alert ${chqDays()} days before due`)}${due.length ? ` — <b>${N(due.length)}</b> ${L('شيك مستحق قريب أو متأخر', 'due soon / overdue')}` : ''}</span>${(ACCESS.base || CAN).owner ? ` <button class="btn sm ghost" data-act="chqDaysSet">${L('تغيير', 'Change')}</button>` : ''}</div>` + base.apply(this, arguments);
}; }
/* ---------- «are you sure?» before any cheque status change, and who did it ---------- */
// every status change of a cheque is logged on the cheque itself: moves = [{ s, by, at }]
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'cheques' && data && S.cheques?.[id] && data.status && data.status !== S.cheques[id].status)
    data = { ...data, moves: [...(S.cheques[id].moves || []), { s: data.status, from: S.cheques[id].status, by: ME.id || '', at: new Date().toISOString() }] };
  return base(c, id, data, action);
}; }
const chqLast = q => { const m = (q.moves || []).slice(-1)[0]; return m ? `<div class="note" style="white-space:nowrap">${L('بواسطة', 'by')} <b>${esc(uname(m.by))}</b> · ${typeof dtm === 'function' ? dtm(m.at) : D(m.at.slice(0, 10))}</div>` : ''; };
// «entered by · approved by» for a voucher (daily report, journal)
const whoTx = t => { const c = t.cby || t.by, a = t.ap?.fin?.by, p = t.ap?.pm?.by; return `<span class="note" style="white-space:nowrap">${c ? `${L('سجّله', 'by')} <b>${esc(uname(c))}</b>` : ''}${t.chq || t.chequeNo ? ` <span class="pill mut">${L('من شيك', 'cheque')}</span>` : ''}${a ? ` · ${L('اعتمده', 'approved')} <b>${esc(uname(a))}</b>` : ''}${p ? ` · ${L('مدير المشروع', 'PM')} <b>${esc(uname(p))}</b>` : ''}</span>`; };
{ const base = ACT.chqMove; ACT.chqMove = async el => {
  const q = get('cheques', el.dataset.id), s = el.dataset.s;
  const what = { cashed: L('منصرف — هيتعمل سند صرف من البنك', 'cashed — a bank payment voucher will be created'), collected: L('محصّل — هيتعمل سند قبض في البنك', 'collected — a bank receipt will be created'), deposited: L('اتودع في البنك وتحت التحصيل', 'deposited, under collection'), bounced: L('مرتد', 'bounced'), issued: L('إعادة تقديم (يرجع صادر)', 're-presented') }[s];
  if (q && what && !(await askYesNo(L(`<b>متأكد؟</b><br>الشيك رقم <b class="num">${esc(q.no || '')}</b> بقيمة <b>${N(q.amount)}</b> — ${esc(q.party || '')}<br>هيتعلّم: <b>${what}</b>`, `Are you sure? Cheque ${esc(q.no || '')} (${N(q.amount)}) → ${what}`)))) return;
  return base(el);
}; }
