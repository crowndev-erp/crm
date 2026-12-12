'use strict';
/* ================= Purchasing: requisition (site) → PM approval → quotations → purchase order (existing PO → GRN → invoice flow)
                     Mall maintenance tickets ================= */
// purch: {kind:'pr', pid, mat, uom, qty, need, note, st:'pending_pm'|'approved'|'rejected'|'ordered', req, ap, quotes:[{vendor, price, days, note}], pick, po}
const PR_ST = { pending_pm: ['عند مدير المشروع', 'With PM', 'warn'], approved: ['معتمد — محتاج عروض أسعار', 'Approved — needs quotes', 'warn'], ordered: ['اتعمله أمر شراء', 'PO issued', 'ok'], rejected: ['مرفوض', 'Rejected', 'bad'] };
function purchNotifs() {
  const out = [], pm = typeof canPm === 'function' && canPm(), fin = typeof canFin === 'function' ? canFin() : CAN.approve;
  const p = list('purch').filter(x => x.kind === 'pr');
  if (pm) { const n = p.filter(x => x.st === 'pending_pm').length; if (n) out.push(['🛒', L(`${N(n)} طلب شراء مستني اعتماد مدير المشروع`, `${n} purchase requests awaiting PM`), '#projects/purch']); }
  if (fin || CAN.write) { const n = p.filter(x => x.st === 'approved').length; if (n) out.push(['🛒', L(`${N(n)} طلب شراء معتمد مستني عروض أسعار / أمر شراء`, `${n} approved requests need a PO`), '#projects/purch']); }
  const t = list('tickets').filter(x => !['done', 'closed'].includes(x.st)); if (t.length && (CAN.write)) out.push(['🛠', L(`${N(t.length)} بلاغ صيانة مفتوح`, `${t.length} open maintenance tickets`), '#malls/maint']);
  return out;
}
VIEWS.purch = {
  t: ['<b>المشتريات</b> — طلبات وعروض أسعار وأوامر شراء', '<b>Purchasing</b>'],
  render() {
    const f = Q.prF || 'open', pid = Q.prP || '';
    let ps = list('purch').filter(x => x.kind === 'pr' && (!pid || x.pid === pid)).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    if (f === 'open') ps = ps.filter(x => x.st === 'pending_pm' || x.st === 'approved'); else if (f) ps = ps.filter(x => x.st === f);
    const pos = list('certs').filter(c => c.kind === 'po' && (!pid || c.pid === pid));
    return `<div class="card"><p class="sub">${L('الدورة: الموقع يطلب الخامة ← مدير المشروع يوافق ← المشتريات تجيب عروض أسعار (يفضل 3) وتختار ← «أمر شراء» بيتعمل ويكمّل في «المستخلصات وأوامر الشراء»: استلام بالمخزن (GRN) ← فاتورة المورد ← اعتماد مالي ← صرف.', 'Site request → PM approval → quotations → PO → goods receipt → supplier invoice → payment.')}</p>
      <div class="bar" style="flex-wrap:wrap"><select data-chg="prF" style="max-width:220px">${opt([['open', L('المفتوحة', 'Open')], ['', L('الكل', 'All')], ['pending_pm', lab(PR_ST, 'pending_pm')], ['approved', lab(PR_ST, 'approved')], ['ordered', lab(PR_ST, 'ordered')], ['rejected', lab(PR_ST, 'rejected')]], f)}</select><select data-chg="prP" style="max-width:220px"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select><span class="grow"></span>${wbtn('prNew', L('+ طلب شراء', '+ Purchase request'))}</div></div>
      <div class="kpis">${kpi(L('طلبات عند مدير المشروع', 'Awaiting PM'), N(list('purch').filter(x => x.kind === 'pr' && x.st === 'pending_pm').length))}${kpi(L('معتمدة ومحتاجة أمر شراء', 'Need a PO'), N(list('purch').filter(x => x.kind === 'pr' && x.st === 'approved').length), '', true)}${kpi(L('أوامر شراء لسه ما اتستلمتش', 'POs not received'), N(pos.filter(c => (c.stage || 'po') === 'po').length))}${kpi(L('مستلمة ومستنية فاتورة', 'Received, awaiting invoice'), N(pos.filter(c => c.stage === 'grn').length))}</div>
      ${ps.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('المشروع', 'Project') }, { h: L('الخامة', 'Material') }, { h: L('الكمية', 'Qty'), n: 1 }, { h: L('مطلوبة يوم', 'Needed by') }, { h: L('عروض الأسعار', 'Quotes') }, { h: L('الحالة', 'Status') }, { h: L('طلبها', 'By') }, { h: '' }],
        ps.map(x => { const best = (x.quotes || []).reduce((m, q) => !m || +q.price < +m.price ? q : m, null); return `<tr>${td(D(String(x.at || '').slice(0, 10)))}${td(esc(x.pid))}${td(`<b>${esc(x.mat)}</b>${x.note ? `<br><span class="note">${esc(x.note)}</span>` : ''}`)}${td(`${NQ(x.qty)} ${esc(x.uom || '')}`, 1)}${td(D(x.need))}${td((x.quotes || []).length ? `${N(x.quotes.length)} — ${L('أقل سعر', 'best')} ${M(best.price)} (${esc(get('vendors', best.vendor)?.name || '')})` : '—')}${td(pill(PR_ST, x.st))}${td(esc(uname(x.req)))}
          ${td(x.st === 'pending_pm' && canPm() ? `<button class="btn sm pri" data-act="prAp" data-id="${esc(x.id)}" data-s="approved">${L('اعتماد', 'Approve')}</button> <button class="btn sm ghost" data-act="prAp" data-id="${esc(x.id)}" data-s="rejected">${L('رفض', 'Reject')}</button>` : x.st === 'approved' ? `${wbtn('prQuote', L('عروض الأسعار', 'Quotations'), `data-id="${esc(x.id)}"`, 'sm')}` : x.po ? `<span class="note">${esc(get('certs', x.po)?.doc || L('أمر شراء', 'PO'))}</span>` : '')}</tr>`; }), '', 'stack') : empty(L('مفيش طلبات شراء', 'No purchase requests'))}`;
  }
};
ACT.prF = el => { Q.prF = el.value; render(); }; ACT.prP = el => { Q.prP = el.value; render(); };
ACT.prNew = () => {
  modal(L('طلب شراء خامة', 'Purchase request'), `<div class="fg">${fld('pid', L('المشروع', 'Project'), opt([['', '—']]) + projOpts(Q.prP || ''), 'select')}${fld('mat', L('الخامة', 'Material'), opt([['', '—'], ...(typeof matList === 'function' ? matList() : []).map(([n]) => [n, n])]), 'select')}${fld('qty', L('الكمية', 'Quantity'), '', 'number')}${fld('uom', L('الوحدة', 'Unit'), '')}${fld('need', L('مطلوبة قبل يوم', 'Needed by'), addD(TODAY, 3), 'date')}${fld('note', L('الاستخدام / ملاحظات', 'Use / notes'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('إرسال لمدير المشروع', 'Send to PM')}</button>`, f => { const m = f.querySelector('[name=mat]'); m.onchange = () => { f.querySelector('[name=uom]').value = matUom(m.value) || ''; };
      f.querySelector('[data-ok]').onclick = async () => { const o = readForm(f); if (!o.pid || !o.mat || !(+o.qty > 0)) return toast(L('اختار المشروع والخامة والكمية', 'Project, material and quantity')); const self = canPm();
        if (await save('purch', uid('pr'), { kind: 'pr', pid: o.pid, mat: o.mat, uom: o.uom || matUom(o.mat), qty: +o.qty, need: o.need, note: o.note || '', st: self ? 'approved' : 'pending_pm', req: ME.id || '', ...(self ? { ap: { by: ME.id || '', at: new Date().toISOString(), self: 1 } } : {}), quotes: [] }, 'pr-new')) { dlg().close(); toast(self ? L('اتسجل واتعتمد ✓', 'Saved & approved ✓') : L('الطلب راح لمدير المشروع ✓', 'Sent to the PM ✓')); } }; });
};
ACT.prAp = async el => { const x = get('purch', el.dataset.id); if (!x || x.st !== 'pending_pm' || !canPm()) return; const { id, by: _b, at: _a, ...d } = x; if (await save('purch', id, { ...d, at: x.at, st: el.dataset.s, ap: { by: ME.id || '', at: new Date().toISOString() } }, 'pr-' + el.dataset.s)) toast(el.dataset.s === 'approved' ? L('اتعتمد ✓', 'Approved ✓') : L('اترفض', 'Rejected')); };
ACT.prQuote = el => {
  const x = get('purch', el.dataset.id); if (!x) return; const qs = [...(x.quotes || [])], vs = list('vendors').sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const draw = f => { f.querySelector('#qList').innerHTML = qs.length ? table([{ h: L('المورد', 'Supplier') }, { h: L('سعر الوحدة', 'Unit price'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: L('مدة التوريد', 'Lead time') }, { h: L('ملاحظات', 'Notes') }, { h: L('اختيار', 'Pick') }], qs.map((q, i) => `<tr>${td(`<b>${esc(get('vendors', q.vendor)?.name || '')}</b>`)}${td(M(q.price), 1)}${td(M(q.price * x.qty), 1)}${td(esc(q.days || ''))}${td(esc(q.note || ''))}${td(`<input type="radio" name="pick" value="${i}" ${(x.pick ?? qs.indexOf(qs.reduce((m, y) => +y.price < +m.price ? y : m, qs[0]))) === i ? 'checked' : ''}>`)}</tr>`)) : `<p class="note">${L('ضيف عروض الأسعار — يفضل 3 موردين على الأقل', 'Add quotes — ideally three')}</p>`; };
  modal(`${L('عروض أسعار', 'Quotations')} — ${esc(x.mat)} · ${NQ(x.qty)} ${esc(x.uom || '')} · ${esc(x.pid)}`, `<div id="qList"></div>
    <div class="fg" style="margin-top:10px">${fld('vendor', L('المورد', 'Supplier'), opt([['', '—'], ...vs.map(v => [v.id, v.name])]), 'select')}${fld('price', L('سعر الوحدة', 'Unit price'), '', 'number')}${fld('days', L('مدة التوريد', 'Lead time'), '')}${fld('qnote', L('ملاحظات / شروط الدفع', 'Notes / terms'), '')}</div><div class="bar"><button class="btn" type="button" id="qAdd">${L('+ إضافة العرض', '+ Add quote')}</button></div>
    <div class="fg">${fld('vat', L('ق.م %', 'VAT %'), 14, 'number')}${fld('wht', L('خصم منبع %', 'WHT %'), (typeof TAXS === 'function' ? TAXS().whtSup : 1), 'number')}</div>`,
    `<button class="btn" data-sv>${L('حفظ العروض', 'Save quotes')}</button><button class="btn pri" data-ok>${L('إنشاء أمر شراء بالعرض المختار', 'Create PO from the chosen quote')}</button>`, f => {
      draw(f);
      f.querySelector('#qAdd').onclick = () => { const o = readForm(f); if (!o.vendor || !(+o.price > 0)) return toast(L('اختار المورد واكتب السعر', 'Supplier and price')); qs.push({ vendor: o.vendor, price: +o.price, days: o.days || '', note: o.qnote || '', by: ME.id || '', at: new Date().toISOString() }); ['price', 'days', 'qnote'].forEach(k => f.querySelector(`[name=${k}]`).value = ''); draw(f); };
      const keep = async extra => { const cur = get('purch', x.id), { id, by: _b, at: _a, ...d } = cur; return save('purch', id, { ...d, at: cur.at, quotes: qs, ...(extra || {}) }, 'pr-quotes'); };
      f.querySelector('[data-sv]').onclick = async () => { if (await keep()) toast(L('اتحفظ ✓', 'Saved ✓')); };
      f.querySelector('[data-ok]').onclick = async () => {
        const i = +(f.querySelector('[name=pick]:checked')?.value ?? -1), q = qs[i]; if (!q) return toast(L('ضيف واختار عرض', 'Add and pick a quote'));
        const best = Math.min(...qs.map(y => +y.price)); if (+q.price > best && !(await askYesNo(L('العرض المختار مش الأرخص. تكمل وتسجّل السبب في الملاحظات؟', 'The chosen quote is not the cheapest. Continue?')))) return;
        const o = readForm(f), cid = uid('r');
        if (await save('certs', cid, { kind: 'po', stage: 'po', vendor: q.vendor, pid: x.pid, desc: `${x.mat} — ${L('طلب شراء', 'PR')}`, mat: x.mat, uom: x.uom, qty: x.qty, rate: q.price, gross: Math.round(q.price * x.qty), vat: +o.vat || 0, wht: +o.wht || 0, adv: 0, ret: 0, date: TODAY, pr: x.id, st: 'draft' }, 'po-from-pr')) {
          await keep({ st: 'ordered', pick: i, po: cid }); dlg().close(); toast(L('اتعمل أمر الشراء ✓ — كمّله من «المستخلصات وأوامر الشراء»', 'PO created ✓'));
        }
      };
    });
};
/* ---------- mall maintenance tickets ---------- */
const TK_CAT = ['كهرباء', 'سباكة', 'تكييف', 'مصاعد وسلالم', 'نظافة', 'أمن', 'إطفاء وسلامة', 'دهانات وتشطيب', 'أخرى'];
const TK_ST = { open: ['جديد', 'New', 'warn'], assigned: ['اتحدد المسؤول', 'Assigned', 'warn'], doing: ['جاري التنفيذ', 'In progress', 'warn'], done: ['اتنفذ', 'Done', 'ok'], closed: ['مقفول', 'Closed', 'ok'] };
const TK_PR = { low: ['عادي', 'Low', ''], mid: ['متوسط', 'Medium', 'warn'], high: ['عاجل', 'Urgent', 'bad'] };
VIEWS.maint = {
  t: ['<b>صيانة المول</b> — البلاغات', '<b>Mall maintenance</b>'],
  render() {
    const f = Q.tkF || 'open', mall = Q.tkM || '', malls = list('projects').filter(p => /mall|مول/i.test(`${p.sector || ''} ${p.name || ''}`) || list('leases').some(l => l.pid === p.id));
    let ts = list('tickets').filter(t => !mall || t.pid === mall).sort((a, b) => String(b.opened || '').localeCompare(String(a.opened || '')));
    if (f === 'open') ts = ts.filter(t => !['done', 'closed'].includes(t.st)); else if (f) ts = ts.filter(t => t.st === f);
    const all = list('tickets'), late = all.filter(t => !['done', 'closed'].includes(t.st) && t.due && t.due < TODAY).length;
    return `<div class="bar" style="flex-wrap:wrap"><select data-chg="tkF" style="max-width:180px">${opt([['open', L('المفتوحة', 'Open')], ['', L('الكل', 'All')], ...Object.entries(TK_ST).map(([k, v]) => [k, L(v[0], v[1])])], f)}</select><select data-chg="tkM" style="max-width:220px"><option value="">${L('كل المولات', 'All malls')}</option>${opt(malls.map(p => [p.id, p.name || p.id]), mall)}</select><span class="grow"></span>${wbtn('tkEdit', L('+ بلاغ صيانة', '+ Ticket'))}</div>
      <div class="kpis">${kpi(L('بلاغات مفتوحة', 'Open'), N(all.filter(t => !['done', 'closed'].includes(t.st)).length), '', true)}${kpi(L('متأخرة عن الميعاد', 'Overdue'), N(late))}${kpi(L('عاجلة', 'Urgent'), N(all.filter(t => t.pr === 'high' && !['done', 'closed'].includes(t.st)).length))}${kpi(L('تكلفة الشهر', 'Cost this month'), M(sum(all.filter(t => String(t.closedAt || '').slice(0, 7) === TODAY.slice(0, 7)), t => +t.cost || 0)))}</div>
      ${ts.length ? table([{ h: L('رقم', 'No.') }, { h: L('التاريخ', 'Opened') }, { h: L('المول · الوحدة', 'Mall · unit') }, { h: L('النوع', 'Type') }, { h: L('الوصف', 'Description') }, { h: L('الأولوية', 'Priority') }, { h: L('المسؤول', 'Assignee') }, { h: L('الميعاد', 'Due') }, { h: L('الحالة', 'Status') }, { h: L('التكلفة', 'Cost'), n: 1 }, { h: '' }],
        ts.map(t => `<tr>${td(`<span class="num">${esc(t.no || '')}</span>`)}${td(D(t.opened))}${td(`${esc(get('projects', t.pid)?.name || t.pid || '')}${t.unit ? ' · ' + esc(t.unit) : ''}`)}${td(esc(t.cat || ''))}${td(esc(t.desc || ''))}${td(pill(TK_PR, t.pr || 'low'))}${td(esc(t.who || ''))}${td(t.due ? D(t.due) + (t.due < TODAY && !['done', 'closed'].includes(t.st) ? ` <span class="pill bad">${L('متأخر', 'late')}</span>` : '') : '')}${td(pill(TK_ST, t.st || 'open'))}${td(t.cost ? M(t.cost) : '', 1)}${td(wbtn('tkEdit', L('تحديث', 'Update'), `data-id="${esc(t.id)}"`, 'sm'))}</tr>`), '', 'stack') : empty(L('مفيش بلاغات', 'No tickets'))}
      <p class="note">${L('لما البلاغ يتقفل بتكلفة بيتعمل سند صرف مسودة على المول. ولو التكلفة على المستأجر (تلف منه) بتظهر في «فاتورة الصيانة والخدمات» بتاعته (منفصلة عن الإيجار والمياه المبردة).', 'Closing with a cost creates a draft payment; tenant-chargeable costs are flagged.')}</p>`;
  }
};
ACT.tkF = el => { Q.tkF = el.value; render(); }; ACT.tkM = el => { Q.tkM = el.value; render(); };
ACT.tkEdit = el => {
  const t = get('tickets', el.dataset?.id) || { st: 'open', pr: 'mid', opened: TODAY, pid: Q.tkM || '' }, malls = list('projects').filter(p => /mall|مول/i.test(`${p.sector || ''} ${p.name || ''}`) || list('leases').some(l => l.pid === p.id));
  modal(t.id ? `${L('بلاغ', 'Ticket')} ${esc(t.no || '')}` : L('بلاغ صيانة جديد', 'New maintenance ticket'), `<div class="fg">${fld('pid', L('المول', 'Mall'), opt([['', '—'], ...(malls.length ? malls : list('projects')).map(p => [p.id, p.name || p.id])], t.pid), 'select')}${fld('unit', L('الوحدة / المكان', 'Unit / location'), t.unit || '')}
    ${fld('cat', L('النوع', 'Type'), opt(TK_CAT.map(x => [x, x]), t.cat || TK_CAT[0]), 'select')}${fld('pr', L('الأولوية', 'Priority'), optMap(TK_PR, t.pr), 'select')}${fld('desc', L('الوصف', 'Description'), t.desc || '', 'textarea', 'wide')}
    ${fld('who', L('المسؤول عن التنفيذ (فني / مقاول)', 'Assignee'), t.who || '')}${fld('due', L('ميعاد الانتهاء', 'Due'), t.due || addD(TODAY, t.pr === 'high' ? 1 : 3), 'date')}${fld('st', L('الحالة', 'Status'), optMap(TK_ST, t.st), 'select')}
    ${fld('cost', L('التكلفة', 'Cost'), t.cost || '', 'number')}${fld('tenant', L('التكلفة على', 'Cost borne by'), opt([['', L('المول', 'The mall')], ['1', L('المستأجر (على فاتورة الصيانة بتاعته)', 'Tenant (billed on the maintenance invoice)')]], t.tenant ? '1' : ''), 'select')}${fld('lease', L('المستأجر (لو التكلفة عليه)', 'Tenant (if charged)'), opt([['', '—'], ...list('leases').filter(l => !t.pid || l.pid === t.pid).map(l => [l.id, l.tenant])], t.lease || ''), 'select')}${fld('acc', L('تتصرف من (لو اتقفل بتكلفة)', 'Pay from (on close)'), opt([['', '—']]) + accOpts(), 'select')}${fld('fix', L('اللي اتعمل', 'What was done'), t.fix || '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.pid || !String(o.desc || '').trim()) return toast(L('اختار المول واكتب الوصف', 'Mall and description'));
      if (o.tenant && !o.lease) return toast(L('اختار المستأجر اللي التكلفة عليه', 'Choose the tenant'));
      const closing = ['done', 'closed'].includes(o.st) && !['done', 'closed'].includes(t.st), id = t.id || uid('tk');
      const no = t.no || `TK-${TODAY.slice(2, 4)}${String(list('tickets').length + 1).padStart(4, '0')}`;
      const { acc: _a, ...d0 } = o, d = { ...(t.id ? (({ id: _i, by: _b, at: _x, ...r }) => r)(t) : {}), ...d0, cost: +o.cost || 0, tenant: !!o.tenant, no, opened: t.opened || TODAY, ...(closing ? { closedAt: TODAY } : {}) };
      if (!(await save('tickets', id, d, t.id ? 'ticket-update' : 'ticket-new'))) return;
      if (closing && +o.cost > 0 && !o.tenant && o.acc && !t.tx) { const tid = uid('t'); if (await save('txns', tid, { dir: 'out', cat: 'rent', sub: L('صيانة المول', 'Mall maintenance'), amount: +o.cost, acc: o.acc, pid: o.pid, party: o.who || '', date: TODAY, method: get('accounts', o.acc)?.type === 'bank' ? 'transfer' : 'cash', note: `${L('بلاغ صيانة', 'Ticket')} ${no} — ${o.cat}: ${o.desc}`, ticket: id, st: 'draft' })) { const cur = get('tickets', id); const { id: _i, by: _b, at: _x, ...r } = cur; await save('tickets', id, { ...r, tx: tid }, 'ticket-tx'); } }
      dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓'));
    });
};
