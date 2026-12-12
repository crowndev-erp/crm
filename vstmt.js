'use strict';
/* ================= Detailed vendor / contractor statement =================
   For one vendor: per project, per work item and per certificate — what is due to him, what was paid, the balance,
   plus retention held, payments waiting for approval and a running ledger. */
const allOf = c => Object.entries(S[c] || {}).map(([id, d]) => ({ id, ...d })).filter(x => typeof coOK !== 'function' || coOK(c, x));
function vendorBook(vid, pidF) {
  const live = t => t.st !== 'rejected' && t.st !== 'cancelled' && t.status !== 'cancelled' && t.status !== 'bounced';
  const certs = allOf('certs').filter(c => c.vendor === vid && c.st === 'approved' && (!pidF || c.pid === pidF) && (c.kind !== 'po' || c.stage === 'inv'));
  const pays = [...allOf('txns').filter(t => t.dir === 'out' && t.vendor === vid && live(t)).map(t => ({ ...t, src: 'txns' })),
    ...allOf('cheques').filter(q => q.dir === 'out' && q.vendor === vid && live(q) && q.status !== 'cashed').map(q => ({ ...q, src: 'cheques', date: q.date || q.due, chq: q.no }))]
    .filter(t => !pidF || t.pid === pidF);
  const isPaid = t => t.src === 'cheques' ? true : posted(t);           // a cheque handed to the vendor counts as paid to him
  const A = certAlloc(vid), partsOf = {};                              // payment id → [{cert, part}]
  certs.forEach(c => (A.byCert[c.id] || []).forEach(t => (partsOf[t.id] = partsOf[t.id] || []).push({ c, part: t.part })));
  const projects = {};
  const P = pid => (projects[pid || '—'] = projects[pid || '—'] || { pid: pid || '—', certs: [], direct: [], ret: [], pays: [], items: {}, ledger: [] });
  const item = (p, k) => (p.items[k || L('غير مصنف', 'Unclassified')] = p.items[k || L('غير مصنف', 'Unclassified')] || { work: 0, due: 0, paid: 0, pend: 0, n: 0 });
  certs.forEach(c => {
    const p = P(c.pid), rows = A.byCert[c.id] || [], paid = sum(rows.filter(isPaid), t => t.part), pend = sum(rows.filter(t => !isPaid(t)), t => t.part);
    const it = item(p, c.cat || c.desc); it.work += +c.gross || 0; it.due += +c.net || 0; it.paid += paid; it.pend += pend; it.n++;
    p.certs.push({ c, rows, paid, pend, rest: Math.round(((+c.net || 0) - paid - pend) * 100) / 100 });
    p.ledger.push({ d: c.date || '', t: `${c.kind === 'po' ? L('فاتورة مورد', 'Supplier invoice') : L('مستخلص', 'Certificate')} ${c.doc || ''} — ${c.cat || c.desc || ''}${c.qty ? ` (${N(c.qty)} ${c.uom || ''} × ${N(c.rate)})` : ''}`, due: +c.net || 0, paid: 0, ref: c.id });
  });
  pays.forEach(t => {
    const p = P(t.pid), ok = isPaid(t), amt = +t.amount || 0;
    const how = `${lab(METHODS, t.method || (t.src === 'cheques' ? 'cheque' : ''))}${t.chq || t.chequeNo ? ` ${t.chq || t.chequeNo}` : ''}`;
    const E = (txt, due) => p.ledger.push({ d: t.date || '', t: `${txt} — ${how}`, due, paid: ok ? amt : 0, pend: ok ? 0 : amt, ref: t.id, src: t.src });
    if (t.rel === 'ret') { p.ret.push(t); p.ledger.push({ d: t.date || '', t: `${L('رد تأمين محجوز', 'Retention release')} — ${how}`, due: 0, paid: ok ? amt : 0, pend: ok ? 0 : amt, ret: 1, ref: t.id, src: t.src }); return; }
    const parts = partsOf[t.id] || [], left = A.left[t.id];
    if (left && !left.hasCerts) {                                      // no certificate on this project: daily work / cash purchase — work = payment
      p.direct.push(t); const it = item(p, t.sub || cat(t.cat)); it.work += left.amt; it.due += left.amt; if (ok) it.paid += left.amt; else it.pend += left.amt; it.n++;
      if (!parts.length) return E(`${L('صرف مباشر بدون مستخلص', 'Direct payment, no certificate')} — ${t.sub || cat(t.cat)}${t.mat ? ' · ' + t.mat : ''}${t.qty ? ` (${N(t.qty)} ${t.uom || ''})` : ''}`, left.amt);
    }
    if (left && left.hasCerts) { const it = item(p, L('دفعات مقدمة / تحت الحساب (أكتر من المستخلصات)', 'Advances beyond certificates')); if (ok) it.paid += left.amt; else it.pend += left.amt; it.n++; }
    const txt = [parts.length ? `${L('صرف على مستخلص', 'Payment on certificate')} ${parts.map(x => `${x.c.doc || ''}${parts.length > 1 || left ? ` (${N(x.part)})` : ''}`).join('، ')}` : '', left && left.hasCerts ? `${L('دفعة مقدمة تحت الحساب', 'Advance on account')}${parts.length ? ` (${N(left.amt)})` : ''}` : ''].filter(Boolean).join(' + ');
    E(txt, left && !left.hasCerts ? left.amt : 0);
  });
  Object.values(projects).forEach(p => {
    p.ledger.sort((a, b) => (a.d || '').localeCompare(b.d || '') || (b.due - a.due));
    let bal = 0; p.ledger.forEach(e => { if (!e.ret) bal += e.due - e.paid; e.bal = bal; });
    const held = sum(p.certs, x => +x.c.retA || 0), rel = sum(p.ret.filter(isPaid), t => +t.amount || 0);
    p.tot = { work: sum(Object.values(p.items), i => i.work), due: sum(Object.values(p.items), i => i.due), paid: sum(Object.values(p.items), i => i.paid), pend: sum(Object.values(p.items), i => i.pend), held, rel, retLeft: Math.max(0, held - rel - sum(p.ret.filter(t => !isPaid(t)), t => +t.amount || 0)), wht: sum(p.certs, x => +x.c.whtA || 0), adv: sum(p.certs, x => +x.c.advA || 0) };
    p.tot.bal = p.tot.due - p.tot.paid;
  });
  const v = get('vendors', vid) || {}, open = pidF ? null : { og: +v.og || 0, op: +v.op || 0 };
  return { projects: Object.values(projects).sort((a, b) => a.pid.localeCompare(b.pid, 'ar', { numeric: true })), open };
}
VIEWS.vstmt = {
  t: ['كشف حساب <b>مورد تفصيلي</b>', '<b>Vendor</b> detailed statement'],
  render() {
    const vs = list('vendors').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    const vid = Q.vsV && get('vendors', Q.vsV) ? Q.vsV : '';
    const bar = `<div class="bar" style="flex-wrap:wrap"><label class="f" style="max-width:320px">${L('المورد / المقاول', 'Vendor')}<select data-chg="vsV"><option value="">${L('— اختر —', '— choose —')}</option>${vs.map(v => `<option value="${esc(v.id)}" ${v.id === vid ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
      <label class="f" style="max-width:220px">${L('المشروع', 'Project')}<select data-chg="vsP"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(Q.vsP || '')}</select></label>
      <label class="f" style="max-width:200px">${L('العرض', 'View')}<select data-chg="vsM">${opt([['all', L('كل الأقسام', 'Everything')], ['sum', L('ملخص المشروعات', 'Project summary')], ['item', L('حسب البند', 'By work item')], ['cert', L('حسب المستخلص', 'By certificate')], ['led', L('الحركة التفصيلية', 'Ledger')]], Q.vsM || 'all')}</select></label></div>`;
    if (!vid) return bar + empty(L('اختار المورد أو المقاول عشان يظهر كشف حسابه', 'Choose a vendor to see the statement'));
    const B = vendorBook(vid, Q.vsP || ''), m = Q.vsM || 'all', show = k => m === 'all' || m === k, v = get('vendors', vid);
    if (!B.projects.length && !B.open?.og && !B.open?.op) return bar + empty(L('مفيش حركات للمورد ده', 'No activity for this vendor'));
    const T = { work: sum(B.projects, p => p.tot.work), due: sum(B.projects, p => p.tot.due) + (B.open?.og || 0), paid: sum(B.projects, p => p.tot.paid) + (B.open?.op || 0), pend: sum(B.projects, p => p.tot.pend), retLeft: sum(B.projects, p => p.tot.retLeft) };
    const balTxt = n => n > 0.5 ? `<span class="bad">${L('مستحق للمورد', 'Owed to vendor')} ${N(n)}</span>` : n < -0.5 ? `<span class="warn">${L('مدفوع زيادة / مقدم', 'Overpaid / advance')} ${N(-n)}</span>` : `<span class="ok">${L('خالص', 'Settled')}</span>`;
    let h = bar + `<div class="card"><h2>${esc(v.name)} <small>${lab(VEND_T, v.type)}${v.phone ? ' · ' + esc(v.phone) : ''}</small></h2>
      <div class="kpis">${kpi(L('قيمة الأعمال', 'Work value'), M(T.work), '', true)}${kpi(L('المستحق له (صافي)', 'Due to him (net)'), M(T.due))}${kpi(L('المصروف له', 'Paid'), M(T.paid), T.pend ? `${L('بانتظار الاعتماد', 'pending')} ${N(T.pend)}` : '')}${kpi(L('الرصيد', 'Balance'), balTxt(T.due - T.paid))}${kpi(L('محتجز ضمان لم يرد', 'Retention not released'), M(T.retLeft))}</div>
      ${B.open && (B.open.og || B.open.op) ? `<p class="note">${L('يشمل رصيد افتتاحي', 'Includes opening balance')}: ${L('أعمال', 'work')} ${N(B.open.og)} · ${L('مدفوع', 'paid')} ${N(B.open.op)}</p>` : ''}</div>`;
    if (show('sum')) h += `<div class="card"><h2>${L('ملخص لكل مشروع', 'Per project')}</h2>${table([{ h: L('المشروع', 'Project') }, { h: L('قيمة الأعمال', 'Work'), n: 1 }, { h: L('استقطاع مقدم', 'Advance rec.'), n: 1 }, { h: L('محتجز ضمان', 'Retention'), n: 1 }, { h: L('خصم منبع', 'WHT'), n: 1 }, { h: L('المستحق له', 'Due'), n: 1 }, { h: L('المصروف', 'Paid'), n: 1 }, { h: L('بانتظار الاعتماد', 'Pending'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }],
      B.projects.map(p => `<tr class="click" data-act="vsGo" data-p="${esc(p.pid)}">${td(`<b>${esc(p.pid)}</b>`)}${td(M(p.tot.work), 1)}${td(M(p.tot.adv), 1)}${td(M(p.tot.held), 1)}${td(M(p.tot.wht), 1)}${td(M(p.tot.due), 1)}${td(M(p.tot.paid), 1)}${td(p.tot.pend ? N(p.tot.pend) : '', 1)}${td(balTxt(p.tot.bal), 1)}</tr>`),
      `${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td(M(sum(B.projects, p => p.tot.work)), 1)}${td(M(sum(B.projects, p => p.tot.adv)), 1)}${td(M(sum(B.projects, p => p.tot.held)), 1)}${td(M(sum(B.projects, p => p.tot.wht)), 1)}${td(M(sum(B.projects, p => p.tot.due)), 1)}${td(M(sum(B.projects, p => p.tot.paid)), 1)}${td(N(sum(B.projects, p => p.tot.pend)), 1)}${td(balTxt(sum(B.projects, p => p.tot.bal)), 1)}`, 'stack')}</div>`;
    B.projects.forEach(p => {
      if (!show('item') && !show('cert') && !show('led')) return;
      h += `<div class="card"><h2>${L('مشروع', 'Project')} ${esc(p.pid)} <small>${balTxt(p.tot.bal)}${p.tot.retLeft ? ` · ${L('محتجز لم يرد', 'retention left')} ${N(p.tot.retLeft)}` : ''}</small></h2>`;
      if (show('item')) h += `<h3>${L('حسب البند', 'By work item')}</h3>${table([{ h: L('البند', 'Item') }, { h: L('عدد', 'Count'), n: 1 }, { h: L('قيمة الأعمال', 'Work'), n: 1 }, { h: L('المستحق', 'Due'), n: 1 }, { h: L('المصروف', 'Paid'), n: 1 }, { h: L('بانتظار', 'Pending'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }],
        Object.entries(p.items).sort((a, b) => b[1].work - a[1].work).map(([k, i]) => `<tr>${td(`<b>${esc(k)}</b>`)}${td(N(i.n), 1)}${td(M(i.work), 1)}${td(M(i.due), 1)}${td(M(i.paid), 1)}${td(i.pend ? N(i.pend) : '', 1)}${td(balTxt(i.due - i.paid), 1)}</tr>`), '', 'stack')}`;
      if (show('cert') && p.certs.length) h += `<h3>${L('حسب المستخلص', 'By certificate')}</h3>${table([{ h: L('التاريخ', 'Date') }, { h: L('الرقم', 'No.') }, { h: L('البند', 'Item') }, { h: L('الإجمالي', 'Gross'), n: 1 }, { h: L('الاستقطاعات', 'Deductions'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }, { h: L('المصروف', 'Paid'), n: 1 }, { h: L('الباقي', 'Left'), n: 1 }, { h: L('طريقة الصرف', 'How paid') }],
        p.certs.map(x => `<tr>${td(D(x.c.date))}${td(`<span class="num">${esc(x.c.doc || '')}</span>`)}${td(esc(x.c.cat || x.c.desc || '') + (x.c.stage && x.c.stage !== 'po' ? ` <span class="note">· ${esc(x.c.stage)}</span>` : ''))}${td(M(x.c.gross), 1)}${td(M((+x.c.advA || 0) + (+x.c.retA || 0) + (+x.c.whtA || 0)), 1)}${td(M(x.c.net), 1)}${td(M(x.paid) + (x.pend ? ` <span class="note">(+${N(x.pend)} ${L('بانتظار', 'pending')})</span>` : ''), 1)}${td(x.rest > 0.5 ? `<b class="bad">${N(x.rest)}</b>` : `<span class="ok">${L('اتصرف', 'paid')}</span>`, 1)}${td(x.rows.map(t => `${lab(METHODS, t.method || (t.src === 'cheques' ? 'cheque' : ''))} ${N(t.part)}${t.part < (+t.amount || 0) - 0.5 ? ` <span class="note">${L('من', 'of')} ${N(t.amount)}</span>` : ''}`).join('<br>'))}</tr>`), '', 'stack')}`;
      if (show('led')) h += `<h3>${L('الحركة التفصيلية', 'Ledger')}</h3>${table([{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Description') }, { h: L('مستحق له', 'Due'), n: 1 }, { h: L('مصروف له', 'Paid'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }],
        p.ledger.map(e => `<tr${e.src === 'txns' ? ` class="click" data-act="viewTx" data-id="${esc(e.ref)}"` : ''}>${td(e.d ? D(e.d) : '')}${td(esc(e.t) + (e.pend ? ` <span class="pill warn">${L('بانتظار الاعتماد', 'pending')} ${N(e.pend)}</span>` : ''))}${td(e.due ? N(e.due) : '', 1)}${td(e.paid ? N(e.paid) : '', 1)}${td(e.ret ? `<span class="note">${L('من المحتجز', 'from retention')}</span>` : N(e.bal), 1)}</tr>`), '', 'stack')}`;
      h += '</div>';
    });
    return h + `<p class="note">${L('المستحق = صافي المستخلصات المعتمدة (بعد خصم الدفعة المقدمة والمحتجز وضريبة المنبع) + الصرف المباشر بدون مستخلص. الرصيد الموجب = مستحق للمورد. المحتجز بيترد بعد الاستلام النهائي. الشيك المسلّم للمورد بيتحسب مصروف له حتى لو لسه ما اتصرفش من البنك.', 'Due = net of approved certificates + direct payments. Positive balance = owed to the vendor.')}</p>`;
  }
};
ACT.vsV = el => { Q.vsV = el.value; render(); };
ACT.vsP = el => { Q.vsP = el.value; render(); };
ACT.vsM = el => { Q.vsM = el.value; render(); };
ACT.vsGo = el => { Q.vsP = el.dataset.p === '—' ? '' : el.dataset.p; Q.vsM = 'all'; render(); };
ACT.vendorStmt = el => { Q.vsV = el.dataset.id; Q.vsP = ''; location.hash = 'projects/vstmt'; };
