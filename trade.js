'use strict';
/* ================= Materials financing & trade =================
   A financier / trader gives money (or goods) to buy materials such as steel; at the end of the agreed period he is owed
   the capital (or the value of the goods) plus the agreed profit. He is paid back in cash or in goods. */
const DEAL_B = { capital: ['رأس المال (المبلغ المستلم)', 'Capital received'], goods: ['قيمة البضاعة (الكمية × السعر)', 'Value of the goods'] };
const addMonths = (d, n) => { const x = parseD(d || TODAY); x.setMonth(x.getMonth() + (+n || 0)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
function dealCalc(d) {
  const base = d.base === 'goods' ? (+d.qty || 0) * (+d.price || 0) : +d.amount || 0;
  const profit = Math.round(base * (+d.pct || 0) / 100), due = base + profit, dueD = d.dueD || addMonths(d.date, d.months);
  const set = (d.settle || []).filter(s => !s.txn || !S.txns?.[s.txn] || S.txns[s.txn].st !== 'rejected');
  const paid = sum(set, s => +s.value || 0), pendCash = sum(set.filter(s => s.txn && S.txns?.[s.txn] && !posted(S.txns[s.txn])), s => +s.value || 0);
  const rest = Math.round((due - paid) * 100) / 100, days = Math.round((parseD(dueD) - parseD(TODAY)) / 864e5);
  const st = rest <= 0.5 ? 'closed' : days < 0 ? 'late' : days <= 15 ? 'soon' : 'open';
  return { base, profit, due, dueD, paid, pendCash, rest, days, st };
}
const DEAL_ST = { open: ['سارية', 'Active', ''], soon: ['تستحق قريباً', 'Due soon', 'warn'], late: ['متأخرة', 'Overdue', 'bad'], closed: ['اتسددت', 'Settled', 'ok'] };
VIEWS.deals = {
  t: ['التجارة <b>وتمويل الخامات</b>', 'Materials <b>financing & trade</b>'],
  render() {
    const ds = list('deals').map(d => ({ d, x: dealCalc(d) })), f = Q.dlF || '', q = nS(Q.dlQ || '');
    const rows = ds.filter(r => (!f || r.x.st === f) && (!q || nS(`${r.d.who} ${r.d.mat}`).includes(q))).sort((a, b) => a.x.dueD.localeCompare(b.x.dueD));
    const alert = ds.filter(r => r.x.st === 'soon' || r.x.st === 'late');
    return `${alert.map(r => `<div class="alert"><b>${r.x.st === 'late' ? L('متأخرة', 'Overdue') : L('تستحق خلال', 'Due in') + ' ' + r.x.days + ' ' + L('يوم', 'days')}:</b> ${esc(r.d.who)} — ${L('الباقي له', 'still owed')} ${N(r.x.rest)} ${L('بتاريخ', 'on')} ${D(r.x.dueD)}</div>`).join('')}
      <div class="kpis">${kpi(L('المستحق للممولين (الباقي)', 'Still owed to financiers'), M(sum(ds, r => Math.max(0, r.x.rest))), `${N(ds.filter(r => r.x.st !== 'closed').length)} ${L('اتفاقية سارية', 'active')}`, true)}${kpi(L('رأس المال المستلم', 'Capital received'), M(sum(ds, r => r.x.base)))}${kpi(L('الأرباح المتفق عليها', 'Agreed profit'), M(sum(ds, r => r.x.profit)))}${kpi(L('اتسدد', 'Paid back'), M(sum(ds, r => r.x.paid)))}</div>
      <div class="bar" style="flex-wrap:wrap"><input class="search" placeholder="${L('بحث باسم الممول أو الخامة', 'Search financier or material')}" data-inp="dlQ" value="${esc(Q.dlQ || '')}"><select data-chg="dlF" style="max-width:200px">${opt([['', L('كل الحالات', 'All')], ...Object.entries(DEAL_ST).map(([k, v]) => [k, L(v[0], v[1])])], f)}</select><span class="grow"></span>${wbtn('dealEdit', L('+ اتفاقية تمويل / تجارة', '+ Financing deal'))}</div>
      ${rows.length ? table([{ h: L('الممول / التاجر', 'Financier') }, { h: L('الخامة', 'Material') }, { h: L('تاريخ الاستلام', 'Received') }, { h: L('المدة', 'Term') }, { h: L('رأس المال', 'Capital'), n: 1 }, { h: L('الربح', 'Profit'), n: 1 }, { h: L('المستحق', 'Due'), n: 1 }, { h: L('اتسدد', 'Paid'), n: 1 }, { h: L('الباقي', 'Left'), n: 1 }, { h: L('الاستحقاق', 'Due date') }, { h: L('الحالة', 'Status') }, { h: '' }],
        rows.map(({ d, x }) => `<tr>${td(`<b>${esc(d.who)}</b>${d.phone ? `<br><span class="note">${esc(d.phone)}</span>` : ''}`)}${td(`${esc(d.mat || '')}${d.qty ? `<br><span class="note">${NQ(d.qty)} ${esc(d.uom || '')}${d.price ? ' × ' + N(d.price) : ''}</span>` : ''}`)}${td(D(d.date))}${td(`${N(d.months)} ${L('شهر', 'mo.')} · ${N(d.pct)}%`)}${td(M(x.base), 1)}${td(M(x.profit), 1)}${td(`<b>${M(x.due)}</b>`, 1)}${td(M(x.paid) + (x.pendCash ? `<br><span class="note">${L('بانتظار الاعتماد', 'pending')} ${N(x.pendCash)}</span>` : ''), 1)}${td(`<b class="${x.rest > 0 ? 'bad' : 'ok'}">${N(Math.max(0, x.rest))}</b>`, 1)}${td(D(x.dueD) + (x.st !== 'closed' ? `<br><span class="note">${x.days < 0 ? L(`متأخر ${-x.days} يوم`, `${-x.days} days late`) : L(`بعد ${x.days} يوم`, `in ${x.days} days`)}</span>` : ''))}${td(pill(DEAL_ST, x.st))}
          ${td(`<button class="btn sm" data-act="dealStmt" data-id="${esc(d.id)}">${L('كشف حساب', 'Statement')}</button>${x.rest > 0.5 ? ` <button class="btn sm pri" data-act="dealPay" data-id="${esc(d.id)}" ${CAN.write ? '' : 'disabled'}>${L('سداد', 'Pay back')}</button>` : ''} <button class="btn sm ghost" data-act="dealEdit" data-id="${esc(d.id)}" ${CAN.write ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button>`)}</tr>`), '', 'stack')
        : empty(L('مفيش اتفاقيات تمويل لسه', 'No financing deals yet'))}
      <p class="note">${L('المستحق للممول = الأساس (رأس المال أو قيمة البضاعة) + نسبة الربح المتفق عليها. التنبيه بيظهر قبل الاستحقاق بـ 15 يوم. السداد ممكن نقداً (بسند صرف بيروح للاعتماد) أو بضاعة.', 'Due = base + agreed profit. Alerts 15 days ahead. Pay back in cash (payment voucher for approval) or in goods.')}</p>`;
  }
};
ACT.dlF = el => { Q.dlF = el.value; render(); };
ACT.dealEdit = el => {
  const d0 = el.dataset.id ? get('deals', el.dataset.id) : null, d = d0 || { date: TODAY, months: 6, pct: 10, base: 'capital' };
  const mats = typeof matList === 'function' ? matList() : [];
  modal(d0 ? L('تعديل اتفاقية', 'Edit deal') : L('اتفاقية تمويل / تجارة خامات', 'Financing / trade deal'), `<div class="fg">
    ${fld('who', L('اسم الممول / التاجر', 'Financier / trader'), d.who || '', 'text', 'req')}${fld('phone', L('موبايل', 'Mobile'), d.phone || '')}
    ${fld('amount', L('المبلغ المستلم', 'Amount received'), d.amount || '', 'number')}${fld('date', L('تاريخ الاستلام', 'Received on'), d.date, 'date')}
    ${fld('mat', L('نوع الخامة المشتراة', 'Material bought'), opt([['', '—'], ...mats.map(([n]) => [n, n])], d.mat), 'select')}${fld('qty', L('الكمية', 'Quantity'), d.qty || '', 'number')}${fld('uom', L('الوحدة', 'Unit'), d.uom || '')}${fld('price', L('سعر الوحدة', 'Unit price'), d.price || '', 'number')}
    ${fld('months', L('مدة الاتفاق (شهور)', 'Term (months)'), d.months, 'number')}${fld('pct', L('نسبة الربح المتفق عليها %', 'Agreed profit %'), d.pct, 'number')}
    ${fld('base', L('الربح محسوب على', 'Profit computed on'), optMap(DEAL_B, d.base), 'select')}${fld('pid', L('المشروع اللي استلم الخامات (اختياري)', 'Project receiving the goods (optional)'), opt([['', '—'], ...Object.keys(S.projects || {}).map(p => [p, p])], d.pid), 'select')}
    ${d0 ? '' : fld('acc', L('الفلوس دخلت خزينة / بنك (يعمل سند قبض للاعتماد)', 'Cash received into (creates a receipt for approval)'), opt([['', L('— مش فلوس / بضاعة مباشرة —', '— goods, no cash —')]]) + accOpts(), 'select', 'wide')}
    ${fld('note', L('ملاحظات / شروط الاتفاق', 'Notes / terms'), d.note || '', 'textarea')}</div><div class="calc" id="dlc"></div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      const upd = () => { const o = readForm(f), x = dealCalc(o); f.querySelector('#dlc').innerHTML = `<div><span>${L('الأساس', 'Base')}</span><b class="num">${N(x.base)}</b></div><div><span>${L('الربح', 'Profit')}</span><b class="num">${N(x.profit)}</b></div><div><span>${L('المستحق للممول', 'Due')}</span><b class="num">${N(x.due)}</b></div><div><span>${L('تاريخ الاستحقاق', 'Due date')}</span><b>${D(x.dueD)}</b></div>`; };
      f.addEventListener('input', upd); f.addEventListener('change', e => { if (e.target.name === 'mat') { const u = (mats.find(([n]) => n === e.target.value) || [])[1]; if (u) f.querySelector('[name=uom]').value = u; } upd(); }); upd();
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!String(o.who || '').trim()) return toast(L('اكتب اسم الممول', 'Enter the financier'));
        if (!(o.amount > 0) && !(o.qty > 0 && o.price > 0)) return toast(L('اكتب المبلغ المستلم أو الكمية والسعر', 'Enter the amount or the quantity and price'));
        if (o.base === 'goods' && !(o.qty > 0 && o.price > 0)) return toast(L('الربح على قيمة البضاعة محتاج الكمية والسعر', 'Goods value needs quantity and price'));
        const id = d0?.id || uid('dl'), { id: _i, by: _b, at: _a, ...keep } = d0 || {}, acc = o.acc; delete o.acc;
        const rec = { ...keep, ...o, who: o.who.trim(), dueD: addMonths(o.date, o.months), settle: d0?.settle || [] };
        if (!(await save('deals', id, rec, d0 ? 'deal-edit' : 'deal-new'))) return;
        if (!d0 && acc && o.amount > 0) await save('txns', uid('t'), { dir: 'in', cat: 'trade', sub: L('استلام تمويل خامات', 'Financing received'), amount: +o.amount, date: o.date, acc, pid: o.pid || '', party: o.who, method: 'transfer', note: `${L('اتفاقية تمويل', 'Financing deal')} ${o.mat || ''}`, deal: id, st: 'draft' });
        dlg().close(); toast(L('اتحفظت الاتفاقية ✓', 'Deal saved ✓'));
      };
    });
};
ACT.dealPay = el => {
  const d = get('deals', el.dataset.id); if (!d) return; const x = dealCalc(d);
  modal(L('سداد للممول', 'Pay the financier'), `<p class="sub">${esc(d.who)} · ${L('الباقي له', 'still owed')} <b>${N(x.rest)}</b> · ${L('استحقاق', 'due')} ${D(x.dueD)}</p><div class="fg">
    ${fld('kind', L('السداد', 'Paid in'), opt([['cash', L('نقداً / تحويل (سند صرف للاعتماد)', 'Cash / transfer (payment for approval)')], ['goods', L('بضاعة', 'Goods')]], 'cash'), 'select', 'wide')}
    ${fld('value', L('القيمة', 'Value'), x.rest, 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('acc', L('من خزينة / بنك', 'From'), opt([['', '—']]) + accOpts(), 'select')}
    ${fld('qty', L('كمية البضاعة', 'Goods quantity'), '', 'number')}${fld('mat', L('الخامة', 'Material'), opt([['', '—'], ...(typeof matList === 'function' ? matList() : []).map(([n]) => [n, n])], d.mat), 'select')}${fld('pid', L('من مخزن مشروع (للبضاعة)', 'From project store (goods)'), opt([['', '—'], ...Object.keys(S.projects || {}).map(p => [p, p])], d.pid), 'select')}
    ${fld('note', L('البيان', 'Note'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!(o.value > 0)) return toast(L('اكتب القيمة', 'Enter the value'));
      const cur = get('deals', d.id), { id, by: _b, at: _a, ...keep } = cur, s = { date: o.date, kind: o.kind, value: +o.value, note: o.note || '', by: ME.id || '' };
      if (o.kind === 'cash') {
        if (!o.acc) return toast(L('اختار الخزينة', 'Choose the cash box'));
        const tid = uid('t'); if (!(await save('txns', tid, { dir: 'out', cat: 'trade', sub: L('سداد ممول خامات', 'Financier repayment'), amount: +o.value, date: o.date, acc: o.acc, pid: d.pid || '', party: d.who, method: 'transfer', note: o.note || '', deal: d.id, st: 'draft' }))) return;
        s.txn = tid; s.acc = o.acc;
      } else {
        if (!(o.qty > 0) || !o.mat) return toast(L('اكتب كمية البضاعة والخامة', 'Enter the goods quantity and material'));
        Object.assign(s, { qty: +o.qty, mat: o.mat, pid: o.pid || '' });
        if (o.pid) { const b = typeof stockBook === 'function' ? stockBook(o.pid).find(r => r.mat === o.mat) : null; if (!b || b.bal < o.qty - 1e-9) return toast(L(`مخزن ${o.pid} مفيهوش الكمية دي`, 'Not enough in that store'));
          await save('stock', uid('sk'), { type: 'trade', pid: o.pid, mat: o.mat, uom: b.uom, qty: +o.qty, value: +o.value, date: o.date, note: `${L('تسليم للممول', 'Delivered to')} ${d.who}` }, 'stock-trade'); }
      }
      if (await save('deals', id, { ...keep, settle: [...(cur.settle || []), s] }, 'deal-settle')) { dlg().close(); toast(o.kind === 'cash' ? L('اتعمل سند الصرف وراح للاعتماد ✓', 'Payment voucher sent for approval ✓') : L('اتسجل تسليم البضاعة ✓', 'Goods delivery recorded ✓')); }
    });
};
ACT.dealStmt = el => {
  const d = get('deals', el.dataset.id); if (!d) return; const x = dealCalc(d);
  const rows = [{ d: d.date, t: `${L('استلام', 'Received')} ${d.amount ? L('مبلغ', 'cash') + ' ' + N(d.amount) : ''} ${d.qty ? `· ${NQ(d.qty)} ${d.uom || ''} ${d.mat || ''}` : ''}`, due: x.base },
    { d: x.dueD, t: `${L('ربح متفق عليه', 'Agreed profit')} ${N(d.pct)}% ${L('عن', 'for')} ${N(d.months)} ${L('شهر', 'months')}`, due: x.profit },
    ...(d.settle || []).map(s => ({ d: s.date, t: s.kind === 'cash' ? `${L('سداد نقدي', 'Cash repayment')}${s.txn && S.txns?.[s.txn] ? ` — ${S.txns[s.txn].sn || ''} ${posted(S.txns[s.txn]) ? '' : '(' + L('بانتظار الاعتماد', 'pending') + ')'}` : ''}` : `${L('سداد بضاعة', 'Repaid in goods')} ${NQ(s.qty)} ${s.mat || ''}`, paid: +s.value }))].sort((a, b) => (a.d || '').localeCompare(b.d || ''));
  let bal = 0;
  modal(`${L('كشف حساب ممول', 'Financier statement')} — ${esc(d.who)}`, `<div class="kpis">${kpi(L('المستحق', 'Due'), M(x.due), D(x.dueD), true)}${kpi(L('اتسدد', 'Paid'), M(x.paid))}${kpi(L('الباقي', 'Left'), M(Math.max(0, x.rest)))}</div>
    ${table([{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Description') }, { h: L('مستحق له', 'Due'), n: 1 }, { h: L('اتسدد', 'Paid'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }], rows.map(r => { bal += (r.due || 0) - (r.paid || 0); return `<tr>${td(D(r.d))}${td(esc(r.t))}${td(r.due ? N(r.due) : '', 1)}${td(r.paid ? N(r.paid) : '', 1)}${td(N(bal), 1)}</tr>`; }), '', 'stack')}${d.note ? `<p class="note">${esc(d.note)}</p>` : ''}`, '');
};
