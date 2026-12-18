'use strict';
/* ================= compensation to a customer (late handover etc.) =================
   «تعويض للعميل» on a contract, two ways:
   • خصم من الباقي (no cash): the amount settles the customer's last unpaid installments — an installment line
     «خصم تعويض تأخير تسليم» marked settled, the remaining goes down, no money moves, the project's cash is untouched.
   • اتدفع للعميل: a payment voucher (sales → «تعويض تأخير تسليم») linked to the contract, waiting for approval.
   Both are listed on the contract and the customer statement. An old «رد قيمة وحدة» voucher of the same customer can be
   linked to the contract as the compensation, so it shows on the unit's statement too. */
KINDS.comp = ['خصم تعويض للعميل', 'Compensation credit'];
METHODS.comp = METHODS.comp || ['خصم / تعويض', 'Credit'];
if (typeof SUBS !== 'undefined' && SUBS.sales && !SUBS.sales.some(x => x[0] === 'تعويض تأخير تسليم')) SUBS.sales.push(['تعويض تأخير تسليم', '4309', 'out']);
if (typeof LOCK_OK !== 'undefined' && !LOCK_OK.includes('comp-link')) LOCK_OK.push('comp-link');
const compLoose = c => list('txns').filter(t => t.cat === 'sales' && t.dir === 'out' && t.pid === c.pid && (!t.contract || t.contract === c.id) && t.st !== 'rejected' && t.st !== 'cancelled'
  && (t.contract === c.id || sdNorm(t.party).includes(sdNorm(get('customers', c.cust)?.name || '###').split(' ').slice(0, 2).join(' '))));
ACT.compContract = el => {
  if (!canFin()) return toast(L('التعويضات للمدير المالي', 'Finance only'));
  const c = get('contracts', el.dataset.id); if (!c) return;
  const s = contractStats(c), loose = compLoose(c).filter(t => !t.comp);
  modal(L('تعويض / خصم للعميل', 'Customer compensation') + ' — ' + esc(get('customers', c.cust)?.name || ''), `
    <div class="fg">${fld('why', L('السبب', 'Reason'), L('تعويض تأخير تسليم الوحدة', 'Late handover compensation'), 'text', 'wide')}${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}
    ${fld('how', L('اتعمل إزاي؟', 'How?'), opt([['ded', L('اتخصم من الأقساط الباقية (مفيش فلوس اتدفعت)', 'Deducted from what he still owes')], ['cash', L('اتدفع للعميل فلوس (سند صرف)', 'Paid to him (payment voucher)')]], 'ded'), 'select')}
    <div data-cashf hidden style="display:contents">${fld('acc', L('من خزينة / بنك', 'From account'), accOpts(), 'select')}</div></div>
    <p class="note">${L(`المتبقي على العميل دلوقتي ${N(s.rest)}. «اتخصم من الباقي» بيقلّل آخر أقساط مش مدفوعة ويسجّل سطر «خصم تعويض» في جدول الأقساط — من غير ما فلوس تتحرك.`, `Remaining now ${N(s.rest)}.`)}</p>
    ${loose.length ? `<div class="card" style="margin-top:8px"><h2>${L('سندات «رد قيمة وحدة» متسجلة للعميل ده', 'Refund vouchers found for this customer')}</h2><p class="sub">${L('لو التعويض ده اتسجل قبل كده كسند «رد قيمة وحدة»، اربطه بالعقد بدل ما تسجله تاني — هيظهر في بيان الوحدة.', 'Link instead of recording again.')}</p>
      ${table([{ h: L('التاريخ', 'Date') }, { h: L('البند', 'Item') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: '' }], loose.map(t => `<tr>${td(D(t.date))}${td(esc(t.sub || ''))}${td(N(t.amount), 1)}${td(`<button class="btn sm" data-link="${esc(t.id)}">${L('اعتبره تعويض للعقد ده', 'Use as this compensation')}</button>`)}</tr>`), '', 'stack')}</div>` : ''}`,
    `<button class="btn pri" data-ok>${L('تسجيل', 'Record')}</button>`, f => {
      const how = f.querySelector('[name=how]'), cf = f.querySelector('[data-cashf]'); how.onchange = () => { cf.hidden = how.value !== 'cash'; };
      f.querySelectorAll('[data-link]').forEach(b => b.onclick = async () => {
        const t = get('txns', b.dataset.link); if (!t) return; const o = readForm(f);
        const { by: _b, at: _a, ...d } = t;
        if (!(await save0('txns', t.id, { ...d, contract: c.id, unit: c.unit, comp: 1, sub: 'تعويض تأخير تسليم', note: [d.note, o.why].filter(Boolean).join(' — ') }, 'comp-link'))) return;
        await compLog(c.id, { d: t.date, v: +t.amount, t: o.why || L('تعويض', 'Compensation'), how: 'cash', tx: t.id });
        dlg().close(); toast(L('اتربط ✓', 'Linked ✓')); openContract(c.id);
      });
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), v = Math.round((+o.amount || 0) * 100) / 100; if (!(v > 0)) return toast(L('اكتب المبلغ', 'Amount required'));
        if (o.how === 'ded') {
          const cur = get('contracts', c.id), inst = (cur.inst || []).map(x => ({ ...x }));
          const open = inst.map((x, n) => ({ x, n })).filter(({ x }) => x.s !== 'paid' && x.s !== 'cheque' && x.k !== 'maintenance' && x.k !== 'penalty' && +x.a > 0).sort((a, b) => (b.x.d || '').localeCompare(a.x.d || ''));
          if (sum(open, y => +y.x.a) + 0.001 < v) return toast(L(`المبلغ أكبر من الأقساط الباقية (${N(sum(open, y => +y.x.a))})`, 'More than what is left'));
          let left = v; for (const y of open) { if (left <= 0) break; const take = Math.min(left, +y.x.a); y.x.a = Math.round((+y.x.a - take) * 100) / 100; left -= take; }
          const kept = inst.filter(x => !(x.a === 0 && x.s !== 'paid')); kept.push({ d: o.date, a: v, k: 'comp', m: o.why, s: 'paid', pd: o.date, pm: 'comp', ins: '' }); kept.sort((a, b) => (a.d || '').localeCompare(b.d || ''));
          const { id: _i, by: _b, at: _a, ...d } = cur;
          if (!(await save('contracts', c.id, { ...d, inst: kept, comp: [...(cur.comp || []), { d: o.date, v, t: o.why, how: 'ded', by: ME.id || '' }] }, 'compensation'))) return;
        } else {
          if (!o.acc) return toast(L('اختار الخزينة', 'Choose the account'));
          const tid = uid('t');
          if (!(await save('txns', tid, { date: o.date, dir: 'out', cat: 'sales', sub: 'تعويض تأخير تسليم', amount: v, acc: o.acc, pid: c.pid, party: get('customers', c.cust)?.name || '', contract: c.id, unit: c.unit, comp: 1, note: o.why, st: 'draft' }, 'compensation'))) return;
          await compLog(c.id, { d: o.date, v, t: o.why, how: 'cash', tx: tid });
        }
        dlg().close(); toast(L('اتسجل التعويض ✓', 'Compensation recorded ✓')); openContract(c.id);
      };
    });
};
async function compLog(cid, e) { const cur = get('contracts', cid); if (!cur) return; const { id: _i, by: _b, at: _a, ...d } = cur; return save('contracts', cid, { ...d, comp: [...(cur.comp || []), { ...e, by: ME.id || '' }] }, 'compensation'); }
// contract window: the button and the list of compensations
{ const base = openContract; openContract = function (id) {
  base(id); const c = get('contracts', id), dl = dlg(); if (!c || !dl) return;
  const foot = dl.querySelector('[data-act=penContract]');
  if (foot && canFin() && !dl.querySelector('[data-act=compContract]')) foot.insertAdjacentHTML('afterend', `<button class="btn" data-act="compContract" data-id="${esc(id)}">${L('تعويض / خصم للعميل', 'Compensation')}</button>`);
  const cs = c.comp || []; if (!cs.length) return;
  const st = contractStats(c), k = [...dl.querySelectorAll('.kpi')].find(x => /المتبقي|Remaining/.test(x.textContent)); if (k && st.comp) k.insertAdjacentHTML('beforeend', `<div class="sub">${L('بعد خصم تعويض', 'after credit')} ${N(st.comp)}</div>`);
  const note = dl.querySelector('#mf .note:last-of-type') || dl.querySelector('#mf');
  note?.insertAdjacentHTML('afterend', `<div class="alert g" style="margin-top:8px"><b>${L('تعويضات للعميل', 'Compensations')}:</b> ${cs.map(x => `${D(x.d)} — ${esc(x.t || '')} · <b>${N(x.v)}</b> (${x.how === 'ded' ? L('اتخصم من الباقي', 'deducted') : L('اتدفع', 'paid')})`).join('<br>')} — ${L('الإجمالي', 'Total')} <b>${N(sum(cs, x => +x.v))}</b></div>`);
}; }
