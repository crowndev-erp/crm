'use strict';
/* ================= حالة تحصيلات المشروع للشركاء (زي ألوان الشيت القديم) =================
   Every customer collection in a project, with each partner's share (by the share % in force on that date) and its colour:
     🟢 أخضر  = الشركاء استلموه (اتصرف بسند، أو استلمه الشريك بنفسه، أو اتعلّم «مستلم قبل كده»)
     🟡 أصفر  = اتسجل في كشف حساب حالي ولسه ما اتصرفش
     ⚪ من غير لون = لسه محدش استلمه
   Flow: tick the uncoloured rows → «سجّلها في كشف» (yellow, printable statement for the partners) → «صرف» per partner creates the
   withdrawal voucher (draft → approvals) → green once every partner is paid. Old sheets: «علّمها مستلمة قبل كده» (green, no voucher).
   Batches live in collection 'pdist' {pid, no, at, rows:[txn ids], amt:{partner: share}, st:'stmt'|'legacy', pay:{partner:{tx,at}}}. */
const PD = { sel: {} };
const pdShares = (p, d) => { if (!p) return []; if (!p.sharesFrom || !d || d >= p.sharesFrom || !(p.shareHist || []).length) return p.shares || [];
  const h = [...p.shareHist].reverse().find(x => (!x.from || x.from <= d) && (!x.to || d <= x.to)); return h?.shares || p.shares || []; };
const pdColls = pid => PTX().filter(t => t.cat === 'sales' && t.dir === 'in' && pstRoot(t.pid) === pid).sort((a, b) => String(a.date).localeCompare(String(b.date)));
const pdBatches = pid => list('pdist').filter(b => b.pid === pid && !b.void);
function pdState(pid) {
  const bs = pdBatches(pid), of = {}; bs.forEach(b => (b.rows || []).forEach(id => { of[id] = b; }));
  // collections the partners took themselves (partner withdrawal from a collection, same day + customer)
  const took = new Set(); PTX().filter(t => pstRoot(t.pid) === pid && pstFromColl(t)).forEach(t => { const c = nS(pstCollLabel(t).cust || ''); pdColls(pid).filter(s => s.date === t.date && (!c || nS(s.party || '').includes(c.slice(0, 8)) || c.includes(nS(s.party || '').slice(0, 8)))).forEach(s => took.add(s.id)); });
  const st = t => { const b = of[t.id]; if (b) { const ps = Object.keys(b.amt || {}); return b.st === 'legacy' || (ps.length && ps.every(p => pdPaid(b, p))) ? 'g' : 'y'; } return took.has(t.id) ? 'g' : ''; };
  return { of, took, st };
}
const pdPaid = (b, p) => { const x = b.pay?.[p]; if (!x) return false; const t = S.txns?.[x.tx]; return !!t && t.st !== 'rejected' && t.st !== 'cancelled'; };
const PD_BG = { g: 'background:#e3f5e1', y: 'background:#fff6cc', '': '' };
function pdView(pid) {
  const p = get('projects', pid); if (!p) return `${pstBack()}${empty(L('اختار المشروع', 'Choose a project'))}`;
  const xs = pdColls(pid), S0 = pdState(pid), sel = PD.sel[pid] || (PD.sel[pid] = new Set());
  const pIds = [...new Set([...(p.shares || []).map(s => s.partner), ...(p.shareHist || []).flatMap(h => (h.shares || []).map(s => s.partner))])].filter(Boolean);
  const shareOf = (t, id) => egp(t) * +((pdShares(p, t.date).find(s => s.partner === id) || {}).pct || 0) / 100;
  const tot = { g: {}, y: {}, '': {} }; xs.forEach(t => { const s = S0.st(t); pIds.forEach(id => { tot[s][id] = (tot[s][id] || 0) + shareOf(t, id); }); });
  const bs = pdBatches(pid).filter(b => b.st === 'stmt' && Object.keys(b.amt || {}).some(k => !pdPaid(b, k)));
  return `${pstBack()}<div class="card"><h2>${L('تحصيلات المشروع وحالتها للشركاء', 'Project collections by partner status')} — ${esc(pid)}</h2>
    <p class="note"><span class="pill" style="background:#e3f5e1">${L('أخضر = اتصرف للشركاء / استلموه', 'Green = paid / taken')}</span> <span class="pill" style="background:#fff6cc">${L('أصفر = في كشف حساب ولسه ما اتصرفش', 'Yellow = in a statement, not paid')}</span> <span class="pill">${L('من غير لون = لسه محدش استلمه', 'No colour = not received')}</span> — ${L('نصيب كل شريك = التحصيل × نسبته في المشروع في تاريخ التحصيل.', 'Share = collection × % on that date.')}</p>
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('نسبته الحالية', 'Current %'), n: 1 }, { h: L('🟢 استلمه', '🟢 Received'), n: 1 }, { h: L('🟡 في كشف ولسه', '🟡 In statement'), n: 1 }, { h: L('⚪ لسه ما اتسجلش', '⚪ Not yet'), n: 1 }, { h: L('له عند الشركة', 'Still due to him'), n: 1 }],
      pIds.map(id => `<tr>${td(`<b>${esc(pstName(id))}</b>`)}${td(P((p.shares || []).find(s => s.partner === id)?.pct || 0), 1)}${td(M(tot.g[id] || 0), 1)}${td(M(tot.y[id] || 0), 1)}${td(M(tot[''][id] || 0), 1)}${td(`<b class="num">${N((tot.y[id] || 0) + (tot[''][id] || 0))}</b>`, 1)}</tr>`), '', 'stack')}
    ${bs.length ? `<h3>${L('كشوف مفتوحة (أصفر)', 'Open statements')}</h3>${table([{ h: L('الكشف', 'Statement') }, { h: L('التحصيلات', 'Rows'), n: 1 }, ...pIds.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: '' }],
      bs.map(b => `<tr style="${PD_BG.y}">${td(`<b>${L('كشف', 'No.')} ${esc(b.no)}</b><br><span class="note">${D(String(b.at).slice(0, 10))}</span>`)}${td(N((b.rows || []).length), 1)}${pIds.map(id => td(b.amt?.[id] ? (pdPaid(b, id) ? `<span class="pill ok">${L('اتصرف', 'paid')} ${M(b.amt[id])}</span>` : `${M(b.amt[id])} <button class="btn sm pri" data-act="pdPay" data-b="${esc(b.id)}" data-p="${esc(id)}">${L('صرف', 'Pay')}</button>`) : '', 1)).join('')}${td(`<button class="btn sm" data-act="pdPrint" data-b="${esc(b.id)}">${L('طباعة الكشف', 'Print')}</button> <button class="btn sm ghost" data-act="pdVoid" data-b="${esc(b.id)}">${L('إلغاء الكشف', 'Cancel')}</button>`)}</tr>`))}` : ''}
    <div class="bar" style="margin-top:12px"><b>${L('المحدد', 'Selected')}: <span class="num">${N(sel.size)}</span> · ${M(sum(xs.filter(t => sel.has(t.id)), egp))}</b><span class="grow"></span>
      <button class="btn sm ghost" data-act="pdSelAll" data-pid="${esc(pid)}">${L('حدد كل اللي من غير لون', 'Select all uncoloured')}</button>
      <button class="btn pri" data-act="pdStmt" data-pid="${esc(pid)}" ${sel.size ? '' : 'disabled'}>${L('سجّلها في كشف حساب (أصفر)', 'Add to a statement')}</button>
      <button class="btn" data-act="pdLegacy" data-pid="${esc(pid)}" ${sel.size ? '' : 'disabled'}>${L('علّمها مستلمة قبل كده (أخضر)', 'Mark as received before')}</button></div>
    ${table([{ h: '' }, { h: L('التاريخ', 'Date') }, { h: L('العميل', 'Customer') }, { h: L('البيان', 'Details') }, { h: L('المبلغ', 'Amount'), n: 1 }, ...pIds.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: L('الحالة', 'Status') }],
      xs.map(t => { const s = S0.st(t), b = S0.of[t.id]; return `<tr style="${PD_BG[s]}">${td(s ? '' : `<input type="checkbox" data-chg="pdSel" data-pid="${esc(pid)}" data-id="${esc(t.id)}" ${sel.has(t.id) ? 'checked' : ''} style="width:auto">`)}${td(D(t.date))}${td(esc(t.party || ''))}${td(`<span class="note">${esc(t.sn || t.doc || '')} ${esc(t.sub || '')}</span>`)}${td(M(egp(t)), 1)}${pIds.map(id => td(M(shareOf(t, id)), 1)).join('')}${td(s === 'g' ? (b?.st === 'legacy' ? L('مستلم قبل كده', 'Received before') : b ? L(`اتصرف — كشف ${b.no}`, 'Paid') : L('استلمه الشريك بنفسه', 'Taken by partner')) : s === 'y' ? L(`في كشف ${b.no}`, 'In statement') : '—')}</tr>`; }),
      `${td('')}${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td(M(sum(xs, egp)), 1)}${pIds.map(id => td(M(sum(xs, t => shareOf(t, id))), 1)).join('')}${td('')}`, 'stack') || empty(L('مفيش تحصيلات عملاء في المشروع ده', 'No collections'))}
    <p class="note">${L('«صرف» بيعمل سند مسحوبات للشريك بنصيبه من الكشف (مسودة للاعتماد). لما كل الشركاء في الكشف يتصرفلهم، الصفوف بتبقى خضرا. المصروفات مش مخصومة هنا — صافي المشروع في «رصيد كل الشركاء».', 'Pay creates a draft partner withdrawal.')}</p></div>`;
}
ACT.pdSel = el => { const s = PD.sel[el.dataset.pid] || (PD.sel[el.dataset.pid] = new Set()); el.checked ? s.add(el.dataset.id) : s.delete(el.dataset.id); render(); };
ACT.pdSelAll = el => { const pid = el.dataset.pid, S0 = pdState(pid); PD.sel[pid] = new Set(pdColls(pid).filter(t => !S0.st(t)).map(t => t.id)); render(); };
async function pdMake(pid, st) {
  if (!(CAN.owner || (typeof canFin === 'function' && canFin()))) return toast(L('للمالك والمدير المالي', 'Owner / finance only'));
  const p = get('projects', pid), ids = [...(PD.sel[pid] || [])], xs = ids.map(id => get('txns', id)).filter(Boolean); if (!xs.length) return;
  const amt = {}; xs.forEach(t => pdShares(p, t.date).forEach(s => { if (s.partner && +s.pct) amt[s.partner] = Math.round(((amt[s.partner] || 0) + egp(t) * s.pct / 100) * 100) / 100; }));
  if (!Object.keys(amt).length) return toast(L('المشروع مالوش نسب شركاء — حطها الأول من «تعديل النسب»', 'Set the partner shares first'));
  const no = String(list('pdist').filter(b => b.pid === pid).length + 1).padStart(3, '0');
  if (!(await askYesNo(st === 'legacy' ? L(`${N(xs.length)} تحصيل (${N(sum(xs, egp))}) هيتعلّموا «مستلمة قبل كده» (أخضر) من غير سندات. ده للتحصيلات اللي الشركاء أخدوها قبل النظام.`, 'Mark as received?') : L(`كشف ${no}: ${N(xs.length)} تحصيل بإجمالي ${N(sum(xs, egp))}<br>${Object.entries(amt).map(([k, v]) => `${esc(pstName(k))}: <b>${N(v)}</b>`).join('<br>')}`, 'Create statement?')))) return;
  const id = uid('pd'); if (await save('pdist', id, { pid, no, at: new Date().toISOString(), rows: xs.map(t => t.id), amt, st, pay: {} }, 'pdist')) { PD.sel[pid] = new Set(); toast(st === 'legacy' ? L('اتعلّمت ✓', 'Marked ✓') : L(`اتعمل كشف ${no} ✓`, 'Statement ✓')); render(); }
}
ACT.pdStmt = el => pdMake(el.dataset.pid, 'stmt');
ACT.pdLegacy = el => pdMake(el.dataset.pid, 'legacy');
ACT.pdVoid = async el => { const b = get('pdist', el.dataset.b); if (!b) return; if (Object.keys(b.amt || {}).some(k => pdPaid(b, k))) return toast(L('اتصرف منه لشريك — امسح سند الصرف الأول', 'Already paid to a partner'));
  if (!(await askYesNo(L(`إلغاء كشف ${esc(b.no)}؟ التحصيلات بترجع من غير لون.`, 'Cancel statement?')))) return; const { id, by: _b, at: _a, ...d } = b; await save('pdist', id, { ...d, void: TODAY }, 'pdist'); render(); };
ACT.pdPay = el => { const b = get('pdist', el.dataset.b), pt = el.dataset.p; if (!b) return;
  modal(L(`صرف لـ ${pstName(pt)} — كشف ${b.no}`, 'Pay partner'), `<div class="fg">${fld('amount', L('المبلغ', 'Amount'), b.amt[pt], 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('acc', L('من خزنة / بنك', 'From'), accOpts(''), 'select', 'wide')}${fld('method', L('الطريقة', 'Method'), opt([['transfer', L('تحويل', 'Transfer')], ['cash', L('نقدي', 'Cash')], ['cheque', L('شيك', 'Cheque')]], 'transfer'), 'select')}</div>`,
    `<button class="btn pri" data-ok>${L('إرسال للاعتماد', 'Send for approval')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f.querySelector('#mf') || f); if (!(o.amount > 0) || !o.acc) return toast(L('اكتب المبلغ واختار الخزنة', 'Amount and account'));
      const tid = uid('t'); if (!(await save('txns', tid, { date: o.date, dir: 'out', cat: 'partners', sub: 'مسحوبات شريك', partner: pt, party: pstName(pt), pid: b.pid, amount: o.amount, acc: o.acc, method: o.method, st: 'draft', pdist: b.id, note: L(`صرف تحصيلات — كشف ${b.no}`, `Collections statement ${b.no}`) }))) return;
      const cur = get('pdist', b.id), { id, by: _b, at: _a, ...d } = cur; await save('pdist', id, { ...d, pay: { ...(cur.pay || {}), [pt]: { tx: tid, at: TODAY } } }, 'pdist'); dlg().close(); toast(L('سند الصرف اتبعت للاعتماد ✓', 'Sent for approval ✓')); render(); }); };
ACT.pdPrint = el => { const b = get('pdist', el.dataset.b); if (!b) return; const p = get('projects', b.pid), xs = (b.rows || []).map(id => get('txns', id)).filter(Boolean), pIds = Object.keys(b.amt || {});
  const html = `<div style="padding:26px 30px;font-size:11px;color:#2A1A20;direction:rtl"><div style="display:flex;justify-content:space-between;border-bottom:2px solid #720F39;padding-bottom:8px">${typeof logoImg === 'function' ? logoImg(170) : ''}<div style="text-align:left"><b style="font-size:16px;color:#720F39">${L('كشف تحصيلات للشركاء', 'Partners collections statement')}</b><br>${esc(b.pid)} — ${L('كشف', 'No.')} ${esc(b.no)}<br>${esc(String(b.at).slice(0, 10))}</div></div>
    <table style="width:100%;border-collapse:collapse;margin-top:10px"><tr style="background:#720F39;color:#fff">${[L('التاريخ', 'Date'), L('العميل', 'Customer'), L('المبلغ', 'Amount'), ...pIds.map(pstName)].map(h => `<th style="padding:4px 6px;text-align:right">${esc(h)}</th>`).join('')}</tr>
    ${xs.map(t => `<tr><td style="padding:3px 6px;border-bottom:1px solid #eee">${esc(t.date)}</td><td style="padding:3px 6px;border-bottom:1px solid #eee">${esc(t.party || '')}</td><td style="padding:3px 6px;border-bottom:1px solid #eee">${N(egp(t))}</td>${pIds.map(id => `<td style="padding:3px 6px;border-bottom:1px solid #eee">${N(egp(t) * +((pdShares(p, t.date).find(s => s.partner === id) || {}).pct || 0) / 100)}</td>`).join('')}</tr>`).join('')}
    <tr style="background:#F8F1F3;font-weight:700"><td colspan="2" style="padding:4px 6px">${L('الإجمالي', 'Total')}</td><td style="padding:4px 6px">${N(sum(xs, egp))}</td>${pIds.map(id => `<td style="padding:4px 6px">${N(b.amt[id])}</td>`).join('')}</tr></table>
    ${pstSign(pIds.map(pstName))}</div>`;
  savePdf(html, `Collections-${b.pid}-${b.no}.pdf`); };
// open from the partners screen (uses the project chosen in the reports card)
{ const base = VIEWS.partners.render; VIEWS.partners.render = function () { if (Q.prep?.k === 'pdist') return pdView(Q.prep.pid); const h = base.apply(this, arguments);
  return h.replace(/(<button class="btn" data-act="pstRep" data-k="coll">[^<]*<\/button>)/, `$1<button class="btn pri" data-act="pstRep" data-k="pdist">${L('🟢🟡 تحصيلات المشروع للشركاء', '🟢🟡 Collections by partner')}</button>`); }; }
{ const base = ACT.pstRep; ACT.pstRep = el => { if (el.dataset.k === 'pdist') { const f = el.closest('.card'), pid = f?.querySelector('[name=rpid]')?.value || ''; if (!pid) return toast(L('اختار المشروع', 'Choose the project')); Q.prep = { k: 'pdist', pid }; render(); return scrollTo(0, 0); } return base(el); }; }
