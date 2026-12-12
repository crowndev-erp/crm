'use strict';
/* ================= site stores: issues, transfers and returns wait for the project manager =================
   stock.st = 'pending_pm' until a project manager (role pm) or the owner approves; it does not move the balance before that.
   stock.ap = {pm: {by, at}} · rejected moves keep st 'rejected' with a reason. */
const STK_NEED = ['issue', 'xfer', 'ret', 'trade', 'adj'];
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'stock' && data && STK_NEED.includes(data.type) && !S.stock?.[id] && !data.st) {
    if (canPm()) data = { ...data, st: 'approved', ap: { pm: { by: ME.id || '', at: new Date().toISOString(), self: 1 } } };
    else data = { ...data, st: 'pending_pm', req: ME.id || '' };
  }
  const ok = await base(c, id, data, action);
  if (ok && c === 'stock' && data?.st === 'pending_pm' && action !== 'stock-reject' && !S.stock?.[id]?.ap) toast(L('الحركة اتبعتت لمدير المشروع للاعتماد — الرصيد مش هيتحرك قبل الموافقة', 'Sent to the project manager — the balance moves after approval'));
  return ok;
}; }
const stkPending = pid => list('stock').filter(s => s.st === 'pending_pm' && (!pid || s.pid === pid || s.to === pid)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
function stkPendCard(pid) {
  const P = stkPending(pid); if (!P.length) return '';
  const can = canPm();
  return `<div class="card" style="border-color:#b26a00"><h2>${L('حركات مخازن مستنية اعتماد مدير المشروع', 'Store moves awaiting the project manager')} <span class="pill warn">${N(P.length)}</span></h2>
    ${table([{ h: L('التاريخ', 'Date') }, { h: L('الحركة', 'Move') }, { h: L('من / إلى', 'From / to') }, { h: L('الخامة', 'Material') }, { h: L('الكمية', 'Qty'), n: 1 }, { h: L('القيمة', 'Value'), n: 1 }, { h: L('طلبها', 'Requested by') }, { h: '' }],
      P.map(s => `<tr>${td(D(s.date))}${td(L(...STK_T[s.type] || ['', '']) + (s.mode ? `<br><span class="note">${L(...XMODE[s.mode] || ['', ''])}</span>` : '') + (s.stage ? `<br><span class="note">${esc(s.stage)}</span>` : ''))}${td(esc(s.pid) + (s.to ? ' ← ' + esc(s.to) : ''))}${td(esc(s.mat))}${td(`${NQ(s.qty)} ${esc(s.uom || '')}`, 1)}${td(s.value ? M(s.value) : '—', 1)}${td(esc(uname(s.req || s.by)))}${td(can ? `<button class="btn sm pri" data-act="stkAp" data-id="${esc(s.id)}" data-s="approved">${L('اعتماد', 'Approve')}</button> <button class="btn sm ghost" data-act="stkAp" data-id="${esc(s.id)}" data-s="rejected">${L('رفض', 'Reject')}</button>` : `<span class="note">${L('عند مدير المشروع', 'With the PM')}</span>`)}</tr>`), '', 'stack')}</div>`;
}
ACT.stkAp = async el => {
  const s = get('stock', el.dataset.id); if (!s || s.st !== 'pending_pm') return toast(L('الحركة دي اتاخد فيها قرار', 'Already decided'));
  if (!canPm()) return toast(L('الاعتماد لمدير المشروع', 'Project manager only'));
  const ok = el.dataset.s === 'approved';
  if (ok && (s.type === 'issue' || s.type === 'xfer' || s.type === 'trade')) { const r = stockBook(s.pid).find(x => x.mat === s.mat); if (!r || r.bal + 1e-9 < +s.qty) { if (!(await askYesNo(L(`الرصيد الحالي من ${s.mat} في ${s.pid} هو ${NQ(r?.bal || 0)} بس. تعتمد برضه؟`, 'Not enough in stock. Approve anyway?')))) return; } }
  const { id, by: _b, at: _a, ...d } = s;
  if (await save('stock', id, { ...d, st: ok ? 'approved' : 'rejected', ap: { ...(s.ap || {}), pm: { by: ME.id || '', at: new Date().toISOString(), s: ok ? 'approved' : 'rejected' } } }, ok ? 'stock-approve' : 'stock-reject'))
    toast(ok ? L('اتعتمدت الحركة ✓', 'Approved ✓') : L('اترفضت', 'Rejected'));
};
{ const base = VIEWS.stock.render; VIEWS.stock.render = function () { return stkPendCard(Q.skP || '') + base.apply(this, arguments); }; }
if (VIEWS.appr) { const base = VIEWS.appr.render; VIEWS.appr.render = function () { return (canPm() ? stkPendCard('') : '') + base.apply(this, arguments); }; }
