'use strict';
/* ================= APPROVAL CYCLE: finance manager → (site & contractor costs) project manager ================= */
const needsPm = (c, r) => (c === 'txns' && r.dir === 'out' && r.cat === 'construction') || c === 'certs';
const roleOf = () => (window.ACCESS && ACCESS.on() ? ACCESS.me()?.role : null);
const canFin = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner) return true; const r = roleOf(); return r ? ['fin', 'rev'].includes(r) && b.approve : !!b.approve; };
const canPm = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner) return true; const r = roleOf(); return r ? ['pm', 'fin'].includes(r) && b.approve : !!b.approve; };
const stage = r => r.st === 'approved' ? 'done' : r.st === 'pending_pm' ? 'pm' : r.st === 'rejected' ? 'rej' : r.st === 'cancelled' ? 'x' : 'fin';
// a payment may not take a cash box below zero: blocked for staff, the owner is asked
async function cashOk(c, r, quiet) {
  if (c !== 'txns' || r.dir !== 'out' || !r.acc) return true;
  const two = needsPm(c, r), st = stage(r); if (two && st === 'fin') return true;           // money leaves only at the last approval
  const a = get('accounts', r.acc) || S.accounts?.[r.acc]; if (!a) return true;
  const after = accBal({ id: r.acc, ...a }) - (+r.amount || 0); if (after >= 0) return true;
  const msg = L(`الخزينة «${a.name}» مش فيها رصيد كفاية: بعد الصرف هتبقى ${N(after)}.`, `«${a.name}» does not have enough: it would be ${N(after)}.`);
  toast(msg + L(' حوّل لها فلوس الأول.', ' Transfer money to it first.'), 'bad'); return false;
}
async function approveRec(c, id, quiet) {
  const r = get(c, id); if (!r) return false;
  if (!(await cashOk(c, r, quiet))) return false;
  const { id: _i, by: _b, at: _a, ...d } = r, now = new Date().toISOString(), st = stage(r);
  if (st === 'fin') {
    if (!canFin()) { if (!quiet) toast(L('الاعتماد الأول للمدير المالي', 'First approval belongs to the finance manager')); return false; }
    const two = needsPm(c, r);
    return save(c, id, { ...d, st: two ? 'pending_pm' : 'approved', ap: { ...(r.ap || {}), fin: { by: ME.id || '', at: now } } }, two ? 'approve' : 'approve');
  }
  if (st === 'pm') {
    if (!canPm()) { if (!quiet) toast(L('الاعتماد التاني لمدير المشروع', 'Second approval belongs to the project manager')); return false; }
    return save(c, id, { ...d, st: 'approved', ap: { ...(r.ap || {}), pm: { by: ME.id || '', at: now } } }, 'approve-pm');
  }
  return false;
}
ACT.approve = async el => { if (await approveRec(el.dataset.c, el.dataset.id)) toast(L('تم الاعتماد', 'Approved')); };
ACT.reject = el => {
  const c = el.dataset.c, id = el.dataset.id, r = get(c, id); if (!r) return;
  if (!(canFin() || (stage(r) === 'pm' && canPm()))) return toast(L('مش من صلاحيتك', 'Not allowed'));
  modal(L('رفض المستند', 'Reject'), `${fld('why', L('سبب الرفض (هيظهر لمنشئ الحركة)', 'Reason (shown to the creator)'), '', 'text', 'wide')}`, `<button class="btn pri" data-ok>${L('رفض', 'Reject')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const why = readForm(f).why; if (!String(why || '').trim()) return toast(L('اكتب السبب', 'Enter a reason'));
    const { id: _i, by: _b, at: _a, ...d } = get(c, id);
    if (await save(c, id, { ...d, st: 'rejected', rej: { by: ME.id || '', at: new Date().toISOString(), why } }, 'reject')) dlg().close();
  });
};
ACT.resubmit = async el => { const c = el.dataset.c, r = get(c, el.dataset.id); if (!r) return; const { id, by: _b, at: _a, rej, ...d } = r; if (await save(c, id, { ...d, st: 'draft', lastRej: rej }, 'resubmit')) toast(L('اتبعت للاعتماد تاني', 'Resubmitted')); };
ACT.unapprove = el => setStatus(el.dataset.c, el.dataset.id, 'draft');
/* reversing voucher for an approved one */
ACT.reverseTx = el => {
  const t = get('txns', el.dataset.id); if (!t || !posted(t)) return;
  if (t.revBy) return toast(L('السند ده اتعمله قيد عكسي قبل كده', 'Already reversed'));
  if (!canFin()) return toast(L('القيد العكسي للمدير المالي', 'Only the finance manager can reverse'));
  modal(L('قيد عكسي', 'Reversing voucher'), `<p class="sub">${L('هيتعمل سند معاكس بنفس المبلغ والحساب والمشروع، ويروح للاعتماد. السند الأصلي هيفضل زي ما هو ومتعلّم عليه إنه اتعكس.', 'An opposite voucher with the same amount, account and project is created and sent for approval. The original stays and is marked as reversed.')}</p>
    <p><b>${esc(t.sn || t.doc || '')}</b> · ${M(t.amount)} · ${esc(t.party || '')}</p>${fld('why', L('سبب التصحيح', 'Reason'), '', 'text', 'wide')}`, `<button class="btn pri" data-ok>${L('إنشاء القيد العكسي', 'Create reversal')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const why = readForm(f).why; if (!String(why || '').trim()) return toast(L('اكتب السبب', 'Enter a reason'));
      const { id, by, at, sn, st, ap, imp, cby, cat0, att, ...d } = t, nid = uid('t');
      if (!(await save('txns', nid, { ...d, date: TODAY, dir: t.dir === 'in' ? 'out' : 'in', rev: id, note: `${L('قيد عكسي للسند', 'Reversal of')} ${t.sn || t.doc || ''} — ${why}`, st: 'draft' }, 'reverse'))) return;
      const cur = get('txns', id), { id: _i, by: _b, at: _a, ...cd } = cur; await save('txns', id, { ...cd, revBy: nid }, 'reverse'); dlg().close(); toast(L('اتعمل القيد العكسي وراح للاعتماد', 'Reversal created and sent for approval'));
    });
};
/* ---------- the approvals screen ---------- */
function apprItems() {
  const tx = list('txns').filter(t => !t.imp && ['fin', 'pm', 'rej'].includes(stage(t))).map(t => ({ c: 'txns', r: t }));
  const cs = list('certs').filter(x => ['fin', 'pm', 'rej'].includes(stage(x))).map(x => ({ c: 'certs', r: x }));
  return [...tx, ...cs];
}
VIEWS.appr = {
  t: ['<b>الاعتمادات</b>', '<b>Approvals</b>'],
  render() {
    const all = apprItems(), w = Q.apW || (canFin() ? 'fin' : canPm() ? 'pm' : 'all'), d = Q.apD || '', pid = Q.apP || '', cat0 = Q.apC || '', who = Q.apU || '';
    const rows = all.filter(({ c, r }) => (w === 'all' ? stage(r) !== 'rej' : stage(r) === w) && (!d || (c === 'txns' ? r.dir === d : d === 'cert')) && (!pid || r.pid === pid) && (!cat0 || r.cat === cat0) && (!who || (r.cby || r.by) === who)).sort((a, b) => (a.r.date || '').localeCompare(b.r.date || ''));
    const users = [...new Set(all.map(x => x.r.cby || x.r.by).filter(Boolean))];
    const pin = all.filter(x => x.c === 'txns' && x.r.dir === 'in' && stage(x.r) !== 'rej'), pout = all.filter(x => x.c === 'txns' && x.r.dir === 'out' && stage(x.r) !== 'rej');
    const W = [['fin', 'بانتظار المدير المالي', 'Awaiting finance'], ['pm', 'بانتظار مدير المشروع', 'Awaiting project manager'], ['rej', 'مرفوضة (ترجع للمنشئ)', 'Rejected'], ['all', 'كل المعلق', 'All pending']];
    const amt = x => x.c === 'txns' ? egp(x.r) : +x.r.net || +x.r.gross || +x.r.total || 0;
    const bar = `<div class="bar" style="flex-wrap:wrap"><div class="seg">${W.map(([k, a, e]) => `<button data-act="apW" data-v="${k}" aria-pressed="${k === w}">${L(a, e)} <span class="num">${all.filter(x => k === 'all' ? stage(x.r) !== 'rej' : stage(x.r) === k).length}</span></button>`).join('')}</div>
      <select data-chg="apD" style="max-width:150px"><option value="">${L('قبض وصرف', 'All')}</option>${opt([['in', L('قبض', 'Receipts')], ['out', L('صرف', 'Payments')], ['cert', L('مستخلصات', 'Certificates')]], d)}</select>
      <select data-chg="apP" style="max-width:200px"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select>
      <select data-chg="apC" style="max-width:180px"><option value="">${L('كل البنود', 'All items')}</option>${optMap(CATS, cat0)}</select>
      ${users.length ? `<select data-chg="apU" style="max-width:180px"><option value="">${L('كل المنشئين', 'All creators')}</option>${users.map(u => `<option value="${esc(u)}" ${u === who ? 'selected' : ''}>${uname(u)}</option>`).join('')}</select>` : ''}</div>`;
    const kp = `<div class="kpis">${kpi(L('خزينة التحصيلات المعلقة', 'Pending collections'), M(sum(pin, amt)), `${N(pin.length)} ${L('سند قبض لسه ما دخلش الخزينة', 'receipts not yet in the treasury')}`, true)}${kpi(L('مصروفات معلقة', 'Pending payments'), M(sum(pout, amt)), `${N(pout.length)} ${L('سند صرف لسه ما اتخصمش', 'payments not yet deducted')}`)}</div>`;
    const can = ({ r }) => (stage(r) === 'fin' && canFin()) || (stage(r) === 'pm' && canPm());
    const body = rows.slice(0, 500).map(x => { const r = x.r, st = stage(r);
      return `<tr>${td(can(x) ? `<input type="checkbox" data-ap="${esc(x.c)}|${esc(r.id)}" aria-label="${L('اختيار', 'Select')}">` : '')}${td(D(r.date))}${td(`<span class="num">${esc(r.sn || r.doc || '')}</span><br><button class="btn sm ghost" data-act="apDet" data-c="${x.c}" data-id="${esc(r.id)}" aria-expanded="false">${L('تفاصيل ▾', 'Details ▾')}</button>`)}${td(x.c === 'certs' ? `<span class="pill">${L('مستخلص', 'Certificate')}</span>` : r.dir === 'in' ? `<span class="pill ok">${L('قبض', 'In')}</span>` : `<span class="pill warn">${L('صرف', 'Out')}</span>`)}${td(esc(x.c === 'certs' ? get('vendors', r.vendor)?.name || '' : r.party || ''))}${td(esc(r.pid || ''))}${td(x.c === 'certs' ? esc(r.desc || '') : cat(r.cat) + (r.sub ? ` <span class="sub">· ${esc(r.sub)}</span>` : ''))}${td(esc(get('accounts', r.acc)?.name || ''))}${td(M(amt(x)), 1)}${td(typeof whoStamp === 'function' ? whoStamp(r) : uname(r.cby || r.by))}${td(attList(r).length ? attBtn(x.c, r, '') : r.noAtt ? `<span class="pill warn">${L('بدون مرفقات', 'No attachment')}</span> ${attBtn(x.c, r, L('إرفاق', 'Attach'))}` : '')}
        ${td(stPill(r.st, r) + (st === 'rej' && r.rej?.why ? `<br><span class="sub bad">${esc(r.rej.why)}</span>` : '') + (r.ap?.fin ? `<br><span class="sub">✓ ${L('مالي', 'Finance')}</span>` : ''))}
        ${td(`${can(x) ? `<button class="btn sm pri" data-act="approve" data-c="${x.c}" data-id="${esc(r.id)}">${st === 'pm' ? L('اعتماد مدير المشروع', 'PM approve') : L('اعتماد', 'Approve')}</button> <button class="btn sm" data-act="reject" data-c="${x.c}" data-id="${esc(r.id)}">${L('رفض', 'Reject')}</button>` : ''}${x.c === 'txns' && typeof canEditTx === 'function' && canEditTx(r) ? `<button class="btn sm" data-act="editTx" data-id="${esc(r.id)}">${L('تعديل', 'Edit')}</button> ` : ''}${st === 'rej' && CAN.write ? `<button class="btn sm" data-act="resubmit" data-c="${x.c}" data-id="${esc(r.id)}">${L('إعادة إرسال', 'Resubmit')}</button>` : ''}${st === 'rej' && x.c === 'txns' && (CAN.owner || (r.cby || r.by) === ME.id) ? ` <button class="btn sm ghost bad" data-act="del" data-c="txns" data-id="${esc(r.id)}">${L('حذف', 'Delete')}</button>` : ''}${x.c === 'txns' ? ` <button class="btn sm ghost" data-act="printTx" data-id="${esc(r.id)}">PDF</button> <button class="btn sm ghost" data-act="imgTx" data-id="${esc(r.id)}">${L('صورة', 'Image')}</button>` : ''}`)}</tr>`; });
    return bar + kp + `<div class="card"><div class="bar"><h2 class="grow">${L('المستندات', 'Documents')} <small>${N(rows.length)}</small></h2>${rows.some(can) ? `<button class="btn sm" data-act="apSelAll">${L('اختيار الكل', 'Select all')}</button><button class="btn sm pri" data-act="apBulk">${L('اعتماد المختار', 'Approve selected')}</button>` : ''}</div>
      ${rows.length ? table([{ h: '' }, { h: L('التاريخ', 'Date') }, { h: L('الرقم', 'No.') }, { h: L('النوع', 'Type') }, { h: L('الجهة', 'Party') }, { h: L('المشروع', 'Project') }, { h: L('البند', 'Item') }, { h: L('الخزينة / البنك', 'Account') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('أنشأه / آخر تعديل', 'Created / last edit') }, { h: L('مرفقات', 'Files') }, { h: L('المرحلة', 'Stage') }, { h: '' }], body, `<tr>${td('')}${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td('')}${td('')}${td('')}${td('')}${td('')}${td('')}${td(`<b>${N(sum(rows, amt))}</b>`, 1)}${td('')}${td('')}${td('')}${td('')}</tr>`, 'stack') : empty(L('مفيش مستندات في المرحلة دي ✓', 'Nothing waiting here ✓'))}</div>
      <p class="note">${L('سندات الصرف على المقاولات ومصروفات الموقع والمستخلصات: المدير المالي ثم مدير المشروع. باقي السندات: المدير المالي بس. ولا جنيه بيتخصم أو يتضاف للخزينة أو العهدة أو المشروع قبل الاعتماد النهائي، والسندات المستوردة القديمة معتمدة كأرصدة تاريخية.', 'Construction / site payments and certificates: finance manager then project manager. Others: finance manager only. Nothing touches a treasury, custody or project before final approval; imported history counts as approved.')}</p>`;
  }
};
ACT.apW = el => { Q.apW = el.dataset.v; render(); };
['apD', 'apP', 'apC', 'apU'].forEach(k => { ACT[k] = el => { Q[k] = el.value; render(); }; });
ACT.apSelAll = () => document.querySelectorAll('#view [data-ap]').forEach(b => b.checked = true);
ACT.apBulk = async el => {
  const sel = [...document.querySelectorAll('#view [data-ap]:checked')].map(b => b.dataset.ap.split('|')); if (!sel.length) return toast(L('اختار مستند واحد على الأقل', 'Select at least one'));
  el.disabled = true; let n = 0; for (const [c, id] of sel) { if (await approveRec(c, id, true)) n++; el.textContent = `${n} / ${sel.length}`; }
  toast(L(`تم اعتماد ${n} مستند`, `${n} approved`)); render();
};
/* ---------- printable voucher with serial and signature boxes ---------- */
const AR1 = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const AR10 = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'], AR100 = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
function ar3(n) { const h = Math.floor(n / 100), r = n % 100, p = []; if (h) p.push(AR100[h]); if (r) p.push(r < 20 ? AR1[r] : (r % 10 ? AR1[r % 10] + ' و' : '') + AR10[Math.floor(r / 10)]); return p.join(' و'); }
function arWords(v) {
  let n = Math.floor(Math.abs(+v || 0)); if (!n) return 'صفر';
  const S = [['', '', ''], ['ألف', 'ألفان', 'آلاف'], ['مليون', 'مليونان', 'ملايين'], ['مليار', 'ملياران', 'مليارات']], parts = []; let i = 0;
  while (n > 0 && i < 4) { const c = n % 1000; if (c) { const [one, two, many] = S[i]; parts.unshift(!i ? ar3(c) : c === 1 ? one : c === 2 ? two : c <= 10 ? ar3(c) + ' ' + many : ar3(c) + ' ' + one); } n = Math.floor(n / 1000); i++; }
  return parts.join(' و') + ' جنيه مصري فقط لا غير';
}
// installment / payment behind a receipt: contract, unit, floor, due date
function payInfo(t) {
  let c = t.contract ? get('contracts', t.contract) : null;
  if (!c) c = list('contracts').find(k => (k.inst || []).some(i => t.id && i.tx === t.id)) || null;
  let n = c && t.id ? (c.inst || []).findIndex(i => i.tx === t.id) : -1;
  if (c && n < 0 && t.inst != null) n = +t.inst;
  if (c && n < 0 && t.chequeNo) { const q = list('cheques').find(q => q.contract === c.id && q.no === t.chequeNo); if (q && q.inst != null) n = +q.inst; }
  const u = get('units', c?.unit || t.unit), i = c && n >= 0 ? c.inst[n] : null;
  const rem = c ? sum((c.inst || []).filter(x => x.s !== 'paid'), x => +x.a || 0) : 0;
  return c || u ? { c, u, i, n, tot: (c?.inst || []).length, rem } : null;
}
async function voucherPage(t) {
  const ids = [t.cby, t.ap?.fin?.by, t.ap?.pm?.by].filter(Boolean); let ps = {}; try { if (U && ids.length) ps = await U.profiles(ids) || {}; } catch (e) {}
  const nm = id => esc(ps[id]?.name || ps[id]?.email || (id && (id === ME.id ? ME.name : NAMES[id])) || '');
  const inn = t.dir === 'in', title = inn ? 'سند قبض' : 'سند صرف', acc = get('accounts', t.acc), ok = posted(t), P = payInfo(t);
  const B = '#720F39', G = '#D9B267', INK = '#2A1A20', MUTED = '#7A6870', LINE = '#E6D9DE', TINT = '#F8F1F3';
  const cell = (k, v, wide) => v ? `<div style="${wide ? 'grid-column:1/-1;' : ''}display:flex;gap:8px;padding:6px 2px;border-bottom:1px solid ${LINE};font-size:13px;min-width:0"><span style="color:${MUTED};font-weight:600;white-space:nowrap">${k}</span><span style="color:${INK};overflow:hidden">${v}</span></div>` : '';
  const sig = (k, v) => `<div style="flex:1;text-align:center"><div style="font-size:11.5px;color:${MUTED}">${k}</div><div style="min-height:16px;font-weight:600;font-size:12px">${v || ''}</div><div style="border-bottom:1.2px solid ${INK};height:30px;margin:0 6px"></div></div>`;
  const proj = t.pid ? (get('projects', t.pid)?.name || t.pid) : '';
  const inst = P ? `<div style="margin:10px 34px 0;background:${TINT};border-radius:10px;padding:8px 14px;display:grid;grid-template-columns:repeat(4,1fr);gap:4px 12px;font-size:12.5px;position:relative">
      ${[['الوحدة', P.u?.code], ['الدور', P.u?.floor], ['المشروع', proj], ['العقد', P.c?.doc],
         ['البند', P.i ? (KINDS[P.i.k]?.[0] || 'قسط') + (P.n >= 0 ? ` رقم ${P.n + 1} من ${P.tot}` : '') : t.sub], ['تاريخ الاستحقاق', P.i ? String(P.i.d || '').split('-').reverse().join('/') : ''], ['قيمة القسط', P.i ? N(P.i.a) : ''], ['المتبقي على العميل', P.c ? N(P.rem) : '']]
        .filter(([, v]) => v).map(([k, v]) => `<div><div style="color:${MUTED};font-size:11px">${k}</div><b style="color:${INK};font-weight:600">${esc(String(v))}</b></div>`).join('')}</div>` : '';
  const half = copy => `<div style="position:relative;height:561px;display:flex;flex-direction:column;overflow:hidden">
    <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:.04">${logoImg(430)}</div>
    <div style="height:7px;background:${B}"></div>
    <div style="padding:16px 34px 0;display:flex;justify-content:space-between;align-items:center;position:relative">
      <div style="display:flex;align-items:center;gap:14px"><div><div style="font-size:25px;font-weight:600;color:${B};line-height:1.1">${title}</div><div style="width:28px;height:2.5px;background:${G};margin-top:6px"></div></div>
        <span style="border:1.5px solid ${copy ? MUTED : B};color:${copy ? MUTED : B};border-radius:99px;padding:1px 12px;font-size:12.5px;font-weight:600">${copy ? 'صورة' : 'أصل'}</span></div>
      <div style="font-size:12.5px;color:${MUTED};line-height:1.7">رقم السند <b style="color:${INK};font-size:14px;direction:ltr;unicode-bidi:embed">${esc(t.sn || t.doc || '—')}</b><br>التاريخ <b style="color:${INK};font-size:14px">${D(t.date)}</b><br>أصدره <b style="color:${INK};font-size:13px">${nm(t.cby) || '—'}</b></div>
      ${logoImg(185)}
    </div>
    <div style="margin:12px 34px 0;background:${B};color:#fff;border-radius:10px;padding:10px 18px;display:flex;justify-content:space-between;align-items:center;gap:16px;position:relative">
      <span style="font-size:13px;line-height:1.5"><span style="opacity:.8">${inn ? 'المبلغ المستلم' : 'المبلغ المصروف'}</span><br>${arWords(t.amount)}</span>
      <b style="font-size:26px;direction:ltr;unicode-bidi:embed;white-space:nowrap">${N(t.amount)} <span style="font-size:14px;font-weight:500">${esc(acc?.cur || 'EGP')}</span></b></div>
    <div style="margin:6px 34px 0;display:grid;grid-template-columns:1fr 1fr;column-gap:24px;position:relative">
      ${cell(inn ? 'استلمنا من' : 'صرفنا إلى', `<b>${esc(t.party || '')}</b>`, 1)}${cell('وذلك عن', esc([cat(t.cat), t.sub].filter(Boolean).join(' — ')))}${P ? '' : cell('المشروع', esc(proj))}
      ${cell('طريقة السداد', esc(lab(METHODS, t.method)) + (t.chq || t.chequeNo ? ` — شيك <b>${esc(t.chq || t.chequeNo)}</b>` : ''))}${cell('الخزينة / البنك', esc(acc?.name || ''))}
      ${cell('الدور / الكمية', P ? '' : esc([t.stage, t.qty ? `${t.qty} ${t.uom || ''}` : ''].filter(Boolean).join(' · ')))}${cell('البيان', esc(String(t.note || '').split(' | ')[0]), 1)}</div>
    ${inst}
    <div style="flex:1"></div>
    <div style="display:flex;gap:8px;margin:0 30px 10px;align-items:flex-end;position:relative">${sig('المستلم', '')}${sig('المحاسب', nm(t.cby))}${sig('المدير المالي', nm(t.ap?.fin?.by))}${needsPm('txns', t) ? sig('مدير المشروع', nm(t.ap?.pm?.by)) : ''}
      <span style="border:2px solid ${ok ? B : '#b42318'};color:${ok ? B : '#b42318'};border-radius:7px;padding:2px 10px;font-weight:600;font-size:12px;transform:rotate(-4deg);white-space:nowrap;margin-inline-start:6px">${ok ? 'معتمد ✓' : 'مسودة'}</span></div>
    <div style="background:${B};color:#fff;padding:7px 34px;display:flex;justify-content:space-between;font-size:11.5px">
      <span><b style="font-size:14px;direction:ltr;unicode-bidi:embed">16926</b> · Building 1 · Third Floor · Office 312</span><span style="opacity:.75">طُبع ${D(TODAY)} ${new Date().toTimeString().slice(0, 5)}</span></div>
  </div>`;
  return `<div style="width:794px;height:1123px;background:#fff;color:${INK};font-family:Plex,'IBM Plex Sans Arabic',sans-serif">${half(0)}<div style="height:1px;border-top:1.5px dashed #B89AA5;position:relative"><span style="position:absolute;left:50%;top:-9px;transform:translateX(-50%);background:#fff;padding:0 8px;font-size:11px;color:#B89AA5">✂ قص هنا</span></div>${half(1)}</div>`;
}
const vName = t => `${t.dir === 'in' ? 'سند قبض' : 'سند صرف'}-${t.sn || t.doc || t.id}`;
// open a voucher on screen (no download needed); PDF / image / print from here
ACT.viewTx = async el => {
  const t = get('txns', el.dataset.id); if (!t) return;
  const html = await voucherPage(t);
  modal(`${t.dir === 'in' ? L('سند قبض', 'Receipt') : L('سند صرف', 'Payment')} ${esc(t.sn || t.doc || '')}`,
    `<div class="vview"><div class="vpage">${html}</div></div>`,
    `<button class="btn pri" data-act="printTx" data-id="${esc(t.id)}">PDF</button><button class="btn" data-act="imgTx" data-id="${esc(t.id)}">${L('صورة', 'Image')}</button>${(t.att || []).length ? `<button class="btn" data-act="viewAtt" data-c="txns" data-id="${esc(t.id)}">${L('المرفقات', 'Attachments')} (${N(t.att.length)})</button>` : ''}`,
    (f, d) => { d.classList.add('wide'); const fit = () => { const box = f.querySelector('.vview'), pg = f.querySelector('.vpage'); if (!box || !pg) return; const k = Math.min(1, (box.clientWidth - 4) / 794); pg.style.transform = `scale(${k})`; box.style.height = Math.ceil(1123 * k) + 'px'; }; fit(); setTimeout(fit, 60); });
};
// the general manager can send an approved voucher back to "pending" with a recorded reason
const isGM = () => { const b = (window.ACCESS && ACCESS.base) || CAN; return !!b.owner || roleOf() === 'mgmt'; };
ACT.unapproveTx = el => {
  const c = el.dataset.c || 'txns', r = get(c, el.dataset.id); if (!r) return;
  if (!isGM()) return toast(L('إلغاء الاعتماد للمدير العام بس', 'Only the general manager can un-approve'));
  modal(L('إلغاء الاعتماد', 'Un-approve'), `<p class="sub">${L('المستند هيرجع «بانتظار الاعتماد» ويقدر يتعدّل، وبعدين يتعتمد تاني. السبب هيتسجل في سجل الرقابة.', 'It goes back to pending, can be corrected and approved again. The reason is logged in the audit trail.')}</p>${fld('why', L('سبب إلغاء الاعتماد', 'Reason'), '', 'text', 'wide')}`,
    `<button class="btn pri" data-ok>${L('إلغاء الاعتماد', 'Un-approve')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const why = readForm(f).why; if (!String(why || '').trim()) return toast(L('اكتب السبب', 'Enter a reason'));
      const { id: _i, by: _b, at: _a, ap: _p, ...d } = get(c, r.id);
      if (await save(c, r.id, { ...d, st: 'draft', unap: [...(d.unap || []), { by: ME.id || '', at: new Date().toISOString(), why }] }, 'unapprove')) { dlg().close(); toast(L('اتلغى الاعتماد ✓', 'Un-approved ✓')); }
    });
};
ACT.printTx = async el => { const t = get('txns', el.dataset.id); if (t) await savePdf(await voucherPage(t), vName(t) + '.pdf', true); };
ACT.imgTx = async el => { const t = get('txns', el.dataset.id); if (t) await saveImg(await voucherPage(t), vName(t) + '.png'); };
/* ---------- small hover hints on every button ---------- */
const TIPS = { approve: ['اعتماد المستند — بعده بس بيأثر على الأرصدة', 'Approve — only then it affects balances'], reject: ['رفض ورجوعه للمنشئ بسبب', 'Reject with a reason'], printTx: ['تنزيل السند PDF على ورقة A4 باللوجو', 'Voucher as an A4 PDF'], imgTx: ['تنزيل السند صورة PNG (للواتساب)', 'Voucher as a PNG image'], reverseTx: ['تصحيح سند معتمد بسند معاكس', 'Correct an approved voucher with a reversing one'], openContract: ['فتح العقد وجدول أقساطه', 'Open the contract'], drill: ['عرض السجلات اللي ورا الرقم', 'Show the records behind this figure'], exportView: ['تصدير جداول الشاشة لملف Excel', 'Export this screen to Excel'], print: ['طباعة الشاشة', 'Print this screen'], newTx: ['تسجيل سند جديد (يروح للاعتماد)', 'New voucher (goes for approval)'], del: ['حذف (للمستندات غير المعتمدة فقط)', 'Delete (unapproved only)'], navToggle: ['فتح / ضم أقسام الشاشة', 'Expand / collapse'], editShares: ['تعديل نسب الشركاء (لازم 100%)', 'Edit partner shares (must total 100%)'], applyPen: ['إضافة غرامة التأخير للعقد', 'Charge the late penalty'], apBulk: ['اعتماد كل المختار مرة واحدة', 'Approve all selected'] };
function addTips(root) {
  root.querySelectorAll('button, a.btn, [data-act]').forEach(b => { if (b.title) return; const k = b.dataset?.act, t = TIPS[k] ? L(TIPS[k][0], TIPS[k][1]) : (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60); if (t) b.title = t; });
}
new MutationObserver(() => { clearTimeout(addTips.t); addTips.t = setTimeout(() => addTips(document.body), 120); }).observe(document.documentElement, { childList: true, subtree: true });
