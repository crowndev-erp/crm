'use strict';
/* ================= Site stores: raw-material stock per project, issues to work, transfers between projects =================
   In   = purchases with a material and quantity (approved construction vouchers, approved supplier invoices / certificates)
   Out  = issued to work on site
   Transfers between projects: «أمانة» (to be returned in kind, no money effect) or «خصم من المديونية» (charged at value
   to the receiving project and credited to the sending one through an inter-project settlement). */
const STK_T = { issue: ['صرف للتشغيل', 'Issued to work'], xfer: ['تحويل لمشروع', 'Transfer'], ret: ['رد أمانة', 'Loan returned'], adj: ['تسوية جرد', 'Stock-count adjustment'], trade: ['تسليم لممول', 'Delivered to financier'] };
const XMODE = { amana: ['على سبيل الأمانة (ترد بنفس الكمية)', 'As a loan in kind (returned)'], debt: ['خصم من مديونية المشروع المستلم', 'Charged to the receiving project'] };
const NQ = x => (Math.round((+x || 0) * 1000) / 1000).toLocaleString('en', { maximumFractionDigits: 3 });
const matUom = m => (typeof matList === 'function' ? matList() : []).find(([n]) => n === m)?.[1] || '';
// every movement of one material in one project, oldest first
function stockMoves(pid, mat) {
  const out = [];
  const okP = x => (!pid || x.pid === pid) && (!mat || x.mat === mat);
  Object.entries(S.txns || {}).map(([id, t]) => ({ id, ...t })).filter(t => t.dir === 'out' && t.mat && +t.qty > 0 && posted(t) && okP(t))
    .forEach(t => out.push({ d: t.date, pid: t.pid, mat: t.mat, uom: t.uom || matUom(t.mat), q: +t.qty, v: +t.amount || 0, k: 'buy', t: `${L('شراء', 'Purchase')} — ${t.party || ''} ${t.sn ? '(' + t.sn + ')' : ''}`, ref: t.id }));
  Object.entries(S.certs || {}).map(([id, c]) => ({ id, ...c })).filter(c => c.mat && +(c.mq ?? c.qty) > 0 && c.st === 'approved' && (c.kind !== 'po' || c.stage === 'inv') && okP(c))
    .forEach(c => out.push({ d: c.date, pid: c.pid, mat: c.mat, uom: c.mu || c.uom || matUom(c.mat), q: +(c.mq ?? c.qty), v: +c.gross || 0, k: 'buy', t: `${c.kind === 'po' ? L('فاتورة مورد', 'Supplier invoice') : L('مستخلص', 'Certificate')} ${c.doc || ''} — ${get('vendors', c.vendor)?.name || ''}` }));
  Object.entries(S.stock || {}).map(([id, s]) => ({ id, ...s })).filter(s => (!mat || s.mat === mat) && s.st !== 'pending_pm' && s.st !== 'rejected').forEach(s => {
    const base = { d: s.date, mat: s.mat, uom: s.uom || matUom(s.mat), v: +s.value || 0, ref: s.id, mode: s.mode, note: s.note };
    if (s.type === 'xfer' || s.type === 'ret') {
      if (!pid || s.pid === pid) out.push({ ...base, pid: s.pid, q: -s.qty, v: -(+s.value || 0), k: s.type + 'Out', t: `${L(...STK_T[s.type])} ${L('إلى', 'to')} ${s.to} — ${L(...XMODE[s.mode] || ['', ''])}` });
      if (!pid || s.to === pid) out.push({ ...base, pid: s.to, q: +s.qty, k: s.type + 'In', t: `${L(...STK_T[s.type])} ${L('من', 'from')} ${s.pid} — ${L(...XMODE[s.mode] || ['', ''])}` });
    } else if (!pid || s.pid === pid) out.push({ ...base, pid: s.pid, q: s.type === 'adj' ? +s.qty : -s.qty, v: s.type === 'adj' ? 0 : -(+s.value || 0), k: s.type, t: `${L(...STK_T[s.type] || ['', ''])}${s.stage ? ' — ' + s.stage : ''}${s.note ? ' — ' + s.note : ''}` });
  });
  return out.sort((a, b) => (a.d || '').localeCompare(b.d || ''));
}
// balance per material for one project, with average purchase price
function stockBook(pid) {
  const m = {};
  stockMoves(pid).filter(x => x.pid === pid).forEach(x => {
    const r = (m[x.mat] = m[x.mat] || { mat: x.mat, uom: x.uom, buy: 0, buyV: 0, xin: 0, xout: 0, issue: 0, adj: 0, other: 0 });
    if (x.k === 'buy') { r.buy += x.q; r.buyV += x.v; } else if (x.k === 'xferIn' || x.k === 'retIn') r.xin += x.q; else if (x.k === 'xferOut' || x.k === 'retOut') r.xout -= x.q; else if (x.k === 'issue') r.issue -= x.q; else if (x.k === 'adj') r.adj += x.q; else r.other -= x.q;
  });
  return Object.values(m).map(r => ({ ...r, bal: Math.round((r.buy + r.xin - r.xout - r.issue + r.adj - r.other) * 1000) / 1000, avg: r.buy ? r.buyV / r.buy : 0 })).sort((a, b) => a.mat.localeCompare(b.mat, 'ar'));
}
const avgPrice = (pid, mat) => { const r = stockBook(pid).find(x => x.mat === mat); if (r?.avg) return r.avg; const all = stockMoves('', mat).filter(x => x.k === 'buy'); const q = sum(all, x => x.q); return q ? sum(all, x => x.v) / q : 0; };
VIEWS.stock = {
  t: ['مخزن <b>المشروع</b>', 'Project <b>store</b>'],
  render() {
    const ps = list('projects'), pid = Q.skP && get('projects', Q.skP) ? Q.skP : ps.find(p => p.sector === 'res')?.id || ps[0]?.id || '';
    if (!pid) return empty(L('لا توجد مشروعات', 'No projects'));
    const B = stockBook(pid), mv = stockMoves(pid).filter(x => x.pid === pid).reverse();
    const bar = `<div class="bar" style="flex-wrap:wrap"><label class="f" style="max-width:260px">${L('المشروع', 'Project')}<select data-chg="skP">${projOpts(pid)}</select></label><span class="grow"></span>
      ${wbtn('stkIssue', L('صرف خامات للتشغيل', 'Issue to work'), `data-p="${esc(pid)}"`, '')}${wbtn('stkXfer', L('تحويل خامات لمشروع آخر', 'Transfer to another project'), `data-p="${esc(pid)}"`, '')}${wbtn('stkAdj', L('جرد / تسوية', 'Stock count'), `data-p="${esc(pid)}"`, '')}</div>`;
    return bar + `<div class="kpis">${kpi(L('عدد الخامات بالمخزن', 'Materials in store'), N(B.filter(r => Math.abs(r.bal) > 1e-9).length), '', true)}${kpi(L('قيمة الرصيد التقريبية', 'Approx. stock value'), M(sum(B, r => Math.max(0, r.bal) * r.avg)), L('بمتوسط سعر الشراء', 'at average purchase price'))}</div>
      ${B.length ? table([{ h: L('الخامة', 'Material') }, { h: L('الوحدة', 'Unit') }, { h: L('وارد مشتريات', 'Purchased'), n: 1 }, { h: L('محوّل إليه', 'Transferred in'), n: 1 }, { h: L('محوّل منه', 'Transferred out'), n: 1 }, { h: L('منصرف للتشغيل', 'Issued'), n: 1 }, { h: L('تسويات جرد', 'Count adj.'), n: 1 }, { h: L('الرصيد المتاح', 'On hand'), n: 1 }, { h: L('متوسط السعر', 'Avg price'), n: 1 }],
        B.map(r => `<tr>${td(`<b>${esc(r.mat)}</b>`)}${td(esc(r.uom))}${td(NQ(r.buy), 1)}${td(r.xin ? NQ(r.xin) : '', 1)}${td(r.xout ? NQ(r.xout) : '', 1)}${td(r.issue ? NQ(r.issue) : '', 1)}${td(r.adj ? NQ(r.adj) : '', 1)}${td(`<b class="${r.bal < 0 ? 'bad' : ''}">${NQ(r.bal)}</b>`, 1)}${td(r.avg ? N(Math.round(r.avg)) : '', 1)}</tr>`), '', 'stack')
        : empty(L('مفيش خامات للمشروع ده لسه. الوارد بيتسجل لوحده من سندات الصرف والمستخلصات اللي فيها «الخامة» والكمية بعد اعتمادها.', 'No materials yet. Purchases with a material and quantity are added automatically once approved.'))}
      ${mv.length ? `<div class="card" style="margin-top:14px"><h2>${L('حركة المخزن', 'Store movements')}</h2>${table([{ h: L('التاريخ', 'Date') }, { h: L('الخامة', 'Material') }, { h: L('الحركة', 'Movement') }, { h: L('الكمية', 'Qty'), n: 1 }, { h: '' }],
        mv.slice(0, 300).map(x => `<tr>${td(x.d ? D(x.d) : '')}${td(esc(x.mat))}${td(esc(x.t))}${td(`<span class="num ${x.q < 0 ? 'bad' : 'ok'}">${x.q > 0 ? '+' : ''}${NQ(x.q)} ${esc(x.uom || '')}</span>`, 1)}${td(x.ref && S.stock?.[x.ref] && (ACCESS.base || CAN).owner ? `<button class="btn sm ghost" data-act="del" data-c="stock" data-id="${esc(x.ref)}">${L('حذف', 'Delete')}</button>` : '')}</tr>`), '', 'stack')}</div>` : ''}
      <p class="note">${L('الرصيد = الوارد من المشتريات + المحوّل إليه − المحوّل منه − المنصرف للتشغيل ± تسويات الجرد. الوارد بيتسجل تلقائياً من سندات الصرف والمستخلصات وفواتير الموردين المعتمدة اللي فيها الخامة والكمية.', 'Balance = purchases + transfers in − transfers out − issued ± count adjustments.')}</p>`;
  }
};
ACT.skP = el => { Q.skP = el.value; render(); };
const matSel = (pid, v) => opt([['', L('— اختر الخامة —', '— material —')], ...[...new Set([...stockBook(pid).map(r => r.mat), ...(typeof matList === 'function' ? matList().map(([n]) => n) : [])])].map(n => { const r = stockBook(pid).find(x => x.mat === n); return [n, r ? `${n} — ${L('الرصيد', 'on hand')} ${NQ(r.bal)} ${r.uom || ''}` : n]; })], v);
ACT.stkIssue = el => {
  const pid = el.dataset.p;
  modal(L('صرف خامات للتشغيل', 'Issue materials to work'), `<p class="sub">${L('مشروع', 'Project')} ${esc(pid)}</p><div class="fg">${fld('mat', L('الخامة', 'Material'), matSel(pid), 'select', 'wide')}${fld('qty', L('الكمية', 'Quantity'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}
    ${fld('stage', L('الدور / المرحلة', 'Floor / stage'), typeof plain === 'function' ? plain(FLOORS) : '', 'select')}${fld('note', L('البيان (مين استلم / فين)', 'Note (who / where)'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.mat || !(o.qty > 0)) return toast(L('اختار الخامة واكتب الكمية', 'Choose a material and quantity'));
      const r = stockBook(pid).find(x => x.mat === o.mat); if (!r || r.bal < o.qty - 1e-9) return toast(L(`الكمية أكبر من الرصيد المتاح (${NQ(r?.bal || 0)})`, 'More than on hand'));
      if (await save('stock', uid('sk'), { type: 'issue', pid, mat: o.mat, uom: r.uom, qty: +o.qty, value: Math.round(+o.qty * r.avg), date: o.date, stage: o.stage, note: o.note || '' }, 'stock-issue')) { dlg().close(); toast(L('اتسجل الصرف ✓', 'Issued ✓')); }
    });
};
ACT.stkXfer = el => {
  const pid = el.dataset.p;
  modal(L('تحويل خامات لمشروع آخر', 'Transfer materials'), `<p class="sub">${L('من مشروع', 'From project')} <b>${esc(pid)}</b></p><div class="fg">
    ${fld('to', L('إلى مشروع', 'To project'), opt([['', L('— اختر —', '— choose —')], ...list('projects').filter(p => p.id !== pid).map(p => [p.id, `${p.id} — ${p.name || ''}`])]), 'select')}
    ${fld('mat', L('الخامة', 'Material'), matSel(pid), 'select')}${fld('qty', L('الكمية', 'Quantity'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}
    <div class="f wide"><span>${L('نوع التحويل (إلزامي)', 'Transfer type (required)')}</span>${Object.entries(XMODE).map(([k, v]) => `<label style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="radio" name="mode" value="${k}"> ${L(...v)}</label>`).join('')}</div>
    ${fld('rate', L('سعر الوحدة للتسوية (لنوع الخصم)', 'Unit price for the settlement'), '', 'number')}${fld('note', L('البيان', 'Note'), '', 'text', 'wide')}</div>
    <p class="note">${L('الأمانة: بتتسجل في تقرير الأمانات كخامات مستحقة الرد، ومن غير أي أثر نقدي. الخصم: قيمتها (الكمية × السعر) بتتحمّل على المشروع المستلم ولصالح المشروع المحوّل، بقيد تسوية بين المشروعين.', 'Loan in kind: tracked for return, no money effect. Charged: the value moves from one project to the other with an inter-project settlement.')}</p>`,
    `<button class="btn pri" data-ok>${L('تحويل', 'Transfer')}</button>`, f => {
      const m = f.querySelector('[name=mat]'), rt = f.querySelector('[name=rate]'); m.onchange = () => { rt.value = Math.round(avgPrice(pid, m.value)) || ''; };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), mode = f.querySelector('[name=mode]:checked')?.value;
        if (!o.to || !o.mat || !(o.qty > 0)) return toast(L('اختار المشروع والخامة والكمية', 'Choose project, material and quantity'));
        if (!mode) return toast(L('اختار نوع التحويل: أمانة أو خصم من المديونية', 'Choose the transfer type'));
        const r = stockBook(pid).find(x => x.mat === o.mat); if (!r || r.bal < o.qty - 1e-9) return toast(L(`الكمية أكبر من الرصيد المتاح (${NQ(r?.bal || 0)})`, 'More than on hand'));
        const rate = +o.rate || r.avg || 0; if (mode === 'debt' && !(rate > 0)) return toast(L('اكتب سعر الوحدة للتسوية', 'Enter the unit price'));
        if (await save('stock', uid('sk'), { type: 'xfer', mode, pid, to: o.to, mat: o.mat, uom: r.uom, qty: +o.qty, rate, value: Math.round(+o.qty * rate), date: o.date, note: o.note || '' }, 'stock-transfer')) { dlg().close(); toast(L('اتسجل التحويل ✓', 'Transferred ✓')); }
      };
    });
};
ACT.stkAdj = el => {
  const pid = el.dataset.p;
  modal(L('جرد المخزن / تسوية', 'Stock count'), `<p class="sub">${L('اكتب الكمية الفعلية اللي اتعدت في الموقع، والنظام يسجل الفرق.', 'Enter the counted quantity; the difference is recorded.')}</p><div class="fg">${fld('mat', L('الخامة', 'Material'), matSel(pid), 'select', 'wide')}${fld('real', L('الكمية الفعلية بالجرد', 'Counted quantity'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('note', L('السبب', 'Reason'), '', 'text', 'wide')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.mat || o.real === '' || o.real == null) return toast(L('اختار الخامة واكتب الكمية', 'Choose a material and quantity'));
      if (!String(o.note || '').trim()) return toast(L('اكتب سبب التسوية', 'Enter the reason'));
      const r = stockBook(pid).find(x => x.mat === o.mat), diff = +o.real - (r?.bal || 0); if (Math.abs(diff) < 1e-9) return toast(L('مفيش فرق', 'No difference'));
      if (await save('stock', uid('sk'), { type: 'adj', pid, mat: o.mat, uom: r?.uom || matUom(o.mat), qty: diff, date: o.date, note: o.note }, 'stock-count')) { dlg().close(); toast(L(`اتسجلت تسوية ${diff > 0 ? '+' : ''}${NQ(diff)} ✓`, 'Adjusted ✓')); }
    });
};
/* ---------- loans in kind and charged transfers between projects ---------- */
function amanaRows() {
  const m = {};
  Object.entries(S.stock || {}).map(([id, s]) => ({ id, ...s })).filter(s => (s.type === 'xfer' || s.type === 'ret') && s.mode === 'amana').forEach(s => {
    const lend = s.type === 'xfer' ? s.pid : s.to, borrow = s.type === 'xfer' ? s.to : s.pid, k = `${lend}|${borrow}|${s.mat}`;
    const r = (m[k] = m[k] || { lend, borrow, mat: s.mat, uom: s.uom, out: 0, back: 0 }); if (s.type === 'xfer') r.out += +s.qty; else r.back += +s.qty;
  });
  return Object.values(m).map(r => ({ ...r, due: Math.round((r.out - r.back) * 1000) / 1000 }));
}
function debtRows() {
  const m = {};
  Object.values(S.stock || {}).filter(s => s.type === 'xfer' && s.mode === 'debt').forEach(s => { const a = [s.pid, s.to].sort(), k = a.join('|'); const r = (m[k] = m[k] || { a: a[0], b: a[1], v: 0, n: 0 }); r.v += s.pid === a[0] ? +s.value : -s.value; r.n++; });
  return Object.values(m).filter(r => Math.abs(r.v) > 0.5).map(r => r.v > 0 ? { creditor: r.a, debtor: r.b, v: r.v, n: r.n } : { creditor: r.b, debtor: r.a, v: -r.v, n: r.n });
}
VIEWS.amana = {
  t: ['أمانات <b>وتسويات الخامات</b> بين المشروعات', 'Material <b>loans & settlements</b>'],
  render() {
    const A = amanaRows(), Dr = debtRows();
    return `<div class="card"><h2>${L('أمانات خامات مستحقة الرد (بدون أثر نقدي)', 'Materials lent, to be returned in kind')}</h2>
      ${A.length ? table([{ h: L('المشروع المُقرض', 'Lent by') }, { h: L('المشروع المستلف', 'Borrowed by') }, { h: L('الخامة', 'Material') }, { h: L('اتحوّل', 'Lent'), n: 1 }, { h: L('اترد', 'Returned'), n: 1 }, { h: L('مستحق الرد', 'Still due'), n: 1 }, { h: '' }],
        A.map(r => `<tr>${td(`<b>${esc(r.lend)}</b>`)}${td(esc(r.borrow))}${td(esc(r.mat))}${td(NQ(r.out) + ' ' + esc(r.uom || ''), 1)}${td(NQ(r.back), 1)}${td(`<b class="${r.due > 0 ? 'bad' : 'ok'}">${NQ(r.due)}</b>`, 1)}${td(r.due > 0 ? `<button class="btn sm" data-act="stkReturn" data-l="${esc(r.lend)}" data-b="${esc(r.borrow)}" data-m="${esc(r.mat)}" ${CAN.write ? '' : 'disabled'}>${L('رد الأمانة', 'Return')}</button>` : `<span class="pill ok">${L('اتردت', 'Returned')}</span>`)}</tr>`), '', 'stack') : empty(L('مفيش أمانات خامات', 'No loans in kind'))}</div>
      <div class="card"><h2>${L('تسويات الخامات المحوّلة بالخصم من المديونية', 'Charged transfers between projects')}</h2>
      ${Dr.length ? table([{ h: L('المشروع الدائن (اللي حوّل)', 'Creditor (sent)') }, { h: L('المشروع المدين (اللي استلم)', 'Debtor (received)') }, { h: L('عدد التحويلات', 'Transfers'), n: 1 }, { h: L('القيمة المستحقة', 'Value owed'), n: 1 }],
        Dr.map(r => `<tr>${td(`<b>${esc(r.creditor)}</b>`)}${td(esc(r.debtor))}${td(N(r.n), 1)}${td(`<b>${M(r.v)}</b>`, 1)}</tr>`), '', 'stack') : empty(L('مفيش تسويات', 'No settlements'))}
      <p class="note">${L('قيمة الخامات المحوّلة بالخصم بتتحمّل على تكلفة المشروع المستلم ولصالح المشروع المحوّل، وبتظهر في القيود كتسوية على «حسابات جارية بين المشروعات».', 'Charged transfers move cost from the sending to the receiving project via the inter-project current account.')}</p></div>`;
  }
};
ACT.stkReturn = el => {
  const r = amanaRows().find(x => x.lend === el.dataset.l && x.borrow === el.dataset.b && x.mat === el.dataset.m); if (!r) return;
  modal(L('رد أمانة خامات', 'Return materials'), `<p class="sub">${esc(r.borrow)} ← ${esc(r.lend)} · ${esc(r.mat)} · ${L('مستحق', 'due')} ${NQ(r.due)} ${esc(r.uom || '')}</p><div class="fg">${fld('qty', L('الكمية المردودة', 'Quantity returned'), r.due, 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!(o.qty > 0) || o.qty > r.due + 1e-9) return toast(L('الكمية غير صحيحة', 'Invalid quantity'));
      const b = stockBook(r.borrow).find(x => x.mat === r.mat); if (!b || b.bal < o.qty - 1e-9) return toast(L(`مخزن ${r.borrow} مفيهوش الكمية دي (${NQ(b?.bal || 0)})`, 'Not enough on hand'));
      if (await save('stock', uid('sk'), { type: 'ret', mode: 'amana', pid: r.borrow, to: r.lend, mat: r.mat, uom: r.uom, qty: +o.qty, date: o.date }, 'stock-return')) { dlg().close(); toast(L('اتسجل رد الأمانة ✓', 'Returned ✓')); }
    });
};
