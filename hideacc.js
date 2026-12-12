'use strict';
/* ================= Hide an account from every list (e.g. «حركات تاريخية (قبل التشغيل)») =================
   A hidden account disappears from the account lists, pickers and totals, and its vouchers from the vouchers screen.
   Its movements still count in project statements and reports — nothing is deleted. Finance manager / owner can toggle. */
(function () {
  const inner = window.ACLF;
  window.ACLF = (c, a) => {
    let b = inner ? inner(c, a) : a;
    if (c === 'accounts' && !Q.showHidAcc) b = b.filter(x => !x.hide);
    if (c === 'txns' && window.__TXV && !Q.showHidTx) { const H = new Set(Object.entries(S.accounts || {}).filter(([, x]) => x.hide).map(([k]) => k)); if (H.size) b = b.filter(t => !H.has(t.acc)); }
    return b;
  };
})();
const hidAccs = () => Object.entries(S.accounts || {}).filter(([, a]) => a.hide).map(([id, a]) => ({ id, ...a }));
ACT.accHide = async el => {
  const a = S.accounts?.[el.dataset.id]; if (!a) return;
  if (window.ACCESS && !ACCESS.fullFin()) return toast(L('ده للمدير المالي', 'Finance manager only'));
  const { by: _b, at: _a, ...d } = a, on = !a.hide;
  if (on && Math.abs(accBal({ id: el.dataset.id, ...a })) > 0.5 && !/تاريخي/.test(a.name || '') && !(await askYesNo(L(`«${esc(a.name)}» رصيده ${N(accBal({ id: el.dataset.id, ...a }))}. تخفيه برضه؟ الرصيد هيطلع من الإجماليات.`, `It still has a balance. Hide anyway?`), L('أيوه اخفيه', 'Hide'), L('لأ', 'No')))) return;
  if (await save('accounts', el.dataset.id, { ...d, hide: on }, on ? 'hide-account' : 'show-account')) { toast(on ? L('اتخفى ✓ — حركاته لسه محسوبة في المشاريع', 'Hidden ✓') : L('رجع ظاهر ✓', 'Shown ✓')); render(); }
};
ACT.showHidAcc = () => { Q.showHidAcc = !Q.showHidAcc; render(); };
ACT.showHidTx = () => { Q.showHidTx = !Q.showHidTx; render(); };
{ const base = VIEWS.treasury.acc; VIEWS.treasury.acc = function () {
  const H = hidAccs(), ff = !window.ACCESS || ACCESS.fullFin();
  let html = base.call(this);
  if (!ff) return html;
  const all = Object.entries(S.accounts || {}).map(([id, a]) => ({ id, ...a })).filter(a => !window.ACLF || Q.showHidAcc || !a.hide);
  return html + `<div class="card"><div class="bar" style="margin:0"><h2 class="grow" style="margin:0">${L('إظهار / إخفاء الحسابات', 'Show / hide accounts')}</h2>${H.length ? `<button class="btn ghost sm" data-act="showHidAcc">${Q.showHidAcc ? L('اخفي المخفي تاني', 'Hide hidden again') : L(`اعرض المخفي (${H.length})`, `Show hidden (${H.length})`)}</button>` : ''}</div>
    <p class="sub">${L('الحساب المخفي بيختفي من قوائم الخزائن والاختيارات والإجماليات، وسنداته من شاشة السندات. حركاته بتفضل محسوبة في كشوف المشاريع — مفيش حاجة بتتمسح.', 'Hidden accounts leave lists, pickers and totals; their movements still count in project statements.')}</p>
    ${table([{ h: L('الحساب', 'Account') }, { h: L('الرصيد', 'Balance'), n: 1 }, { h: '' }], [...list('accounts'), ...(Q.showHidAcc ? [] : H)].filter((a, i, z) => z.findIndex(x => x.id === a.id) === i).map(a => `<tr class="${a.hide ? 'muted' : ''}">${td(`${esc(a.name)}${a.hide ? ` <span class="pill">${L('مخفي', 'Hidden')}</span>` : ''}`)}${td(N(accBal(a)), 1)}${td(`<button class="btn sm ghost" data-act="accHide" data-id="${esc(a.id)}">${a.hide ? L('إظهار', 'Show') : L('إخفاء', 'Hide')}</button>`)}</tr>`), '', 'stack')}</div>`;
}; }
{ const base = VIEWS.treasury.tx; VIEWS.treasury.tx = function () {
  window.__TXV = 1; let html; try { html = base.call(this); } finally { window.__TXV = 0; }
  const H = hidAccs(); if (!H.length) return html;
  const n = Object.values(S.txns || {}).filter(t => H.some(a => a.id === t.acc)).length;
  return `<p class="note">${Q.showHidTx ? L('بتعرض كمان سندات الحسابات المخفية.', 'Showing vouchers of hidden accounts too.') : L(`مخفي ${N(n)} سند من ${H.map(a => '«' + esc(a.name) + '»').join('، ')}.`, `${n} vouchers of hidden accounts are not shown.`)} <button class="btn ghost sm" data-act="showHidTx">${Q.showHidTx ? L('اخفيهم', 'Hide them') : L('اعرضهم', 'Show them')}</button></p>` + html;
}; }
