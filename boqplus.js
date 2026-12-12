'use strict';
/* ================= BOQ helpers: historical rates + build a BOQ from a finished project =================
   certKey(c) is the work line a certificate belongs to («floor – work item»); a BOQ line with the same key on the
   same project collects those certificates as "actual" even if the certificate wasn't linked to the BOQ line by hand. */
const certKey = c => c.cat ? (c.stage && c.stage !== 'po' ? `${c.stage} – ${c.cat}` : c.cat) : String(c.stage || c.desc || '').trim();
const certTrade = c => c.cat || String(c.stage || '').split('–').pop().trim() || L('غير مصنف', 'Unclassified');
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
function rateBook() {
  const g = {};
  list('certs').filter(c => c.st === 'approved' && c.kind !== 'po' && +c.rate > 0 && +c.qty > 0).forEach(c => {
    const k = certTrade(c), x = (g[k] = g[k] || { k, rates: [], qty: 0, gross: 0, pids: new Set(), last: null, uoms: {} });
    x.rates.push(+c.rate); x.qty += +c.qty; x.gross += +c.gross || 0; x.pids.add(c.pid); if (c.uom) x.uoms[c.uom] = (x.uoms[c.uom] || 0) + 1;
    if (!x.last || String(c.date || '') > String(x.last.date || '')) x.last = c;
  });
  return Object.values(g).map(x => ({ ...x, n: x.rates.length, med: median(x.rates), min: Math.min(...x.rates), max: Math.max(...x.rates), avg: x.qty ? x.gross / x.qty : 0, uom: Object.entries(x.uoms).sort((a, b) => b[1] - a[1])[0]?.[0] || '' })).sort((a, b) => b.gross - a.gross);
}
{ const base = VIEWS.construction.boq; VIEWS.construction.boq = function () {
  const pid = Q.bpid && get('projects', Q.bpid) ? Q.bpid : list('projects')[0]?.id;
  const R = rateBook();
  const done = list('projects').filter(p => list('certs').some(c => c.pid === p.id && c.st === 'approved'));
  return base.call(this) + `<div class="card"><h2>${L('اعمل مقايسة من مشروع سابق', 'Build a BOQ from a past project')}</h2>
    <p class="sub">${L('بياخد كل بنود المستخلصات المعتمدة في المشروع اللي تختاره (الكمية المنفذة ومتوسط السعر)، ويضربها في نسبة المساحة، ويحطها مقايسة للمشروع المختار فوق. بعدها عدّل أي بند يدوي.', 'Copies certified quantities and average rates from a past project, scaled by an area ratio.')}</p>
    <div class="bar" style="flex-wrap:wrap"><label class="f" style="max-width:240px">${L('المشروع المرجعي', 'Reference project')}<select id="bqSrc">${opt(done.filter(p => p.id !== pid).map(p => [p.id, p.name || p.id]))}</select></label>
    <label class="f" style="max-width:200px">${L('نسبة المساحة الجديدة ÷ القديمة %', 'Area ratio %')}<input id="bqF" type="number" value="100" step="1"></label>
    <button class="btn pri" data-act="boqFrom" data-p="${esc(pid || '')}" ${CAN.write && done.length ? '' : 'disabled'}>${L('اعمل المقايسة', 'Build BOQ')}</button></div></div>
  <div class="card"><h2>${L('متوسط الأسعار من المستخلصات السابقة', 'Historical rates from certificates')} <small>${N(R.length)} ${L('بند', 'items')}</small></h2>
    ${R.length ? table([{ h: L('بند الأعمال', 'Work item') }, { h: L('عدد المستخلصات', 'Certs'), n: 1 }, { h: L('مشروعات', 'Projects'), n: 1 }, { h: L('الوسيط', 'Median'), n: 1 }, { h: L('المتوسط المرجّح', 'Weighted avg'), n: 1 }, { h: L('أقل', 'Min'), n: 1 }, { h: L('أعلى', 'Max'), n: 1 }, { h: L('آخر سعر', 'Last rate'), n: 1 }, { h: L('إجمالي المنفذ', 'Total certified'), n: 1 }],
      R.map(x => `<tr>${td(`<b>${esc(x.k)}</b>${x.uom ? ` <span class="note">/${esc(x.uom)}</span>` : ''}`)}${td(N(x.n), 1)}${td(N(x.pids.size), 1)}${td(`<b>${N(Math.round(x.med))}</b>`, 1)}${td(N(Math.round(x.avg)), 1)}${td(N(x.min), 1)}${td(N(x.max), 1)}${td(`${N(x.last.rate)} <span class="note">${D(x.last.date)} · ${esc(x.last.pid)}</span>`, 1)}${td(M(x.gross), 1)}</tr>`), '', 'stack')
      : empty(L('مفيش مستخلصات معتمدة لسه', 'No approved certificates yet'))}
    <p class="note">${L('الوسيط أصدق من المتوسط لما يكون في أرقام شاذة. المستخلصات القديمة مافيهاش وحدة قياس، فقارن بحذر: نفس البند ممكن يكون بالمتر أو بالمقطوعية. المستخلصات بسعر صفر أو بالسالب مش محسوبة.', 'Median is more reliable than average with outliers. Old certificates have no unit; compare carefully.')}</p></div>`;
}; }
ACT.boqFrom = async el => {
  const to = el.dataset.p, src = document.getElementById('bqSrc')?.value, f = (+document.getElementById('bqF')?.value || 100) / 100;
  if (!to || !src) return toast(L('اختار المشروعين', 'Choose both projects'));
  const g = {};
  list('certs').filter(c => c.pid === src && c.st === 'approved' && c.kind !== 'po' && +c.qty > 0 && +c.rate > 0).forEach(c => { const k = certKey(c), x = (g[k] = g[k] || { k, qty: 0, gross: 0, cat: certTrade(c), uom: c.uom || '' }); x.qty += +c.qty; x.gross += +c.gross || 0; });
  const items = Object.values(g); if (!items.length) return toast(L('المشروع ده مافيهوش مستخلصات معتمدة', 'No approved certificates there'));
  const have = list('boq').filter(b => b.pid === to);
  if (!(await askYesNo(L(`هيتعمل ${items.length} بند مقايسة لمشروع ${to} من ${src} بنسبة ${Math.round(f * 100)}%${have.length ? ` (المشروع فيه ${have.length} بند بالفعل — البنود اللي ليها نفس الاسم مش هتتكرر)` : ''}. نكمل؟`, 'Create BOQ lines?')))) return;
  let n = 0, i = have.length; S.__bulk = 1;
  try { for (const x of items.sort((a, b) => b.gross - a.gross)) { if (have.some(b => b.key === x.k || b.item === x.k)) continue; if (await save('boq', uid('b'), { pid: to, code: String(++i), item: x.k, key: x.k, cat: x.cat, unit: x.uom, qty: Math.round(x.qty * f * 100) / 100, rate: Math.round(x.gross / x.qty), from: src }, n ? 'split' : undefined)) n++; } }
  finally { delete S.__bulk; }
  toast(L(`اتعمل ${n} بند ✓ — راجع الكميات والأسعار`, `${n} lines created ✓`)); render();
};
