'use strict';
/* ================= Employee custody (عهد) and custody settlements (تصفية عهدة) =================
   accounts {type:'custody', emp?, holder?}  one custody account per person (linked to an employee when possible)
   giving custody   = a normal transfer (xfer) from a cash box / bank into the custody account
   settlement       = one statement with many lines; each line becomes its own payment voucher from the custody
                      account, on its own project / item / party, sharing a settlement id (stl). All go to Approvals,
                      so every project is charged automatically once approved. Cash returned = transfer back to a box.
   aging            = first-in-first-out: the oldest money given that is not yet covered by approved spending / returns */
const CUS0 = { days: 30 };
const CUSS = () => ({ ...CUS0, ...(S.settings?.custody || {}) });
const cusAccs = () => list('accounts').filter(a => a.type === 'custody');
const cusHolder = a => (a.emp && get('employees', a.emp)?.name) || a.holder || a.name;
const OUT_CATS = ['construction', 'admin', 'salesExp', 'rent', 'land', 'tax', 'other'];
function cusStat(a) {
  const all = Object.entries(S.txns || {}).map(([id, d]) => ({ id, ...d })).filter(t => t.acc === a.id && t.st !== 'cancelled' && t.st !== 'rejected');
  const P = all.filter(posted), ins = P.filter(t => t.dir === 'in'), outs = P.filter(t => t.dir === 'out');
  const given = (+a.opening || 0) + sum(ins, t => t.amount), spent = sum(outs.filter(t => t.cat !== 'xfer'), t => t.amount), back = sum(outs.filter(t => t.cat === 'xfer'), t => t.amount);
  const pend = all.filter(t => !posted(t) && t.dir === 'out'), pending = sum(pend, t => t.amount);
  const bal = given - spent - back;
  // FIFO: walk the money given oldest first, consume it by everything approved out of the account
  const lots = [...((+a.opening || 0) ? [{ d: a.openD || '2026-12-08', v: +a.opening }] : []), ...ins.map(t => ({ d: t.date, v: +t.amount || 0 }))].sort((x, y) => String(x.d).localeCompare(String(y.d)));
  let used = spent + back, oldest = '';
  for (const l of lots) { if (used >= l.v - 0.005) { used -= l.v; continue; } oldest = l.d; break; }
  const days = bal > 0.5 && oldest ? Math.max(0, Math.round((new Date(TODAY) - new Date(oldest)) / 864e5)) : 0;
  return { given, spent, back, pending, bal, free: bal - pending, oldest: bal > 0.5 ? oldest : '', days, late: bal > 0.5 && days > CUSS().days, pendN: new Set(pend.map(t => t.stl || t.id)).size };
}
VIEWS.custody = { render() {
  const A = cusAccs(), lim = CUSS().days, rows = A.map(a => ({ a, s: cusStat(a) })).sort((x, y) => y.s.days - x.s.days);
  const tot = k => sum(rows, r => r.s[k]);
  const stls = {}; Object.entries(S.txns || {}).forEach(([id, t]) => { if (t.stl && A.some(a => a.id === t.acc)) (stls[t.stl] = stls[t.stl] || []).push({ id, ...t }); });
  const recent = Object.entries(stls).map(([k, ts]) => ({ k, ts, d: ts[0].date, acc: ts[0].acc, amt: sum(ts.filter(t => t.cat !== 'xfer'), t => t.amount), open: ts.some(t => !posted(t) && t.st !== 'rejected' && t.st !== 'cancelled') })).sort((x, y) => String(y.d).localeCompare(String(x.d))).slice(0, 40);
  const fin = (window.ACCESS && ACCESS.fullFin) ? ACCESS.fullFin() : CAN.owner || CAN.approve;
  return `<div class="kpis">${kpi(L('رصيد العهد المفتوحة', 'Open custody'), M(tot('bal')), `${N(rows.filter(r => r.s.bal > 0.5).length)} ${L('شخص', 'holders')}`, true)}${kpi(L('تصفيات مستنية اعتماد', 'Settlements awaiting approval'), M(tot('pending')))}${kpi(L(`متأخرة أكتر من ${lim} يوم`, `Older than ${lim} days`), N(rows.filter(r => r.s.late).length), M(sum(rows.filter(r => r.s.late), r => r.s.bal)))}</div>
  <div class="card"><div class="bar"><h2 class="grow" style="margin:0">${L('العهد', 'Custody')}</h2>${fin ? `<button class="btn ghost" data-act="cusSet">${L('مدة التنبيه', 'Alert period')}: ${N(lim)} ${L('يوم', 'days')}</button> ${wbtn('cusNew', L('+ عهدة لموظف', '+ Custody holder'), '', 'ghost')} ` : ''}${wbtn('cusGive', L('صرف عهدة', 'Give custody'), '', 'ghost')} ${wbtn('cusSettle', L('تصفية عهدة', 'Settle custody'))}</div>
    ${rows.length ? table([{ h: L('صاحب العهدة', 'Holder') }, { h: L('اتصرف له', 'Given'), n: 1 }, { h: L('مصروفات معتمدة', 'Approved spending'), n: 1 }, { h: L('رجّعه', 'Returned'), n: 1 }, { h: L('في تصفية مستنية', 'Pending settlement'), n: 1 }, { h: L('المتبقي عليه', 'Outstanding'), n: 1 }, { h: L('أقدم مبلغ ماتسوّاش', 'Oldest unsettled') }, { h: '' }],
      rows.map(({ a, s }) => `<tr class="${s.late ? 'bad' : ''}">${td(`<b>${esc(cusHolder(a))}</b>${a.emp ? '' : `<br><span class="note">${L('مش مربوطة بموظف', 'not linked to an employee')}</span>`}<br><span class="note">${esc(a.name)}</span>`)}${td(N(s.given), 1)}${td(N(s.spent), 1)}${td(N(s.back), 1)}${td(s.pending ? `<span class="pill warn">${N(s.pending)}</span>` : '—', 1)}${td(`<b>${N(s.bal)}</b>`, 1)}${td(s.oldest ? `${esc(s.oldest)}<br><span class="${s.late ? 'bad' : 'note'}">${N(s.days)} ${L('يوم', 'days')}</span>` : `<span class="pill ok">${L('مسوّاة', 'Settled')}</span>`)}${td(`<button class="btn sm" data-act="cusSettle" data-id="${esc(a.id)}" ${CAN.write ? '' : 'disabled'}>${L('تصفية', 'Settle')}</button> <button class="btn sm ghost" data-act="cusGive" data-id="${esc(a.id)}" ${CAN.write ? '' : 'disabled'}>${L('صرف', 'Give')}</button> <button class="btn sm ghost" data-act="cusStmt" data-id="${esc(a.id)}">${L('كشف', 'Statement')}</button>${fin ? ` <button class="btn sm ghost" data-act="cusLink" data-id="${esc(a.id)}">${L('ربط بموظف', 'Link')}</button>` : ''}`)}</tr>`),
      `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${['given', 'spent', 'back', 'pending', 'bal'].map(k => td(`<b>${N(tot(k))}</b>`, 1)).join('')}<td></td><td></td></tr>`, 'stack') : empty(L('مفيش عهد لسه — ضيف صاحب عهدة الأول', 'No custody holders yet'), fin ? `<button class="btn pri" data-act="cusNew">${L('+ عهدة لموظف', '+ Custody holder')}</button>` : '')}
    <p class="note">${L('المتبقي = اللي اتصرف له − المصروفات المعتمدة − اللي رجّعه. «أقدم مبلغ ماتسوّاش» محسوب بالأقدم فالأقدم، والصف الأحمر عدّى مدة التنبيه.', 'Outstanding = given − approved spending − returned. Oldest unsettled is first-in-first-out; red rows passed the alert period.')}</p></div>
  <div class="card"><h2>${L('آخر التصفيات', 'Recent settlements')}</h2>${recent.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('صاحب العهدة', 'Holder') }, { h: L('البنود', 'Lines'), n: 1 }, { h: L('المشروعات', 'Projects') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الحالة', 'Status') }, { h: '' }],
    recent.map(r => { const a = get('accounts', r.acc) || {}; const ps = [...new Set(r.ts.filter(t => t.cat !== 'xfer').map(t => t.pid || '—'))]; return `<tr>${td(esc(r.d))}${td(esc(cusHolder(a)))}${td(N(r.ts.filter(t => t.cat !== 'xfer').length), 1)}${td(esc(ps.join('، ')))}${td(N(r.amt), 1)}${td(r.open ? `<span class="pill warn">${L('مستنية اعتماد', 'Awaiting approval')}</span>` : `<span class="pill ok">${L('معتمدة', 'Approved')}</span>`)}${td(`<button class="btn sm ghost" data-act="cusView" data-k="${esc(r.k)}">${L('عرض', 'View')}</button>${r.open && fin ? ` <button class="btn sm" data-act="cusApprove" data-k="${esc(r.k)}">${L('اعتماد التصفية كلها', 'Approve all')}</button>` : ''}`)}</tr>`; }), '', 'stack') : empty(L('مفيش تصفيات لسه', 'No settlements yet'))}</div>`;
} };
ACT.cusSet = () => modal(L('مدة التنبيه للعهد', 'Custody alert period'), fld('days', L('عهدة عدّى عليها أكتر من كام يوم من غير تصفية تبقى متأخرة؟', 'Days before an unsettled custody is late'), CUSS().days, 'number'), `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => { const d = +readForm(f).days || 30; const { id: _i, by: _b, at: _a, ...keep } = S.settings?.custody || {}; if (await save('settings', 'custody', { ...keep, days: d }, 'custody-policy')) dlg().close(); });
ACT.cusNew = () => {
  const linked = new Set(cusAccs().map(a => a.emp).filter(Boolean));
  modal(L('صاحب عهدة جديد', 'New custody holder'), `<div class="fg">${fld('emp', L('الموظف', 'Employee'), opt([['', L('— مش موظف (اكتب الاسم تحت) —', '— not an employee —')], ...list('employees').filter(e => e.active !== false && !linked.has(e.id)).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map(e => [e.id, e.name])]), 'select')}${fld('holder', L('أو الاسم', 'Or name'), '')}${fld('opening', L('رصيد عهدة مفتوح معاه النهارده (لو فيه)', 'Open balance today (if any)'), '', 'number')}${fld('openD', L('من تاريخ', 'Since'), TODAY, 'date')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), nm = o.emp ? empName(o.emp) : String(o.holder || '').trim(); if (!nm) return toast(L('اختار الموظف أو اكتب الاسم', 'Choose an employee or type a name'));
      if (await save('accounts', uid('acc'), { name: L('عهدة – ', 'Custody – ') + nm, type: 'custody', cur: 'EGP', rate: 1, co: curCo() === 'c' ? 'c' : 'p', emp: o.emp || '', holder: nm, opening: +o.opening || 0, openD: o.openD || TODAY }, 'custody-new')) dlg().close();
    });
};
ACT.cusLink = el => {
  const a = get('accounts', el.dataset.id); if (!a) return;
  modal(L('ربط العهدة بموظف', 'Link custody to an employee'), fld('emp', L('الموظف', 'Employee'), opt([['', '—'], ...list('employees').map(e => [e.id, e.name])], a.emp || ''), 'select'), `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => { const { id: _i, by: _b, at: _a, ...d } = a, e = readForm(f).emp; if (await save('accounts', a.id, { ...d, emp: e, holder: e ? empName(e) : d.holder }, 'custody-link')) dlg().close(); });
};
ACT.cusGive = async el => {
  const a = el.dataset.id ? get('accounts', el.dataset.id) : null;
  if (a) { const s = cusStat(a); if (s.late && !(await askYesNo(L(`${esc(cusHolder(a))} عليه ${N(s.bal)} من عهدة عدّى عليها ${N(s.days)} يوم من غير تصفية. تصرف له عهدة جديدة برضه؟`, `${cusHolder(a)} still holds ${N(s.bal)} for ${s.days} days. Give more anyway?`), L('أيوه اصرف', 'Give anyway'), L('لأ', 'No')))) return; }
  ACT.xferTx();
  const to = document.querySelector('dialog [name=to]'); if (to && a) to.value = a.id;
  const t = document.querySelector('dialog h2, dialog .mh'); if (t) t.textContent = L('صرف عهدة', 'Give custody');
};
ACT.cusStmt = el => {
  const a = get('accounts', el.dataset.id); if (!a) return; const s = cusStat(a);
  const ts = Object.entries(S.txns || {}).map(([id, d]) => ({ id, ...d })).filter(t => t.acc === a.id && t.st !== 'cancelled').sort((x, y) => String(x.date).localeCompare(String(y.date)));
  let run = +a.opening || 0;
  modal(L('كشف عهدة', 'Custody statement') + ' — ' + esc(cusHolder(a)), `<div class="kpis">${kpi(L('المتبقي عليه', 'Outstanding'), M(s.bal), s.oldest ? `${L('من', 'since')} ${esc(s.oldest)}` : '', true)}${kpi(L('مستني اعتماد', 'Pending'), M(s.pending))}</div>` +
    table([{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Item') }, { h: L('المشروع', 'Project') }, { h: L('له', 'In'), n: 1 }, { h: L('عليه', 'Out'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }, { h: L('الحالة', 'Status') }],
      [...(run ? [`<tr>${td(esc(a.openD || ''))}${td(L('رصيد مفتوح', 'Opening'))}${td('')}${td(N(run), 1)}${td('')}${td(N(run), 1)}${td('')}</tr>`] : []), ...ts.map(t => { const p = posted(t); if (p) run += (t.dir === 'in' ? 1 : -1) * (+t.amount || 0); return `<tr class="${p ? '' : 'muted'}">${td(esc(t.date || ''))}${td(`${t.cat === 'xfer' ? esc(t.sub || '') : `${cat(t.cat)} · ${esc(t.sub || '')}`}${t.party && t.cat !== 'xfer' ? `<br><span class="note">${esc(t.party)}</span>` : ''}`)}${td(esc(t.pid || ''))}${td(t.dir === 'in' ? N(t.amount) : '', 1)}${td(t.dir === 'out' ? N(t.amount) : '', 1)}${td(p ? N(run) : '', 1)}${td(p ? '' : `<span class="pill ${t.st === 'rejected' ? 'bad' : 'warn'}">${t.st === 'rejected' ? L('مرفوض', 'Rejected') : L('مستني اعتماد', 'Pending')}</span>`)}</tr>`; })], '', 'stack'), `<button class="btn" data-x>${L('قفل', 'Close')}</button>`, f => { const x = f.querySelector('[data-x]'); if (x) x.onclick = () => dlg().close(); });
};
// ---------- settlement ----------
const cusLine = (i, l = {}) => `<tr data-l="${i}"><td><select name="pid${i}" style="min-width:120px">${opt([['', '—']]) + projOpts(l.pid || '')}</select></td>
  <td><select name="cat${i}">${opt(OUT_CATS.map(k => [k, L(...CATS[k])]), l.cat || 'construction')}</select></td>
  <td><input name="sub${i}" list="cusSubs" value="${esc(l.sub || '')}" placeholder="${L('البند الفرعي', 'Sub-item')}" style="min-width:120px"></td>
  <td><input name="party${i}" value="${esc(l.party || '')}" placeholder="${L('المورد / المستلم', 'Paid to')}" style="min-width:110px"></td>
  <td><input name="amt${i}" type="number" step="0.01" value="${l.amount || ''}" style="width:100px"></td>
  <td><input name="doc${i}" value="${esc(l.doc || '')}" placeholder="${L('فاتورة', 'Invoice')}" style="width:80px"></td>
  <td><input name="note${i}" value="${esc(l.note || '')}" style="min-width:120px"></td><td><button type="button" class="btn sm ghost" data-del="${i}">✕</button></td></tr>`;
const CAT_GUESS = s => { const t = normA(s || ''); for (const k of OUT_CATS) if (normA(L(...CATS[k])).includes(t) || t.includes(normA(CATS[k][0]).slice(0, 5))) return k; if (/انشا|خرسان|حديد|مقاول|عمال|بناء|موقع/.test(t)) return 'construction'; if (/تسويق|اعلان|مبيعات/.test(t)) return 'salesExp'; return t ? 'admin' : 'construction'; };
ACT.cusSettle = el => {
  const A = cusAccs(); if (!A.length) return toast(L('مفيش عهد — ضيف صاحب عهدة الأول', 'No custody holders yet'));
  const a0 = (el.dataset.id && get('accounts', el.dataset.id)) || A[0], boxes = list('accounts').filter(x => x.type !== 'custody');
  const subs = [...new Set([...CONS_SUBS, ...Object.values(SUBS).flat().map(x => x[0])])];
  let n = 0;
  modal(L('تصفية عهدة', 'Custody settlement'), `<p class="sub">${L('كل سطر بيتعمل سند صرف من العهدة على مشروعه وبنده — وكلهم بيروحوا الاعتمادات مع بعض. أول ما يتعتمدوا كل مشروع بيتحمّل مصروفه لوحده ورصيد العهدة بيقل.', 'Each line becomes a payment voucher from the custody on its own project and item; all go to Approvals together.')}</p>
    <div class="fg">${fld('acc', L('العهدة', 'Custody'), opt(A.map(a => [a.id, `${cusHolder(a)} — ${L('متاح', 'available')} ${N(cusStat(a).free)}`]), a0.id), 'select')}${fld('date', L('تاريخ التصفية', 'Date'), TODAY, 'date')}${fld('ref', L('رقم كشف التصفية (اختياري)', 'Statement no. (optional)'), '')}</div>
    <datalist id="cusSubs">${subs.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    <div style="overflow:auto"><table class="tbl" id="cusT"><thead><tr><th>${L('المشروع', 'Project')}</th><th>${L('البند', 'Item')}</th><th>${L('البند الفرعي', 'Sub-item')}</th><th>${L('اتدفع لـ', 'Paid to')}</th><th>${L('المبلغ', 'Amount')}</th><th>${L('فاتورة', 'Invoice')}</th><th>${L('البيان', 'Note')}</th><th></th></tr></thead><tbody></tbody></table></div>
    <div class="bar"><button type="button" class="btn sm ghost" data-add>${L('+ سطر', '+ Line')}</button><button type="button" class="btn sm ghost" data-paste>${L('لصق من Excel', 'Paste from Excel')}</button><span class="grow"></span><b id="cusTot"></b></div>
    <div id="cusPaste" style="display:none"><p class="note">${L('انسخ من Excel أعمدة بالترتيب ده: المشروع · البند · البند الفرعي · اتدفع لـ · المبلغ · رقم الفاتورة · البيان', 'Copy columns in this order: project · item · sub-item · paid to · amount · invoice · note')}</p><textarea id="cusPT" rows="5" style="width:100%"></textarea><button type="button" class="btn sm" data-pok>${L('ضيف السطور', 'Add lines')}</button></div>
    <div class="fg" style="margin-top:8px">${fld('ret', L('نقدية رجّعها للخزينة (اختياري)', 'Cash returned (optional)'), '', 'number')}${fld('retAcc', L('رجعت لخزينة', 'Returned to'), opt([['', '—'], ...boxes.map(b => [b.id, b.name])]), 'select')}</div>
    <div id="cusMsg"></div>`,
    `<button class="btn pri" data-ok>${L('إرسال التصفية للاعتماد', 'Send for approval')}</button>`, f => {
      const tb = f.querySelector('#cusT tbody');
      const add = l => { tb.insertAdjacentHTML('beforeend', cusLine(n++, l)); };
      const lines = () => [...tb.querySelectorAll('tr')].map(tr => { const i = tr.dataset.l, g = k => f.querySelector(`[name=${k}${i}]`)?.value || ''; return { pid: g('pid'), cat: g('cat'), sub: g('sub').trim(), party: g('party').trim(), amount: +g('amt') || 0, doc: g('doc').trim(), note: g('note').trim() }; }).filter(l => l.amount);
      const upd = () => { const acc = get('accounts', f.querySelector('[name=acc]').value), s = acc ? cusStat(acc) : { free: 0 }, t = sum(lines(), l => l.amount) + (+f.querySelector('[name=ret]').value || 0); f.querySelector('#cusTot').innerHTML = `${L('الإجمالي', 'Total')} ${N(t)} / ${L('المتاح', 'available')} ${N(s.free)}${t > s.free + 0.5 ? ` <span class="bad">${L('أكبر من المتاح', 'over the available balance')}</span>` : ''}`; };
      add(); add(); add();
      f.addEventListener('input', upd); f.addEventListener('change', upd);
      f.querySelector('[data-add]').onclick = () => add();
      tb.addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (d) { d.closest('tr').remove(); upd(); } });
      f.querySelector('[data-paste]').onclick = () => { const p = f.querySelector('#cusPaste'); p.style.display = p.style.display === 'none' ? '' : 'none'; };
      f.querySelector('[data-pok]').onclick = () => {
        const txt = f.querySelector('#cusPT').value, P = list('projects'); let k = 0, bad = 0;
        [...tb.querySelectorAll('tr')].forEach(tr => { if (!(+f.querySelector(`[name=amt${tr.dataset.l}]`)?.value)) tr.remove(); });
        txt.split(/\r?\n/).map(r => r.split('\t')).filter(c => c.some(x => x.trim())).forEach(c => {
          const amt = pNum(c[4]); if (!(amt > 0)) { bad++; return; }
          const pq = normA(c[0] || ''), pid = (P.find(p => normA(p.id) === pq || normA(p.name) === pq) || P.find(p => pq && (normA(p.id).includes(pq) || pq.includes(normA(p.id)))))?.id || '';
          add({ pid, cat: CAT_GUESS(c[1]), sub: (c[2] || '').trim(), party: (c[3] || '').trim(), amount: amt, doc: (c[5] || '').trim(), note: (c[6] || '').trim() }); k++;
        });
        f.querySelector('#cusPT').value = ''; f.querySelector('#cusPaste').style.display = 'none'; upd(); toast(L(`اتضاف ${k} سطر`, `${k} lines added`) + (bad ? L(` — ${bad} سطر من غير مبلغ اتساب`, ` — ${bad} skipped`) : ''));
      };
      upd();
      f.querySelector('[data-ok]').onclick = async e => {
        const o = readForm(f), acc = get('accounts', o.acc), L_ = lines(), ret = +o.ret || 0;
        if (!acc) return toast(L('اختار العهدة', 'Choose the custody'));
        if (!L_.length && !ret) return toast(L('ضيف سطر واحد على الأقل', 'Add at least one line'));
        const noP = L_.filter(l => !l.pid).length; if (noP) return toast(L(`${noP} سطر من غير مشروع — كل مصروف لازم يتحمّل على مشروع أو مركز تكلفة`, `${noP} lines without a project`));
        if (ret && !o.retAcc) return toast(L('اختار الخزينة اللي رجعت لها النقدية', 'Choose where the cash went back'));
        const s = cusStat(acc), t = sum(L_, l => l.amount) + ret;
        if (t > s.free + 0.5) return toast(L(`التصفية (${N(t)}) أكبر من المتاح في العهدة (${N(s.free)}). لو الموظف صرف من جيبه، اصرف له الفرق عهدة الأول وبعدين صفّي.`, `Settlement exceeds the available custody (${N(s.free)}).`), 'bad');
        e.target.disabled = true; S.__bulk = 1;
        const stl = uid('st'), ref = String(o.ref || '').trim(), lab = L('تصفية عهدة', 'Custody settlement') + ' — ' + cusHolder(acc) + (ref ? ` (${ref})` : ''); let ok = 0;
        try {
          for (const l of L_) if (await save('txns', uid('t'), { dir: 'out', acc: acc.id, pid: l.pid, cat: l.cat, sub: l.sub, party: l.party || cusHolder(acc), amount: l.amount, date: o.date, method: 'cash', st: 'draft', stl, doc: l.doc || ref, note: [lab, l.note].filter(Boolean).join(' · ') }, 'custody-settle')) ok++;
          if (ret) { const B = get('accounts', o.retAcc), x = uid('t'), y = uid('t'), base = { date: o.date, cat: 'xfer', amount: ret, method: 'cash', st: 'draft', stl, note: lab + ' · ' + L('نقدية مرتجعة', 'cash returned') };
            if (await save('txns', x, { ...base, dir: 'out', acc: acc.id, party: B.name, sub: L('تحويل إلى ', 'Transfer to ') + B.name, pair: y }) && await save('txns', y, { ...base, dir: 'in', acc: B.id, party: acc.name, sub: L('تحويل من ', 'Transfer from ') + acc.name, pair: x })) ok++; }
        } finally { delete S.__bulk; }
        dlg().close(); toast(L(`التصفية راحت للاعتمادات ✓ (${ok} سند)`, `Settlement sent ✓ (${ok} vouchers)`)); render();
      };
    });
};
ACT.cusView = el => {
  const ts = Object.entries(S.txns || {}).map(([id, d]) => ({ id, ...d })).filter(t => t.stl === el.dataset.k); if (!ts.length) return;
  const a = get('accounts', ts.find(t => get('accounts', t.acc)?.type === 'custody')?.acc) || {};
  modal(L('تصفية عهدة', 'Custody settlement') + ' — ' + esc(cusHolder(a)), table([{ h: L('المشروع', 'Project') }, { h: L('البند', 'Item') }, { h: L('اتدفع لـ', 'Paid to') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الحالة', 'Status') }],
    ts.filter(t => !(t.cat === 'xfer' && t.dir === 'in')).map(t => `<tr>${td(esc(t.pid || '—'))}${td(t.cat === 'xfer' ? L('نقدية مرتجعة', 'Cash returned') : `${cat(t.cat)} · ${esc(t.sub || '')}`)}${td(esc(t.party || ''))}${td(N(t.amount), 1)}${td(posted(t) ? `<span class="pill ok">${L('معتمد', 'Approved')}</span>` : t.st === 'rejected' ? `<span class="pill bad">${L('مرفوض', 'Rejected')}</span>` : `<span class="pill warn">${t.st === 'pending_pm' ? L('عند مدير المشروع', 'With PM') : L('مستني اعتماد', 'Pending')}</span>`)}</tr>`)), `<button class="btn" data-x>${L('قفل', 'Close')}</button>`, f => { const x = f.querySelector('[data-x]'); if (x) x.onclick = () => dlg().close(); });
};
ACT.cusApprove = async el => {
  const ids = Object.entries(S.txns || {}).filter(([, t]) => t.stl === el.dataset.k && !posted(t) && t.st !== 'rejected' && t.st !== 'cancelled' && !(t.cat === 'xfer' && t.dir === 'in')).map(([id]) => id);
  if (!ids.length) return;
  if (!(await askYesNo(L(`اعتماد ${ids.length} سند في التصفية دي مرة واحدة؟ بنود الإنشاء هتروح بعدها لمدير المشروع.`, `Approve all ${ids.length} vouchers? Construction lines then go to the project manager.`), L('اعتمد', 'Approve'), L('لأ', 'No')))) return;
  let ok = 0; S.__bulk = 1; try { for (const id of ids) if (await approveRec('txns', id, true)) ok++; } finally { delete S.__bulk; }
  toast(L(`اتعتمد ${ok} من ${ids.length}`, `${ok} of ${ids.length} approved`)); render();
};
