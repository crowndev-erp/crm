'use strict';
/* ================= CONTRACTS ================= */
function genSchedule(o) {
  const price = +o.price || 0, out = [];
  const down = price * (+o.downPct || 0) / 100, deliv = price * (+o.delivPct || 0) / 100;
  if (down) out.push({ d: o.date, a: Math.round(down), k: 'down' });
  const n = +o.count || 0, step = { monthly: 1, quarterly: 3, annual: 12 }[o.freq] || 3;
  const annualN = +o.annualN || 0, annualA = +o.annualA || 0;
  const rest = price - down - deliv - annualN * annualA;
  for (let i = 0; i < n; i++) out.push({ d: addM(o.first || addM(o.date, step), i * step), a: Math.round(rest / n), k: o.freq === 'annual' ? 'annual' : o.freq });
  for (let i = 0; i < annualN; i++) out.push({ d: addM(o.date, 12 * (i + 1)), a: annualA, k: 'annual' });
  if (deliv) out.push({ d: o.delivDate || addM(o.date, 36), a: Math.round(deliv), k: 'delivery', m: L('عند الاستلام', 'On handover') });
  if (+o.maint) out.push({ d: o.delivDate || addM(o.date, 36), a: +o.maint, k: 'maintenance' });
  const diff = price - sum(out.filter(x => x.k !== 'maintenance'), x => x.a);
  const last = out.filter(x => x.k !== 'maintenance').pop(); if (last) last.a += diff;
  return out.sort((a, b) => a.d.localeCompare(b.d)).map(x => ({ ...x, pm: 'bank', ins: 'cheque', s: 'due' }));
}
ACT.newContract = () => {
  const units = list('units').filter(u => u.status !== 'sold' && u.status !== 'leased');
  modal(L('عقد بيع وحدة + جدول السداد', 'Unit sale contract + schedule'), `<div class="fg">
    ${units.length ? '' : `<div class="alert wide" style="grid-column:1/-1">${L('كل الوحدات المتسجلة في النظام حالتها «مباع». اختار «+ وحدة جديدة» وسجّل بياناتها هنا، أو غيّر حالة الوحدة من شاشة «الوحدات» لو كانت متسجلة مباعة بالغلط.', 'Every unit is marked sold. Choose «+ New unit» or change the unit status in Units.')}</div>`}
    ${fld('unit', L('الوحدة', 'Unit'), opt([['', L('— اختار الوحدة —', '— choose unit —')], ...units.sort((a, b) => `${a.pid} ${a.code}`.localeCompare(`${b.pid} ${b.code}`, 'ar')).map(u => [u.id, `${u.pid} · ${u.code}${u.floor ? ' · ' + u.floor : ''}${u.status === 'reserved' ? ' · ' + L('محجوزة', 'reserved') : ''} · ${N((+u.area || 0) * (+u.ppm || 0))}`]), ['__new', L('+ وحدة جديدة (مش متسجلة)', '+ New unit')]], units.length ? '' : '__new'), 'select')}
    ${fld('cust', L('العميل', 'Customer'), opt([['', L('— اختار العميل —', '— choose customer —')], ...list('customers').filter(c => !/ملغي/.test(c.name || '')).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map(c => [c.id, `${c.name}${c.phone ? ' · ' + c.phone : ''}`]), ['__new', L('+ عميل جديد', '+ New customer')]]), 'select')}
    <div id="nu" class="fg wide" style="grid-column:1/-1;display:none">${fld('nuPid', L('المشروع', 'Project'), opt([['', '—']]) + projOpts(''), 'select')}${fld('nuCode', L('كود الوحدة', 'Unit code'), '')}${fld('nuFloor', L('الدور', 'Floor'), '')}${fld('nuArea', L('المساحة م²', 'Area m²'), '', 'number')}${fld('nuPpm', L('سعر المتر', 'Price per m²'), '', 'number')}</div>
    <div id="nc" class="fg wide" style="grid-column:1/-1;display:none">${fld('ncName', L('اسم العميل', 'Customer name'), '')}${fld('ncPhone', L('موبايل العميل', 'Customer mobile'), '')}${fld('ncNid', L('الرقم القومي', 'National ID'), '')}</div>
    ${fld('date', L('تاريخ العقد', 'Contract date'), TODAY, 'date')}${fld('price', L('قيمة العقد', 'Contract value'), '', 'number')}
    ${fld('downPct', L('المقدم %', 'Down payment %'), 10, 'number')}${fld('freq', L('نظام الأقساط', 'Installments'), opt([['quarterly', L('ربع سنوي', 'Quarterly')], ['monthly', L('شهري', 'Monthly')], ['annual', L('سنوي', 'Annual')]]), 'select')}
    ${fld('count', L('عدد الأقساط', 'Number of installments'), 16, 'number')}${fld('first', L('أول قسط', 'First installment'), addM(TODAY, 3), 'date')}
    ${fld('annualN', L('دفعات سنوية إضافية (عدد)', 'Extra annual payments (count)'), 0, 'number')}${fld('annualA', L('قيمة الدفعة السنوية', 'Annual payment amount'), 0, 'number')}
    ${fld('delivPct', L('دفعة الاستلام %', 'Handover payment %'), 0, 'number')}${fld('delivDate', L('تاريخ الاستلام المتوقع', 'Expected handover'), addM(TODAY, 36), 'date')}
    ${fld('maint', L('وديعة الصيانة', 'Maintenance deposit'), 0, 'number')}${fld('cm', L('عمولة البيع %', 'Commission %'), 5, 'number')}
    ${fld('agent', L('السمسار / المندوب', 'Broker / agent'), '')}${fld('pen', L('غرامة التأخير % شهرياً', 'Late penalty % per month'), 0, 'number')}
    ${fld('doc', L('رقم العقد (مستند)', 'Contract no. (document)'), '', 'text', 'req')}</div>
    <div class="fg">${attFld('contracts')}</div><div id="prev" style="margin-top:14px"></div>`,
    `<button class="btn" data-gen>${L('توليد الجدول', 'Generate schedule')}</button><button class="btn pri" data-ok>${L('حفظ العقد', 'Save contract')}</button>`, f => {
      let sched = [];
      const tog = () => { f.querySelector('#nu').style.display = f.unit.value === '__new' ? 'grid' : 'none'; f.querySelector('#nc').style.display = f.cust.value === '__new' ? 'grid' : 'none'; };
      const u0 = get('units', f.unit.value); if (u0) f.price.value = (+u0.area || 0) * (+u0.ppm || 0) || ''; tog();
      f.unit.onchange = () => { const u = get('units', f.unit.value); if (u) { f.price.value = (+u.area || 0) * (+u.ppm || 0) || ''; if (u.resBy && get('customers', u.resBy)) f.cust.value = u.resBy; } tog(); };
      f.cust.onchange = tog;
      f.addEventListener('input', e => { if (['nuArea', 'nuPpm'].includes(e.target.name)) { const o = readForm(f); if (o.nuArea && o.nuPpm) f.price.value = Math.round(o.nuArea * o.nuPpm); } });
      const show = () => { const o = readForm(f); sched = genSchedule(o); const t = sum(sched.filter(x => x.k !== 'maintenance'), x => x.a);
        f.querySelector('#prev').innerHTML = table([{ h: '#' }, { h: L('الاستحقاق', 'Due') }, { h: L('النوع', 'Type') }, { h: L('المبلغ', 'Amount'), n: 1 }], sched.map((x, i) => `<tr>${td(i + 1)}${td(D(x.d))}${td(lab(KINDS, x.k))}${td(M(x.a), 1)}</tr>`), `${td('')}${td('')}${td(L('الإجمالي', 'Total'))}${td(M(t), 1)}`); };
      f.querySelector('[data-gen]').onclick = show;
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!o.doc || !o.unit || !o.cust || !o.price) return toast(L('الوحدة والعميل والقيمة ورقم العقد مطلوبين', 'Unit, customer, value and contract no. are required'));
        if (o.unit === '__new' && (!o.nuPid || !String(o.nuCode || '').trim())) return toast(L('للوحدة الجديدة اختار المشروع واكتب كود الوحدة', 'Choose the project and unit code'));
        if (o.cust === '__new' && !String(o.ncName || '').trim()) return toast(L('اكتب اسم العميل الجديد', 'Enter the customer name'));
        if (o.unit === '__new' && list('units').some(x => x.pid === o.nuPid && String(x.code).trim() === String(o.nuCode).trim())) return toast(L('الكود ده متسجل في نفس المشروع — اختاره من القائمة أو غيّر حالته من شاشة الوحدات', 'This unit code already exists in the project'));
        if (!sched.length) show();
        if (o.unit === '__new') { const nid = uid('u'); if (!(await save('units', nid, { pid: o.nuPid, code: String(o.nuCode).trim(), floor: o.nuFloor || '', area: +o.nuArea || 0, ppm: +o.nuPpm || 0, type: 'res', status: 'available' }, 'unit-new'))) return; o.unit = nid; }
        if (o.cust === '__new') { const cid = uid('c'); if (!(await save('customers', cid, { name: String(o.ncName).trim(), phone: o.ncPhone || '', nid: o.ncNid || '', stage: 'client' }, 'customer-new'))) return; o.cust = cid; }
        const u = get('units', o.unit); if (!u) return toast(L('الوحدة مش موجودة', 'Unit not found')); if (u.status === 'sold') return toast(L('الوحدة مباعة بالفعل', 'Unit already sold'));
        const id = uid('k');
        if (!(await save('contracts', id, { unit: o.unit, cust: o.cust, pid: u.pid, date: o.date, price: o.price, cm: o.cm, agent: o.agent, pen: o.pen, doc: o.doc, status: 'active', st: 'draft', inst: sched }))) return;
        const { id: _i, by: _b, at: _a, ...ud } = u; await save('units', u.id, { ...ud, status: 'sold' }, 'sell');
        const c = get('customers', o.cust); if (c) { const { id: ci, by: _c, at: _d, ...cd } = c; await save('customers', ci, { ...cd, stage: 'client', unit: o.unit }); }
        dlg().close(); openContract(id);
      };
    });
};
ACT.openContract = el => openContract(el.dataset.id);
function openContract(id) {
  const c = get('contracts', id); if (!c) return;
  const s = contractStats(c), u = get('units', c.unit), cu = get('customers', c.cust), live = c.status !== 'cancelled';
  const rows = (c.inst || []).map((i, n) => { const st = instStatus(i); return `<tr>${td(n + 1)}${td(D(i.d))}${td(lab(KINDS, i.k) + (i.m ? ` <span class="note">· ${esc(i.m)}</span>` : ''))}${td(M(i.a), 1)}${td(lab(METHODS, i.pm === 'bank' ? 'transfer' : i.pm))}${td(lab(INSTR, i.ins))}${td(pill(INST_ST, st))}
    ${td(live && st !== 'paid' && st !== 'cheque' ? `<button class="btn sm" data-pay="${n}" ${CAN.write ? '' : 'disabled'}>${L('تحصيل', 'Collect')}</button>` : (i.pd ? D(i.pd) : '') + (live && i.s === 'paid' && i.tx && i.tx !== 'import' && !S.txns?.[i.tx] && (CAN.owner || (typeof canFin === 'function' && canFin())) ? ` <button class="btn sm bad" data-act="instReopen" data-c="${esc(c.id)}" data-n="${n}" title="${L('سند التحصيل مش موجود', 'Receipt is missing')}">${L('⚠ مالوش سند — رجّعه', '⚠ No receipt — reopen')}</button>` : ''))}</tr>`; });
  modal(`${esc(cu?.name || '')} · ${esc(c.pid)} ${esc(u?.code || '')}`, `<div class="kpis">${kpi(L('قيمة العقد', 'Contract value'), M(s.total), `${L('عقد رقم', 'No.')} ${esc(c.doc || '')} · ${D(c.date)}`, true)}${kpi(L('المحصّل', 'Collected'), M(s.paid))}${kpi(L('المتبقي', 'Remaining'), M(s.rest))}${kpi(L('المتأخر', 'Overdue'), `<span class="${s.overdue ? 'bad' : ''}">${N(s.overdue)}</span>`)}</div>
    ${c.status === 'cancelled' ? `<div class="alert">${L('العقد مفسوخ بتاريخ', 'Cancelled on')} ${D(c.cancelDate)} — ${esc(c.cancelNote || '')}</div>` : ''}
    ${c.delivered ? `<div class="alert g">${L('تم التسليم بتاريخ', 'Delivered on')} ${D(c.delivered)}</div>` : ''}
    ${table([{ h: '#' }, { h: L('الاستحقاق', 'Due') }, { h: L('النوع', 'Type') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('طريقة السداد', 'Method') }, { h: L('السند', 'Instrument') }, { h: L('الحالة', 'Status') }, { h: '' }], rows, '', 'stack')}
    <p class="note" style="margin-top:10px">${(c.amend || []).map(a => `${L('ملحق', 'Amendment')} ${D(a.d)}: ${esc(a.t)} (${N(a.v)})`).join('<br>')}</p>`,
    `${live && CAN.approve && c.st !== 'approved' ? `<button class="btn" data-ap>${L('اعتماد', 'Approve')}</button>` : ''}
     ${live ? `${attBtn('contracts', c)}<button class="btn" data-act="penContract" data-id="${esc(c.id)}">${L('غرامة التأخير', 'Late penalty')}${c.pen?.mode ? ` (${c.pen.mode === 'off' ? L('معفى', 'exempt') : N(c.pen.rate) + '%'})` : ''}</button><button class="btn" data-var ${CAN.write ? '' : 'disabled'}>${L('ملحق تعديل', 'Variation')}</button><button class="btn" data-del ${CAN.write && !c.delivered ? '' : 'disabled'} title="${s.canDeliver ? '' : L('لا يمكن التسليم قبل سداد كل المستحق ووديعة الصيانة', 'Handover needs all due installments and the maintenance deposit paid')}">${L('تسليم الوحدة', 'Hand over')}</button><button class="btn" data-cx ${CAN.write ? '' : 'disabled'}>${L('فسخ / تنازل', 'Cancel / transfer')}</button>` : ''}`,
    f => {
      f.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => payInst(c.id, +b.dataset.pay));
      const ap = f.querySelector('[data-ap]'); if (ap) ap.onclick = async () => { await setStatus('contracts', c.id, 'approved'); openContract(c.id); };
      const dv = f.querySelector('[data-del]'); if (dv) dv.onclick = async () => {
        if (!s.canDeliver) return toast(L('لا يمكن التسليم: يوجد مستحق غير مسدد أو وديعة صيانة', 'Cannot hand over: unpaid dues or maintenance deposit'));
        const { id: _i, by: _b, at: _a, ...d } = get('contracts', c.id); await save('contracts', c.id, { ...d, delivered: TODAY }, 'deliver'); openContract(c.id);
      };
      const vr = f.querySelector('[data-var]'); if (vr) vr.onclick = () => variation(c.id);
      const cx = f.querySelector('[data-cx]'); if (cx) cx.onclick = () => cancelContract(c.id);
    });
}
function payInst(cid, n) {
  const c = get('contracts', cid), i = c.inst[n];
  modal(L('تحصيل قسط', 'Collect installment'), `<p class="sub">${esc(get('customers', c.cust)?.name || '')} · ${lab(KINDS, i.k)} · ${D(i.d)} · ${M(i.a)}</p><div class="fg">
    ${fld('amount', L('المبلغ المحصّل (يمكن تقسيم القسط)', 'Amount collected (can split)'), i.a, 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}
    ${fld('method', L('طريقة التحصيل', 'Method'), optMap(METHODS, i.ins === 'cheque' ? 'cheque' : 'transfer'), 'select')}${fld('acc', L('الحساب / الخزينة', 'Account'), accOpts(), 'select')}
    ${fld('chq', L('رقم الشيك', 'Cheque no.'), '')}${fld('bank', L('بنك الشيك', 'Cheque bank'), '')}${fld('due', L('تاريخ استحقاق الشيك', 'Cheque due date'), i.d, 'date')}
    ${snFld('in')}${fld('doc', L('رقم إيصال التحصيل', 'Receipt no.') + L(' — اختياري', ' — optional'), '')}</div>
    <p class="note">${L('الشيك يدخل الحافظة ويُعتبر القسط تحت التحصيل حتى يُصرف. التحويل والنقدي يُسجَّلان كسند قبض فوراً.', 'A cheque goes to the portfolio and the installment stays pending until it clears. Cash and transfers post a receipt at once.')}</p>`,
    `<button class="btn pri" data-ok>${L('تسجيل', 'Record')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      if (!(o.amount > 0) || o.amount > i.a) return toast(L('المبلغ غير صحيح', 'Invalid amount'));
      const cur = get('contracts', cid); const inst = cur.inst.map(x => ({ ...x }));
      const part = { ...inst[n] };
      if (o.amount < part.a) { inst.splice(n + 1, 0, { ...part, a: part.a - o.amount, m: (part.m ? part.m + ' · ' : '') + L('باقي قسط مقسّم', 'split remainder') }); part.a = o.amount; }
      const party = get('customers', cur.cust)?.name || '';
      if (o.method === 'cheque') {
        const qid = uid('q'); part.s = 'cheque'; part.chq = qid; part.pm = 'bank'; part.ins = 'cheque';
        inst[n] = part; const { id: _i, by: _b, at: _a, ...d } = cur;
        if (!(await save('contracts', cid, { ...d, inst }, 'collect'))) return;
        await save('cheques', qid, { dir: 'in', no: o.chq, bank: o.bank, due: o.due, amount: o.amount, party, status: 'portfolio', contract: cid, inst: n, acc: o.acc, pid: cur.pid, doc: o.doc, rcv: o.date || TODAY });
      } else {
        const tid = uid('t'); part.s = 'paid'; part.pd = o.date; part.tx = tid; part.pm = o.method === 'cash' ? 'cash' : 'bank';
        inst[n] = part; const { id: _i, by: _b, at: _a, ...d } = cur;
        // the receipt is saved FIRST: if it is cancelled (attachments / look-alike question) the installment stays unpaid
        if (!(await save('txns', tid, { date: o.date, dir: 'in', cat: 'sales', sub: part.k === 'penalty' ? 'غرامة تأخير' : part.k === 'down' ? 'مقدم حجز' : part.k === 'delivery' ? 'دفعة استلام' : 'قسط', amount: o.amount, acc: o.acc, pid: cur.pid, party, method: o.method, doc: o.doc, st: 'draft', contract: cid, inst: n }))) return;
        if (!(await save('contracts', cid, { ...d, inst }, 'collect'))) { try { await db.collection('txns').doc(tid).delete(); const m = { ...S.txns }; delete m[tid]; S.txns = m; schedule(); } catch (e) {} return; }
      }
      openContract(cid);
    });
}
function variation(cid) {
  const c = get('contracts', cid);
  modal(L('ملحق تعديل (مساحة / تشطيب خاص)', 'Variation (area / special finishing)'), `<div class="fg">
    ${fld('t', L('الوصف', 'Description'), '', 'text', 'wide req')}${fld('v', L('فرق السعر (+ أو -)', 'Price difference (+/-)'), '', 'number')}
    ${fld('n', L('عدد الأقساط لتوزيع الفرق', 'Spread over installments'), 1, 'number')}${fld('d', L('أول استحقاق', 'First due'), addM(TODAY, 1), 'date')}
    ${fld('wo', L('رقم أمر الشغل للمقاول', 'Contractor work order no.'), '')}</div>`,
    `<button class="btn pri" data-ok>${L('إصدار الملحق', 'Issue')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.t || !o.v) return toast(L('الوصف والقيمة مطلوبين', 'Description and value required'));
      const cur = get('contracts', cid); const { id: _i, by: _b, at: _a, ...d } = cur;
      const n = Math.max(1, o.n | 0), inst = [...cur.inst];
      for (let k = 0; k < n; k++) inst.push({ d: addM(o.d, k * 3), a: Math.round(o.v / n), k: 'variation', m: o.t, pm: 'bank', ins: 'cheque', s: 'due' });
      inst.sort((a, b) => a.d.localeCompare(b.d));
      await save('contracts', cid, { ...d, inst, price: (+cur.price || 0) + o.v, amend: [...(cur.amend || []), { d: TODAY, t: o.t + (o.wo ? ` · WO ${o.wo}` : ''), v: o.v }] }, 'variation');
      openContract(cid);
    });
}
function cancelContract(cid) {
  const c = get('contracts', cid), s = contractStats(c);
  modal(L('فسخ العقد أو التنازل', 'Cancel or transfer contract'), `<div class="fg">
    ${fld('type', L('الإجراء', 'Action'), opt([['cancel', L('فسخ — الوحدة تعود متاحة للبيع', 'Cancel — unit back to available')], ['transfer', L('تنازل لعميل آخر', 'Transfer to another customer')]]), 'select', 'wide')}
    ${fld('to', L('العميل الجديد (للتنازل)', 'New customer (transfer)'), opt([['', '—'], ...list('customers').map(x => [x.id, x.name])]), 'select')}
    ${fld('fee', L('رسوم التنازل', 'Transfer fee'), 0, 'number')}${fld('note', L('السبب / ملاحظات', 'Reason / notes'), '', 'textarea')}</div>
    <div class="calc"><div><span>${L('عمولة مدفوعة سيتم استردادها', 'Paid commission to reclaim')}</span><b class="num">${N(s.cmPaid)}</b></div></div>`,
    `<button class="btn pri" data-ok>${L('تنفيذ', 'Apply')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); const cur = get('contracts', cid); const { id: _i, by: _b, at: _a, ...d } = cur;
      if (o.type === 'transfer') {
        if (!o.to) return toast(L('اختر العميل الجديد', 'Choose the new customer'));
        await save('contracts', cid, { ...d, cust: o.to, amend: [...(cur.amend || []), { d: TODAY, t: L('تنازل من ', 'Transfer from ') + (get('customers', cur.cust)?.name || ''), v: 0 }] }, 'transfer');
        if (o.fee) await save('txns', uid('t'), { date: TODAY, dir: 'in', cat: 'other', sub: L('رسوم تنازل', 'Transfer fee'), amount: o.fee, acc: list('accounts')[0]?.id, pid: cur.pid, party: get('customers', o.to)?.name || '', method: 'cash', doc: 'TR-' + (cur.doc || ''), st: 'draft', contract: cid });
      } else {
        await save('contracts', cid, { ...d, status: 'cancelled', cancelDate: TODAY, cancelNote: o.note }, 'cancel');
        const u = get('units', cur.unit); if (u) { const { id: ui, by: _c, at: _e, ...ud } = u; await save('units', ui, { ...ud, status: 'available' }, 'release'); }
        if (s.cmPaid > 0) await save('txns', uid('t'), { date: TODAY, dir: 'in', cat: 'commission', sub: L('استرداد عمولة', 'Commission reclaim'), amount: s.cmPaid, acc: list('accounts')[0]?.id, pid: cur.pid, party: cur.agent || '', method: 'cash', doc: 'CX-' + (cur.doc || ''), st: 'draft', contract: cid, note: L('مسودة: تُعتمد عند الاسترداد الفعلي', 'Draft until actually reclaimed') });
      }
      openContract(cid);
    });
}
ACT.payComm = el => {
  const c = get('contracts', el.dataset.id), s = contractStats(c);
  modal(L('صرف عمولة', 'Pay commission'), `<div class="fg">${fld('amount', L('المبلغ', 'Amount'), Math.round(s.cmEarned - s.cmPaid), 'number')}${fld('acc', L('الحساب', 'Account'), accOpts(), 'select')}${snFld('out')}${fld('doc', L('رقم سند الصرف', 'Voucher no.') + L(' — اختياري', ' — optional'), '')}</div>`,
    `<button class="btn pri" data-ok>${L('صرف', 'Pay')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      if (await save('txns', uid('t'), { date: TODAY, dir: 'out', cat: 'commission', amount: o.amount, acc: o.acc, pid: c.pid, party: c.agent || '', method: 'transfer', doc: o.doc, st: 'draft', contract: c.id })) dlg().close();
    });
};

/* ================= PARTNERS ================= */
VIEWS.partners = {
  t: ['<b>الشركاء</b> وملاك الأراضي', '<b>Partners</b> & landowners'],
  render() {
    const ps = list('projects').filter(p => (p.shares || []).length).sort((a, b) => a.id.localeCompare(b.id));
    const partners = list('partners');
    const matrix = table([{ h: L('الشريك', 'Partner') }, ...ps.map(p => ({ h: CAN.approve ? `<a href="#" class="drill" data-act="editShares" data-id="${esc(p.id)}" title="${L('تعديل نسب المشروع', 'Edit shares')}">${esc(p.id)} ✎</a>` : esc(p.id), n: 1 }))], partners.map(x => `<tr>${td(`<a href="#" class="drill" data-act="partnerStmt" data-p="${esc(x.id)}" title="${L('كشف حساب الشريك', 'Partner statement')}"><b>${esc(x.name)}</b></a>`)}${ps.map(p => { const s = (p.shares || []).find(s => s.partner === x.id); return td(s ? `<span class="num">${P(s.pct)}</span>` : '<span class="mut">—</span>', 1); }).join('')}</tr>`));
    const pid = Q.ppid && get('projects', Q.ppid) ? Q.ppid : (() => { const n = {}; Object.values(S.txns || {}).forEach(t => { n[t.pid] = (n[t.pid] || 0) + 1; }); return [...ps].sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0))[0]?.id; })();
    const rows = pid ? partnerRows(pid) : [];
    const p = get('projects', pid);
    const mCard = `<div class="card"><h2>${L('مصفوفة نسب الشراكة', 'Partnership matrix')}</h2><p class="sub">${L('نسب مستقلة لكل مشروع. اضغط على كود المشروع ✎ أو اختار المشروع من «تعديل نسب مشروع…» فوق.', 'Each project has its own shares. Click a project code ✎ to edit.')}</p>${matrix || empty(L('لا يوجد شركاء', 'No partners'))}</div>`;
    return `<div class="card"><div class="bar"><span class="grow"></span>${wbtn('bulkLP', L('إدخال جماعي (أرض وشركاء)', 'Bulk land & partners'), '', '')}${wbtn('partnerTx', L('مسحوبات / إيداع شريك', 'Partner draw / deposit'), '', '')}${impBtn('shares')}${wbtn('editPartner', L('+ شريك', '+ Partner'), '', '')}${CAN.owner ? `<button class="btn" data-act="mergePartners">${L('دمج شريكين', 'Merge partners')}</button>` : ''}${wbtn('interco', L('تسوية بين المشروعات', 'Inter-project settlement'), '', '')}<select data-chg="shPick" style="max-width:220px" ${CAN.approve ? '' : 'disabled'}><option value="">${L('تعديل نسب مشروع…', 'Edit shares of…')}</option>${projOpts('', x => x.sector !== 'hq')}</select></div></div>
    ${typeof pstTop === 'function' ? pstTop() : ''}
    ${policyCard()}
    ${pid ? `<div class="card"><div class="bar"><h2 class="grow">${L('كشف حساب الشركاء', 'Partner statement')}</h2><select style="max-width:280px" data-chg="ppid">${projOpts(pid, x => (x.shares || []).length)}</select></div>
      <p class="sub">${L('نصيب كل شريك = نسبته × صافي التدفق التشغيلي للمشروع (بعد عمولة الشركة ونصيب المشروع من مصروفات الإدارة العامة وحصة مالك الأرض). الرصيد = النصيب + الإيداعات − المسحوبات.', "Each partner's share = their % × the project's operating net cash (after the landowner's share). Balance = share + deposits − withdrawals.")}</p>
      ${table([{ h: L('الشريك', 'Partner') }, { h: '%', n: 1 }, { h: L('الإيداعات', 'Deposits'), n: 1 }, { h: L('المسحوبات', 'Withdrawals'), n: 1 }, { h: L('صافي حركة الشريك', 'Net partner flow'), n: 1 }, { h: L('النصيب من التشغيل', 'Operating share'), n: 1 }, { h: L('الرصيد له / (عليه)', 'Balance due to / (from)'), n: 1 }],
        rows.map(r => `<tr>${td(`<a href="#" class="drill" data-act="partnerStmt" data-p="${esc(r.partner)}" title="${L('كشف حساب الشريك', 'Partner statement')}"><b>${esc(get('partners', r.partner)?.name || r.partner)}</b></a>`)}${td(`<span class="num">${P(r.pct)}</span>`, 1)}${td(M(r.dep), 1)}${td(M(r.wd), 1)}${td(`<span class="num ${r.dep - r.wd < 0 ? 'bad' : ''}">${N(r.dep - r.wd)}</span>`, 1)}${td(M(r.share), 1)}${td(`<span class="num ${r.bal < 0 ? 'bad' : 'br'}">${N(r.bal)}</span>`, 1)}</tr>`),
        `${td(L('الإجمالي', 'Total'))}${td('')}${td(M(sum(rows, r => r.dep)), 1)}${td(M(sum(rows, r => r.wd)), 1)}${td(M(sum(rows, r => r.dep - r.wd)), 1)}${td(M(sum(rows, r => r.share)), 1)}${td(M(sum(rows, r => r.bal)), 1)}`, 'stack')}
      ${p?.loPct ? `<div class="alert g" style="margin-top:10px">${L('حصة مالك الأرض', 'Landowner share')} ${esc(p.lo || '')} (${P(p.loPct)}) ${L('من صافي التدفق التشغيلي', 'of operating net cash')}: ${M(sum(list('txns').filter(t => t.pid === pid && t.cat !== 'partners'), t => (t.dir === 'in' ? 1 : -1) * egp(t)) * p.loPct / 100)}</div>` : ''}</div>` : ''}
    ${mCard}`;
  }
};
ACT.ppid = el => { Q.ppid = el.value; render(); };
ACT.editPartner = () => modal(L('شريك جديد', 'New partner'), `<div class="fg">${fld('name', L('الاسم', 'Name'), '', 'text', 'req')}${fld('code', L('كود قصير (إنجليزي)', 'Short id (latin)'), '')}${fld('kind', L('النوع', 'Kind'), opt([['person', L('فرد', 'Individual')], ['company', L('شركة', 'Company')], ['landowner', L('مالك أرض', 'Landowner')]], 'person'), 'select')}</div>`,
  `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const o = readForm(f); if (!o.name) return; if (await save('partners', (o.code || uid('p')).replace(/[^\w.\-]/g, '-'), { name: o.name, kind: o.kind || 'person' })) dlg().close();
  });
ACT.interco = () => modal(L('تسوية / قرض بين المشروعات', 'Inter-project loan'), `<p class="sub">${L('تُسجَّل كقرض بيني: خروج من مشروع ودخول لآخر، ولا تؤثر على إيرادات أي منهما.', 'Recorded as an internal loan: out of one project, into another, without touching either income statement.')}</p><div class="fg">
  ${fld('from', L('من مشروع', 'From project'), projOpts(), 'select')}${fld('to', L('إلى مشروع', 'To project'), projOpts(), 'select')}${fld('amount', L('المبلغ', 'Amount'), '', 'number')}
  ${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('acc', L('الحساب', 'Account'), accOpts(), 'select')}${snFld('')}${fld('doc', L('رقم المستند', 'Document no.') + L(' — اختياري', ' — optional'), '')}</div>`,
  `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const o = readForm(f); if (!o.amount || o.from === o.to) return toast(L('راجع البيانات', 'Check the inputs'));
    const base = { date: o.date, cat: 'interco', amount: o.amount, acc: o.acc, method: 'transfer', doc: o.doc, st: 'draft' };
    await save('txns', uid('t'), { ...base, dir: 'out', pid: o.from, party: o.to }); await save('txns', uid('t'), { ...base, dir: 'in', pid: o.to, party: o.from }); dlg().close();
  });

/* ================= MALLS & TAX ================= */
VIEWS.malls = {
  t: ['<b>المولات</b> والضرائب', '<b>Malls</b> & tax'],
  render() {
    const t = curTab('malls', 'leases');
    return tabs('malls', [['leases', L('عقود الإيجار', 'Leases')], ['inv', L('الفواتير', 'Invoices')], ['cam', L('مصروفات التشغيل (CAM)', 'Service charges (CAM)')], ['tax', L('الموقف الضريبي', 'Tax position')]]) + this[t]();
  },
  leases() {
    const ls = list('leases');
    return `<div class="bar"><span class="grow"></span>${impBtn('leases')}${wbtn('editLease', L('+ عقد إيجار', '+ Lease'))}</div>
    ${ls.length ? table([{ h: L('المستأجر', 'Tenant') }, { h: L('المشروع / الوحدة', 'Project / unit') }, { h: L('النموذج', 'Model') }, { h: L('الإيجار الشهري', 'Monthly rent'), n: 1 }, { h: L('الزيادة السنوية', 'Annual increase'), n: 1 }, { h: L('من / إلى', 'From / to') }, { h: L('تأمين + ديكور', 'Deposit + fit-out'), n: 1 }, { h: '' }],
      ls.map(l => `<tr>${td(`<b>${esc(l.tenant)}</b>`)}${td(`${esc(l.pid)} · ${esc(get('units', l.unit)?.code || '')}`)}${td(lab(LEASE_M, l.model))}${td(M(currentRent(l)), 1)}${td(`<span class="num">${P(l.esc)}</span>`, 1)}${td(`${D(l.start)} → ${D(l.end)}`)}${td(M((+l.dep || 0) + (+l.fit || 0)), 1)}
      ${td(`<button class="btn sm" data-act="editLease" data-id="${esc(l.id)}" ${CAN.write ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button> <button class="btn sm" data-act="newInvoice" data-id="${esc(l.id)}" ${CAN.write ? '' : 'disabled'}>${L('فاتورة', 'Invoice')}</button>`)}</tr>`), '', 'stack')
      : empty(L('لا توجد عقود إيجار بعد. أضف المستأجرين لمول لينك أو وحدات الجزيرة.', 'No leases yet. Add tenants for Link Mall or the Al Jazira offices.'))}`;
  },
  inv() {
    const vs = list('invoices').sort((a, b) => (b.period || '').localeCompare(a.period || ''));
    return vs.length ? table([{ h: L('الفترة', 'Period') }, { h: L('المستأجر', 'Tenant') }, { h: L('الإيجار', 'Rent'), n: 1 }, { h: 'CAM', n: 1 }, { h: L('مرافق', 'Utilities'), n: 1 }, { h: L('ق.م 14%', 'VAT 14%'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: 'ETA' }, { h: L('الحالة', 'Status') }, { h: '' }],
      vs.map(v => `<tr>${td(`<span class="num">${esc(v.period)}</span>`)}${td(esc(get('leases', v.lease)?.tenant || ''))}${td(M(v.rent), 1)}${td(M(v.cam), 1)}${td(M(v.util), 1)}${td(M(v.vat), 1)}${td(`<b>${M(v.total)}</b>`, 1)}${td(v.eta ? `<span class="pill ok num">${esc(String(v.eta).slice(0, 10))}</span>` : `<span class="pill warn">${L('لم يُرسل', 'Not sent')}</span>`)}${td(v.status === 'paid' ? `<span class="pill ok">${L('محصّلة', 'Paid')}</span>` : `<span class="pill ${v.due < TODAY ? 'bad' : 'mut'}">${L('مستحقة', 'Open')}</span>`)}
      ${td(`${v.status !== 'paid' ? `<button class="btn sm" data-act="collectInv" data-id="${esc(v.id)}" ${CAN.write ? '' : 'disabled'}>${L('تحصيل', 'Collect')}</button>` : ''} <button class="btn sm" data-act="etaInv" data-id="${esc(v.id)}" ${CAN.write ? '' : 'disabled'}>UUID</button>`)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td(M(sum(vs, v => v.rent)), 1)}${td(M(sum(vs, v => v.cam)), 1)}${td(M(sum(vs, v => v.util)), 1)}${td(M(sum(vs, v => v.vat)), 1)}${td(M(sum(vs, v => v.total)), 1)}${td('')}${td('')}${td('')}`, 'stack')
      + `<p class="note" style="margin-top:8px">${L('الإرسال لبوابة مصلحة الضرائب (ETA) يتم من منظومة الفاتورة الإلكترونية، ثم يُسجّل رقم UUID هنا. الربط المباشر (API) يحتاج سيرفر وتوقيع إلكتروني ولا يعمل من هذه الصفحة.', 'Invoices are submitted on the ETA e-invoicing portal and the UUID is recorded here. A direct API link needs a server and a signing token and cannot run from this page.')}</p>`
      : empty(L('لا توجد فواتير. أصدر فاتورة من عقد الإيجار.', 'No invoices. Issue one from a lease.'));
  },
  cam() {
    const malls = list('projects').filter(p => p.sector === 'mall' || p.sector === 'admin');
    const pid = Q.campid && get('projects', Q.campid) ? Q.campid : malls[0]?.id;
    const per = Q.camper || TODAY.slice(0, 7);
    const exp = list('cam').filter(x => x.pid === pid && x.period === per);
    const leases = list('leases').filter(l => l.pid === pid && l.active !== false);
    const units = leases.map(l => ({ l, area: +get('units', l.unit)?.area || +l.area || 0 }));
    const tA = sum(units, u => u.area) || 1, tE = sum(exp, e => e.amount);
    return `<div class="bar"><select style="max-width:260px" data-chg="campid">${projOpts(pid, p => p.sector === 'mall' || p.sector === 'admin')}</select><input type="month" value="${esc(per)}" style="max-width:180px" data-chg="camper"><span class="grow"></span>${wbtn('addCam', L('+ مصروف تشغيل', '+ Service cost'), `data-id="${esc(pid || '')}"`)}</div>
    <div class="grid2"><div class="card"><h2>${L('بنود التشغيل للفترة', 'Service costs this period')}</h2>${exp.length ? table([{ h: L('البند', 'Item') }, { h: L('المبلغ', 'Amount'), n: 1 }], exp.map(e => `<tr>${td(esc(e.item))}${td(M(e.amount), 1)}</tr>`), `${td(L('الإجمالي', 'Total'))}${td(M(tE), 1)}`) : empty(L('لا توجد بنود (أمن، نظافة، تكييف مركزي، مصاعد، كهرباء مشاع، مياه مبردة…)', 'No items (security, cleaning, chilled water, lifts, common power…)'))}</div>
    <div class="card"><h2>${L('التوزيع على الوحدات حسب المساحة', 'Allocation by area')}</h2>${units.length ? table([{ h: L('المستأجر', 'Tenant') }, { h: L('المساحة', 'Area'), n: 1 }, { h: '%', n: 1 }, { h: L('النصيب', 'Share'), n: 1 }], units.map(u => `<tr>${td(esc(u.l.tenant))}${td(M(u.area), 1)}${td(`<span class="num">${P(u.area / tA * 100)}</span>`, 1)}${td(M(tE * u.area / tA), 1)}</tr>`)) : empty(L('لا توجد وحدات مؤجرة في هذا المشروع', 'No leased units in this project'))}
    <p class="note">${L('النصيب يُضاف تلقائياً لفاتورة الشهر عند إصدارها.', "The share is added to the month's invoice automatically.")}</p></div></div>`;
  },
  tax() {
    const vs = list('invoices'), cs = list('certs').filter(c => c.st === 'approved');
    const out = sum(vs, v => v.vat), inp = sum(cs, c => c.vatA), wht = sum(cs, c => c.whtA);
    const paidTax = sum(PTX().filter(t => t.cat === 'tax' && t.dir === 'out'), t => t.amount);
    return `<div class="kpis">${kpi(L('ضريبة المخرجات 14%', 'Output VAT 14%'), M(out), L('حساب 220401', 'Account 220401'))}${kpi(L('ضريبة المدخلات', 'Input VAT'), M(inp), L('حساب 1207', 'Account 1207'))}${kpi(L('صافي ق.م المستحق', 'Net VAT payable'), M(out - inp), '', true)}${kpi(L('خصم وتحصيل من المنبع', 'Withholding tax'), M(wht), L('حساب 220402 · يورّد ربع سنوياً', 'Account 220402 · paid quarterly'))}${kpi(L('المسدد للمصلحة', 'Paid to the authority'), M(paidTax))}</div>
    <div class="card"><h2>${L('الفصل الضريبي', 'Taxable vs non-taxable')}</h2><p class="sub">${L('بيع الوحدات السكنية معفى غالباً من القيمة المضافة؛ الوحدات التجارية والإدارية والإيجارات والخدمات خاضعة 14%.', 'Residential unit sales are usually VAT-exempt; commercial and office units, rents and services carry 14%.')}</p>
    ${table([{ h: L('النشاط', 'Activity') }, { h: L('الأساس', 'Base'), n: 1 }, { h: L('الضريبة', 'Tax'), n: 1 }], [
      `<tr>${td(L('إيجارات وخدمات المول (خاضع)', 'Mall rent & services (taxable)'))}${td(M(sum(vs, v => v.rent + v.cam + v.util)), 1)}${td(M(out), 1)}</tr>`,
      `<tr>${td(L('مستخلصات المقاولين (خصم منبع)', 'Contractor certificates (WHT)'))}${td(M(sum(cs, c => c.gross)), 1)}${td(M(wht), 1)}</tr>`,
      `<tr>${td(L('مبيعات وحدات سكنية (معفاة)', 'Residential sales (exempt)'))}${td(M(sum(PTX().filter(t => t.cat === 'sales' && get('projects', t.pid)?.sector === 'res'), egp)), 1)}${td(M(0), 1)}</tr>`])}</div>`;
  }
};
ACT.campid = el => { Q.campid = el.value; render(); };
ACT.camper = el => { Q.camper = el.value; render(); };
function currentRent(l) { const yrs = l.start ? Math.max(0, Math.floor(daysBetween(l.start, TODAY) / 365)) : 0; return (+l.rent || 0) * Math.pow(1 + (+l.esc || 0) / 100, yrs); }
ACT.editLease = el => {
  const l = get('leases', el.dataset.id) || { model: 'fixed', esc: 0, start: TODAY };
  modal(l.id ? L('تعديل عقد إيجار', 'Edit lease') : L('عقد إيجار جديد', 'New lease'), `<div class="fg">
    ${fld('tenant', L('المستأجر', 'Tenant'), l.tenant, 'text', 'req')}${fld('pid', L('المشروع', 'Project'), projOpts(l.pid, p => p.sector !== 'res'), 'select')}
    ${fld('unit', L('الوحدة', 'Unit'), opt([['', '—'], ...list('units').filter(u => u.type !== 'res').map(u => [u.id, `${u.pid} · ${u.code}`])], l.unit), 'select')}${fld('area', L('المساحة م² (لو بدون وحدة)', 'Area m² (if no unit)'), l.area, 'number')}
    ${fld('model', L('نموذج التعاقد', 'Model'), optMap(LEASE_M, l.model), 'select')}${fld('rent', L('الإيجار الشهري الأساسي', 'Base monthly rent'), l.rent, 'number')}
    ${fld('share', L('نسبة من المبيعات %', 'Revenue share %'), l.share, 'number')}${fld('esc', L('الزيادة السنوية %', 'Annual increase %'), l.esc, 'number')}
    ${fld('start', L('بداية العقد', 'Start'), l.start, 'date')}${fld('end', L('نهاية العقد', 'End'), l.end, 'date')}
    ${fld('dep', L('تأمين الإيجار', 'Rent deposit'), l.dep, 'number')}${fld('fit', L('تأمين الديكور (Fit-out)', 'Fit-out deposit'), l.fit, 'number')}
    ${fld('meter', L('سعر وحدة العداد الفرعي', 'Sub-meter unit rate'), l.meter, 'number')}${fld('whtX', L('خصم من المنبع 3%', 'Withholding tax 3%'), `<option value="">${L('المستأجر بيخصم 3% (رصيد ضريبي لكراون)', 'Tenant withholds 3% (tax credit)')}</option><option value="1" ${l.whtX ? 'selected' : ''}>${L('معفي — شهادة مبسطة / لا يخصم', 'Exempt — simplified regime')}</option>`, 'select')}
    ${fld('snag', L('ملاحظات التسليم (Snag list)', 'Snag list'), l.snag, 'textarea')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.tenant) return toast(L('اسم المستأجر مطلوب', 'Tenant is required'));
      const id = l.id || uid('l');
      if (await save('leases', id, { ...o, active: true })) {
        const u = get('units', o.unit); if (u && u.status !== 'leased') { const { id: ui, by: _b, at: _a, ...ud } = u; await save('units', ui, { ...ud, status: 'leased' }); }
        dlg().close();
      }
    });
};
ACT.collectInv = el => {
  const v = get('invoices', el.dataset.id);
  const net = +(v.net ?? v.total) || 0;
  modal(L('تحصيل فاتورة', 'Collect invoice'), `<p class="sub">${L('الفاتورة', 'Invoice')} ${M(v.total)}${v.wht ? ` − ${L('خصم من المنبع', 'WHT')} ${M(v.wht)} = ${L('الصافي', 'net')} <b>${M(net)}</b>` : ''} ${cur()}</p><div class="fg">${fld('amt', L('المبلغ اللي دخل الحساب فعلًا', 'Amount actually received'), net, 'number')}${fld('acc', L('الحساب', 'Account'), accOpts(), 'select')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('method', L('الطريقة', 'Method'), optMap(METHODS, 'transfer'), 'select')}${snFld('in')}${fld('doc', L('رقم الإيصال', 'Receipt no.') + L(' — اختياري', ' — optional'), '')}</div>`,
    `<button class="btn pri" data-ok>${L('تحصيل', 'Collect')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      const { id, by: _b, at: _a, ...d } = get('invoices', v.id);
      if (!(await save('txns', uid('t'), { date: o.date, dir: 'in', cat: 'rent', amount: +o.amt || net, acc: o.acc, pid: v.pid, party: get('leases', v.lease)?.tenant, method: o.method, doc: o.doc, st: 'draft', invoice: v.id, vat: v.vat, whtA: +v.wht || 0, sub: L('إيجار', 'Rent') + ' ' + (v.period || ''), note: v.wht ? L(`فاتورة ${N(v.total)} (منها ض.ق.م ${N(v.vat)}) − خصم من المنبع ${N(v.wht)} رصيد ضريبي`, `Invoice ${N(v.total)} − WHT ${N(v.wht)}`) : '' }))) return;
      await save('invoices', v.id, { ...d, status: 'paid', paid: o.date }, 'collect');
      dlg().close();
    });
};
ACT.etaInv = el => {
  const v = get('invoices', el.dataset.id);
  modal(L('رقم الفاتورة الإلكترونية (UUID)', 'E-invoice UUID'), `<div class="fg">${fld('eta', 'UUID', v.eta, 'text', 'wide')}</div>`, `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const { id, by: _b, at: _a, ...d } = get('invoices', v.id); if (await save('invoices', v.id, { ...d, eta: readForm(f).eta.trim() }, 'eta')) dlg().close();
  });
};
ACT.addCam = el => modal(L('مصروف تشغيل مشترك', 'Shared service cost'), `<div class="fg">${fld('item', L('البند', 'Item'), '', 'text', 'req')}${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('period', L('الشهر', 'Month'), Q.camper || TODAY.slice(0, 7), 'month')}</div>`,
  `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const o = readForm(f); if (!o.item || !o.amount) return; if (await save('cam', uid('m'), { ...o, pid: el.dataset.id })) dlg().close();
  });

/* ---------- company fee & head-office allocation policy ---------- */
function policyCard() {
  const pol = POLICY(), w = allocWeights(), hq = sum(hqCosts(), egp), fees = companyFees();
  const withFee = list('projects').filter(p => +p.feePct);
  return `<div class="card"><div class="bar" style="margin:0"><h2 class="grow">${L('عمولة الشركة وتحميل مصروفات الإدارة العامة', 'Company fee & head-office cost allocation')}</h2>${CAN.owner ? `<button class="btn" data-act="editPolicy">${L('تعديل السياسة', 'Edit policy')}</button>` : ''}</div>
    <div class="kpis" style="margin-top:10px">${kpi(L('عمولات الشركة المستحقة من المشروعات', 'Company fees earned from projects'), M(fees), withFee.length ? withFee.map(p => `${esc(p.id)} ${P(p.feePct)}`).join(' · ') : L('حدد النسبة من «تعديل المشروع»', 'Set the % in “Edit project”'))}
    ${kpi(L('مصروفات الإدارة العامة (HQ)', 'Head-office costs (HQ)'), M(hq), L('إداري ومتنوع وإيجارات بدون مشروع أو على مشروع الإدارة', 'Admin, other and rent with no project or on the HQ project'))}
    ${kpi(L('سياسة التحميل', 'Allocation policy'), `<span style="font-size:15px">${esc(L(ALLOC[pol.alloc][0], ALLOC[pol.alloc][1]))}</span>`, Object.keys(w).length ? `${Object.keys(w).length} ${L('مشروع', 'projects')}` : '')}</div>
    ${Object.keys(w).length ? table([{ h: L('المشروع', 'Project') }, { h: L('النسبة', 'Share'), n: 1 }, { h: L('المحمّل عليه', 'Charged'), n: 1 }], Object.entries(w).sort((a, b) => b[1] - a[1]).map(([pid, f]) => `<tr>${td(`<b>${esc(pid)}</b> ${pname(pid)}`)}${td(P(f * 100), 1)}${td(M(hq * f), 1)}</tr>`), `${td(L('الإجمالي', 'Total'))}${td(P(100), 1)}${td(M(hq), 1)}`) : ''}</div>`;
}
ACT.editPolicy = () => {
  const pol = POLICY(), ps = list('projects').filter(p => p.sector !== 'hq').sort((a, b) => a.id.localeCompare(b.id));
  modal(L('سياسة تحميل مصروفات الإدارة العامة', 'Head-office allocation policy'), `<div class="fg">${fld('alloc', L('طريقة التحميل على المشروعات', 'Allocation method'), optMap(ALLOC, pol.alloc), 'select')}
    <label class="f wide">${L('مشروع الإدارة العامة', 'Head-office project')}<select name="hq"><option value="">${L('— الحركات بدون مشروع فقط —', '— movements with no project only —')}</option>${projOpts(list('projects').find(p => p.sector === 'hq')?.id || '')}</select><span class="note">${L('المشروع ده بيتعلّم «إدارة عامة»، ومصروفاته الإدارية بتتحمل على باقي المشروعات حسب الطريقة.', 'This project is marked “head office”; its admin costs are spread over the others by the method.')}</span></label>
    <label class="f wide">${L('النسب اليدوية (لو الطريقة «نسب يدوية»): سطر لكل مشروع  كود:نسبة', 'Manual %: one line per project  code:percent')}<textarea name="pct">${esc(ps.filter(p => pol.pct?.[p.id]).map(p => `${p.id}:${pol.pct[p.id]}`).join('\n'))}</textarea></label></div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), pct = {};
        String(o.pct || '').split('\n').map(l => l.split(':')).filter(a => a.length === 2 && get('projects', a[0].trim())).forEach(([a, b]) => { pct[a.trim()] = +b || 0; });
        const cur = list('projects').find(p => p.sector === 'hq');
        if (cur && cur.id !== o.hq) { const { id, by, at, ...d } = cur; await save('projects', id, { ...d, sector: d.sector0 || 'admin' }); }
        if (o.hq && cur?.id !== o.hq) { const { id, by, at, ...d } = get('projects', o.hq); await save('projects', id, { ...d, sector0: d.sector, sector: 'hq' }); }
        if (await save('settings', 'policy', { alloc: o.alloc, pct })) { dlg().close(); log('policy', 'settings', 'policy', { alloc: o.alloc }); }
      };
    });
};
