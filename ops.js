'use strict';
/* ================= operations: month close, daily cash count, budget alerts, partner-taken collections, WhatsApp reminders ================= */
const opsFin = () => { const b = (window.ACCESS && ACCESS.base) || CAN; return b.owner || (typeof canFin === 'function' ? canFin() : b.approve); };
const opsOwner = () => ((window.ACCESS && ACCESS.base) || CAN).owner;

/* ---------- 1) month close: nothing dated in a closed month can be added, edited, approved or deleted ---------- */
const CLOSE_COLS = new Set(['txns', 'certs', 'vpay', 'invoices']);
const closeUpto = () => S.settings?.close?.upto || '';
const backDays = () => { const v = S.settings?.close?.back; return v === undefined || v === '' || isNaN(+v) ? 3 : Math.max(0, +v); };
const isClosedD = d => !!d && !!closeUpto() && String(d).slice(0, 7) <= closeUpto();
const closeMsg = d => L(`شهر ${String(d).slice(0, 7)} مقفول — مينفعش تضيف أو تعدّل أو تعتمد حاجة بتاريخ فيه. لو محتاج، المالك يفتح الشهر من «الخزائن والبنوك ← قفل الشهور».`, `Month ${String(d).slice(0, 7)} is closed.`);
{ const base = save; save = async function (c, id, data, action) {
  if (CLOSE_COLS.has(c) && !S.__restore) {
    const old = S[c]?.[id], d = isClosedD(data?.date) ? data.date : isClosedD(old?.date) ? old.date : '';
    if (d) { toast(closeMsg(d)); window.BUSYBTN?.release?.(); return false; }
  }
  // staff (not the owner / finance manager) can't enter or move a voucher further back than the allowed days
  if (CLOSE_COLS.has(c) && !S.__restore && !opsFin() && data?.date) {
    const old = S[c]?.[id], lim = addD(TODAY, -backDays());
    if (data.date < lim && (!old || old.date !== data.date)) { toast(L(`مش مسموح تسجل حركة بتاريخ أقدم من ${backDays()} يوم (قبل ${D(lim)}). لو الحركة قديمة فعلاً، المدير المالي هو اللي يسجلها.`, `Dates older than ${backDays()} days are not allowed`)); window.BUSYBTN?.release?.(); return false; }
  }
  // a partner's share of a customer collection is not approved until the partner confirmed he got it
  if (c === 'txns' && data?.pcNeed && !data.pc && posted(data)) { toast(L('لازم الشريك يأكّد استلام المبلغ الأول — من «الشركاء والأرباح ← مستني تأكيد الشريك»', 'The partner must confirm receipt first')); window.BUSYBTN?.release?.(); return false; }
  return base.apply(this, arguments);
}; }
{ const base = remove; remove = async function (c, id) {
  const r = S[c]?.[id];
  if (CLOSE_COLS.has(c) && r && isClosedD(r.date)) return toast(closeMsg(r.date));
  return base.apply(this, arguments);
}; }
const opsMonths = () => { const out = [], d = new Date(TODAY + 'T00:00:00'); for (let i = 1; i <= 24; i++) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`); } return out; };
function closeCard() {
  if (!opsFin()) return '';
  const u = closeUpto(), drafts = m => list('txns').filter(t => t.date && t.date.slice(0, 7) <= m && !posted(t) && !['rejected', 'cancelled'].includes(t.st)).length;
  return `<div class="card"><h2>🔒 ${L('قفل الشهور', 'Month close')}</h2>
    <p class="sub">${u ? L(`مقفول لحد آخر شهر <b>${u}</b>. مفيش أي سند أو مستخلص أو فاتورة بتاريخ في الفترة دي يتضاف أو يتعدّل أو يتعتمد أو يتمسح.`, `Closed through <b>${u}</b>.`) : L('مفيش شهور مقفولة لسه. بعد ما تراجع الشهر وتطابق البنك والخزنة، اقفله عشان محدش يعدّل فيه بعد كده.', 'No month closed yet.')}</p>
    <div class="bar"><select name="closeM" style="max-width:200px">${opsMonths().map(m => `<option value="${m}" ${m === u ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <button class="btn pri" data-act="closeMonth">${L('اقفل لحد الشهر ده', 'Close through this month')}</button>
      ${u && opsOwner() ? `<button class="btn" data-act="reopenMonth">${L('افتح آخر شهر مقفول', 'Reopen last closed month')}</button>` : ''}</div>
    <div class="bar" style="margin-top:10px"><span>${L('الموظفين (غير المالك والمدير المالي) يقدروا يسجلوا أو يعدّلوا تاريخ حركة لحد', 'Staff may date entries back up to')}</span><input type="number" min="0" name="backD" value="${backDays()}" style="max-width:80px"><span>${L('يوم ورا بس', 'days')}</span><button class="btn" data-act="backSave">${L('حفظ', 'Save')}</button></div>
    <p class="note">${L('مثلاً 3 = المحاسب يقدر يسجل حركة النهارده أو آخر 3 أيام بس. أي حركة أقدم بيسجلها المدير المالي. ده متطبق على السيرفر كمان.', 'E.g. 3 = today or the last 3 days only. Enforced on the server too.')}</p>
    ${(() => { const n = drafts(opsMonths()[0]); return n ? `<p class="note">⚠️ ${L(`فيه ${N(n)} سند لسه مش معتمد بتاريخ الشهر اللي فات أو قبله — اعتمدهم أو ارفضهم قبل القفل.`, `${n} vouchers still pending`)}</p>` : ''; })()}</div>`;
}
ACT.closeMonth = async el => {
  const m = el.closest('.card').querySelector('[name=closeM]').value; if (!m) return;
  const n = list('txns').filter(t => t.date && t.date.slice(0, 7) <= m && !posted(t) && !['rejected', 'cancelled'].includes(t.st)).length;
  if (n) return toast(L(`فيه ${N(n)} سند مش معتمد بتاريخ لحد ${m} — اعتمدهم أو ارفضهم الأول`, `${n} vouchers still pending`));
  if (closeUpto() && m < closeUpto() && !opsOwner()) return toast(L('رجوع القفل لشهر أقدم للمالك بس', 'Only the owner can move the close back'));
  if (!(await askYesNo(L(`هتقفل كل الشهور لحد ${m}. بعد كده محدش يقدر يضيف أو يعدّل أي سند بتاريخ فيها. متأكد؟`, `Close through ${m}?`)))) return;
  const old = S.settings?.close || {}, hist = [...(old.hist || []), { upto: m, by: ME.id, name: ME.name, at: new Date().toISOString() }].slice(-50);
  if (await save('settings', 'close', { ...(S.settings?.close || {}), upto: m, hist }, 'month-close')) { toast(L(`اتقفل لحد ${m} ✓`, `Closed through ${m}`)); render(); }
};
ACT.backSave = async el => {
  const v = Math.max(0, Math.round(+el.closest('.card').querySelector('[name=backD]').value || 0)), old = S.settings?.close || {};
  if (await save('settings', 'close', { ...old, back: v }, 'backdate-days')) { toast(L(`اتحفظ ✓ — الموظفين يقدروا يرجعوا ${v} يوم بس`, 'Saved ✓')); render(); }
};
ACT.reopenMonth = async () => {
  if (!opsOwner()) return; const u = closeUpto(); if (!u) return;
  const [y, mo] = u.split('-').map(Number), prev = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  if (!(await askYesNo(L(`هتفتح شهر ${u} تاني للتعديل. متأكد؟`, `Reopen ${u}?`)))) return;
  const old = S.settings?.close || {}, hist = [...(old.hist || []), { upto: prev, reopen: u, by: ME.id, name: ME.name, at: new Date().toISOString() }].slice(-50);
  if (await save('settings', 'close', { ...(S.settings?.close || {}), upto: prev < '2000' ? '' : prev, hist }, 'month-reopen')) render();
};

/* ---------- 2) daily cash count: what is really in the box against the system balance ---------- */
{ const inner = window.ACLF; window.ACLF = (c, a) => { const b = inner ? inner(c, a) : a; if (c !== 'cashcount' || !window.ACCESS || !ACCESS.on()) return b; const s = ACCESS.myAccs(); return s ? b.filter(x => s.has(x.acc)) : b; }; }
const ccBoxes = () => list('accounts').filter(a => a.type === 'cash' || a.type === 'custody');
const ccToday = acc => list('cashcount').filter(x => x.acc === acc && x.date === TODAY).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
function cashCard() {
  const bx = ccBoxes(); if (!bx.length) return '';
  const hist = list('cashcount').sort((a, b) => String(b.at || b.date).localeCompare(String(a.at || a.date))).slice(0, 12);
  return `<div class="card"><h2>🧮 ${L('جرد الخزنة اليومي', 'Daily cash count')}</h2>
    <p class="sub">${L('آخر اليوم عِدّ الفلوس اللي في الخزنة فعلاً واكتبها. السيستم بيقارنها بالرصيد المعتمد، ولو فيه فرق بيبلّغ المدير المالي.', 'At day end, count the cash and enter it; any difference is reported.')}</p>
    ${table([{ h: L('الخزنة', 'Box') }, { h: L('الرصيد في السيستم', 'System balance'), n: 1 }, { h: L('الموجود فعلاً', 'Counted'), n: 1 }, { h: L('الفرق', 'Difference'), n: 1 }, { h: '' }],
      bx.map(a => { const c = ccToday(a.id), sys = accBal(a); return `<tr>${td(`<b>${esc(a.name)}</b>`)}${td(N(sys), 1)}${td(c ? N(c.counted) : `<input type="number" step="any" data-cc="${esc(a.id)}" style="max-width:150px" placeholder="${L('اكتب المبلغ', 'amount')}">`, 1)}${td(c ? `<b class="num ${c.diff ? 'bad' : 'br'}">${c.diff ? N(c.diff) : '✓ 0'}</b>` : '', 1)}${td(c ? `<span class="note">${L('اتجرد النهارده', 'counted today')}</span>` : `<button class="btn sm pri" data-act="ccSave" data-id="${esc(a.id)}">${L('حفظ الجرد', 'Save')}</button>`)}</tr>`; }), '', 'stack')}
    ${hist.length ? `<h3 style="margin-top:12px">${L('آخر عمليات الجرد', 'Recent counts')}</h3>${table([{ h: L('التاريخ', 'Date') }, { h: L('الخزنة', 'Box') }, { h: L('السيستم', 'System'), n: 1 }, { h: L('الموجود', 'Counted'), n: 1 }, { h: L('الفرق', 'Diff'), n: 1 }, { h: L('بواسطة', 'By') }, { h: L('ملاحظة', 'Note') }],
      hist.map(x => `<tr>${td(D(x.date))}${td(esc(S.accounts?.[x.acc]?.name || x.acc))}${td(N(x.sys), 1)}${td(N(x.counted), 1)}${td(`<span class="num ${x.diff ? 'bad' : ''}">${N(x.diff)}</span>`, 1)}${td(esc(x.name || ''))}${td(esc(x.note || '') + (x.diff && !x.seen && opsFin() ? ` <button class="btn sm" data-act="ccSeen" data-id="${esc(x.id)}">${L('تم الاطلاع', 'Seen')}</button>` : ''))}</tr>`), '', 'stack')}` : ''}</div>`;
}
ACT.ccSave = async el => {
  const id = el.dataset.id, a = get('accounts', id), inp = el.closest('tr').querySelector('[data-cc]'), v = +String(inp?.value ?? '').replace(/,/g, '');
  if (!a || inp?.value === '' || isNaN(v)) return toast(L('اكتب المبلغ الموجود في الخزنة', 'Enter the counted amount'));
  const sys = Math.round(accBal(a) * 100) / 100, diff = Math.round((v - sys) * 100) / 100;
  const put = async note => { if (await save('cashcount', uid('cc'), { acc: id, date: TODAY, sys, counted: v, diff, note, name: ME.name, uid: ME.id }, 'cash-count')) { toast(diff ? L('اتسجل — الفرق اتبلّغ للمدير المالي', 'Saved — difference reported') : L('اتسجل ✓ مفيش فرق', 'Saved ✓')); render(); return true; } };
  if (!diff) return put('');
  modal(L('فيه فرق في الجرد', 'Count difference'), `<p>${L('رصيد السيستم', 'System balance')}: <b class="num">${N(sys)}</b> — ${L('الموجود', 'Counted')}: <b class="num">${N(v)}</b> — ${L('الفرق', 'Difference')}: <b class="num bad">${N(diff)}</b></p>${fld('note', L('اكتب سبب الفرق', 'Reason for the difference'), '', 'textarea', 'wide')}`,
    `<button class="btn pri" data-ok>${L('حفظ الجرد', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => { const n = String(readForm(f).note || '').trim(); if (!n) return toast(L('لازم تكتب سبب الفرق', 'A reason is required')); if (await put(n)) dlg().close(); });
};
ACT.ccSeen = async el => { const x = S.cashcount?.[el.dataset.id]; if (!x) return; const { by: _b, at: _a, ...d } = x; if (await save('cashcount', el.dataset.id, { ...d, at: x.at, seen: 1 }, 'cash-count-seen')) render(); };
{ const base = VIEWS.treasury.acc; VIEWS.treasury.acc = function () { return base.apply(this, arguments) + cashCard() + closeCard(); }; }

/* ---------- 3) budget overruns of construction work (per stage / per category) ---------- */
function budgetOver() {
  const out = [], work = list('certs').filter(c => c.kind === 'cert' && c.st === 'approved');
  list('projects').forEach(p => { const bud = p.cbud || {}; ['stage', 'cat'].forEach(k => Object.entries(bud[k] || {}).forEach(([g, b]) => { b = +b; if (!b) return; const w = sum(work.filter(c => c.pid === p.id && (c[k] || '') === g), c => c.gross); if (w > b) out.push({ pid: p.id, g, b, w }); })); });
  return out;
}

/* ---------- bell ---------- */
{ const base = notifs; notifs = function () {
  const out = base();
  try {
    if (opsFin()) {
      const d = list('cashcount').filter(x => x.diff && !x.seen).length; if (d) out.unshift(['🧮', L(`${N(d)} فرق في جرد الخزنة`, `${d} cash count differences`), '#finance/acc']);
      const bo = budgetOver(); if (bo.length) out.push(['📊', L(`${N(bo.length)} بند عدّى الموازنة — أولهم ${bo[0].g} في ${bo[0].pid}`, `${bo.length} budget overruns`), '#projects/phases']);
      const pc = list('txns').filter(t => t.pcNeed && !t.pc && !['rejected', 'cancelled'].includes(t.st)).length; if (pc) out.push(['🤝', L(`${N(pc)} مسحوبات شريك مستنية تأكيد الاستلام`, `${pc} partner shares awaiting confirmation`), '#finance/partners']);
    }
    if (new Date().getHours() >= 17 && ccBoxes().some(a => !ccToday(a.id)) && list('accounts').length && !(window.ACCESS && ACCESS.on() && ACCESS.fullFin() && !(ACCESS.me()?.accs || []).length)) out.push(['🧮', L('متنساش جرد الخزنة النهارده', "Don't forget today's cash count"), '#finance/acc']);
  } catch (e) { }
  return out;
}; }

/* ---------- 4) a customer installment the partners took themselves: one step, partner confirms before approval ---------- */
ACT.partnerColl = () => {
  const ps = list('projects').filter(p => (p.shares || []).length).sort((a, b) => a.id.localeCompare(b.id));
  if (!ps.length) return toast(L('مفيش مشروعات ليها نسب شركاء', 'No projects with partner shares'));
  const shOpts = pid => opt([['', L('— الشريك اللي استلم —', '— partner —')], ...((get('projects', pid)?.shares || []).map(s => [s.partner, `${pstName(s.partner)} (${P(s.pct)})`]))]);
  modal(L('قسط استلمه الشركاء', 'Installment taken by partners'), `<p class="sub">${L('خطوة واحدة: بيتسجل التحصيل على العميل، وبيتسجل لكل شريك مسحوباته منه. مسحوبات كل شريك مابتتعتمدش غير بعد ما الشريك يأكّد إنه استلم.', 'Records the customer receipt and each partner draw; draws wait for the partner to confirm.')}</p><div class="fg">
    ${fld('pid', L('المشروع (القطعة)', 'Project'), opt([['', '—'], ...ps.map(p => [p.id, p.id])]), 'select')}
    ${fld('cust', L('العميل', 'Customer'), opt([['', '—'], ...list('customers').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map(c => [c.id, c.name])]), 'select')}
    ${fld('unit', L('الوحدة (اختياري)', 'Unit (optional)'), '')}${fld('sub', L('نوع الدفعة', 'Payment type'), opt(SUBS.sales.filter(s => s[2] === 'in' && s[0] !== 'غرامة تأخير').map(s => [s[0], s[0]])), 'select')}
    ${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}
    ${fld('acc', L('يتسجل على حساب', 'Record on account'), opt([['', '—']]) + accOpts(), 'select')}
    ${fld('mode', L('مين استلم؟', 'Who took it?'), opt([['split', L('اتوزع على كل الشركاء بنسبهم', 'Split between all partners by share')], ['one', L('شريك واحد استلمه كله', 'One partner took all')]]), 'select')}
    <span id="pcOne" style="display:none">${fld('one', L('الشريك', 'Partner'), opt([['', '—']]), 'select')}</span></div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      const pidS = $n(f, 'pid'), oneW = f.querySelector('#pcOne');
      pidS.onchange = () => { $n(f, 'one').innerHTML = shOpts(pidS.value); };
      $n(f, 'mode').onchange = e => { oneW.style.display = e.target.value === 'one' ? 'contents' : 'none'; };
      f.querySelector('[data-ok]').onclick = async e => {
        const o = readForm(f), p = get('projects', o.pid), sh = (p?.shares || []).filter(s => s.partner && +s.pct > 0), cu = get('customers', o.cust);
        if (!p || !cu || !(o.amount > 0) || !o.acc || !o.date) return toast(L('المشروع والعميل والمبلغ والحساب والتاريخ مطلوبين', 'Project, customer, amount, account and date are required'));
        if (o.date > TODAY) return toast(L('لا يُسمح بتاريخ مستقبلي', 'No future dates'));
        if (o.mode === 'one' && !o.one) return toast(L('اختار الشريك', 'Choose the partner'));
        if (!sh.length) return toast(L('المشروع ده مالوش نسب شركاء', 'No shares on this project'));
        const parts = o.mode === 'one' ? [{ partner: o.one, amt: +o.amount }] : (() => { const tp = sum(sh, s => +s.pct); let left = +o.amount; return sh.map((s, i) => { const a = i === sh.length - 1 ? Math.round(left * 100) / 100 : Math.round(+o.amount * +s.pct / tp * 100) / 100; left -= a; return { partner: s.partner, amt: a }; }); })();
        e.target.disabled = true; const grp = uid('pc'), note = [cu.name, o.unit].filter(Boolean).join(' · ');
        S.__bulk = 1;
        try {
          const ok = await save('txns', uid('t'), { dir: 'in', cat: 'sales', sub: o.sub, pid: o.pid, acc: o.acc, amount: +o.amount, date: o.date, method: 'cash', party: cu.name, cust: cu.id, unit: o.unit || '', note: L('استلمه الشركاء مباشرة', 'Taken by the partners') + (o.unit ? ' · ' + o.unit : ''), pcol: grp, st: 'draft' }, 'partner-coll');
          if (ok) for (const x of parts) await save('txns', uid('t'), { dir: 'out', cat: 'partners', sub: 'مسحوبات شريك', partner: x.partner, party: pstName(x.partner), pid: o.pid, acc: o.acc, amount: x.amt, date: o.date, method: 'cash', note, fromColl: true, cust: cu.id, pcNeed: true, pcol: grp, st: 'draft' }, 'partner-coll');
        } finally { delete S.__bulk; }
        dlg().close(); toast(L('اتسجل ✓ — التحصيل ومسحوبات الشركاء في الاعتمادات، ومسحوبات كل شريك مستنية تأكيده', 'Saved ✓')); render();
      };
    });
};
ACT.pcConfirm = el => {
  const t = get('txns', el.dataset.id); if (!t) return;
  modal(L('تأكيد استلام الشريك', 'Partner confirmation'), `<p>${L('الشريك', 'Partner')}: <b>${esc(pstName(t.partner))}</b> — ${L('المبلغ', 'Amount')}: <b class="num">${N(t.amount)}</b> — ${esc(t.note || '')}</p><div class="fg">
    ${fld('how', L('اتأكد إزاي؟', 'Confirmed how?'), opt([['sign', L('وقّع على إيصال استلام', 'Signed a receipt')], ['phone', L('أكّد تليفونياً', 'By phone')], ['wa', L('أكّد على واتساب', 'On WhatsApp')], ['self', L('الشريك نفسه أكّد من السيستم', 'The partner himself, in the system')]]), 'select')}
    ${fld('note', L('ملاحظة', 'Note'), '', 'text', 'wide')}</div>`, `<button class="btn pri" data-ok>${L('تأكيد', 'Confirm')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), { by: _b, at: _a, ...d } = S.txns[t.id];
      if (await save('txns', t.id, { ...d, pc: { by: ME.id, name: ME.name, how: o.how, note: o.note || '', at: new Date().toISOString() } }, 'partner-confirm')) { dlg().close(); toast(L('اتأكد ✓ — دلوقتي المدير المالي يقدر يعتمده', 'Confirmed ✓')); render(); }
    });
};
function pcCard() {
  const rows = list('txns').filter(t => t.pcNeed && !t.pc && !['rejected', 'cancelled'].includes(t.st)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  return `<div class="card"><div class="bar"><h2 class="grow">🤝 ${L('أقساط استلمها الشركاء', 'Installments taken by partners')}</h2>${wbtn('partnerColl', L('+ قسط استلمه الشركاء', '+ Installment taken by partners'))}</div>
    ${rows.length ? `<p class="sub">${L('مسحوبات مستنية تأكيد الشريك إنه استلم — بعد التأكيد بس المدير المالي يقدر يعتمدها.', 'Awaiting the partner\'s confirmation.')}</p>${table([{ h: L('التاريخ', 'Date') }, { h: L('المشروع', 'Project') }, { h: L('الشريك', 'Partner') }, { h: L('العميل / الوحدة', 'Customer / unit') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: '' }],
      rows.map(t => `<tr style="background:#e3f5e1;color:#1b3a1b">${td(D(t.date))}${td(esc(t.pid))}${td(`<b>${esc(pstName(t.partner))}</b>`)}${td(esc(t.note || ''))}${td(M(egp(t)), 1)}${td(opsFin() ? `<button class="btn sm pri" data-act="pcConfirm" data-id="${esc(t.id)}">${L('الشريك أكّد الاستلام', 'Partner confirmed')}</button>` : '')}</tr>`), '', 'stack')}` : `<p class="note">${L('لما شريك يستلم قسط عميل بنفسه، سجّله من «+ قسط استلمه الشركاء»: بيتسجل التحصيل على العميل ونصيب كل شريك مرة واحدة.', 'Use «+ Installment taken by partners» when a partner takes a customer payment.')}</p>`}</div>`;
}
{ const prev = typeof pstTop === 'function' ? pstTop : null; pstTop = function () { return pcCard() + (prev ? prev() : ''); }; }

/* ---------- 5) WhatsApp reminders for installments due this week or overdue ---------- */
const waPhone = p => { let d = String(p || '').replace(/\D/g, ''); if (!d) return ''; if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0') && d.length === 11) d = '2' + d; else if (d.length === 10 && d.startsWith('1')) d = '20' + d; return d.length >= 11 ? d : ''; };
function waRows() {
  const lim = (() => { const x = new Date(TODAY + 'T00:00:00'); x.setDate(x.getDate() + 7); return x.toISOString().slice(0, 10); })(), out = [];
  list('contracts').filter(c => c.status !== 'cancelled').forEach(c => { const cu = get('customers', c.cust), u = get('units', c.unit), ph = waPhone(cu?.phone); (c.inst || []).forEach(i => { if (i.s === 'paid' || !i.d || i.d > lim) return; out.push({ d: i.d, a: +i.a || 0, who: cu?.name || c.custName || '—', unit: u?.code || '', pid: c.pid, ph }); }); });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const waText = x => `السلام عليكم أ/ ${x.who}،\nنذكّر حضرتك ${x.d < TODAY ? 'بقسط متأخر' : 'بقسط مستحق'}${x.unit ? ` للوحدة ${x.unit}` : ''}${x.pid ? ` بمشروع ${x.pid}` : ''} بقيمة ${N(x.a)} جنيه بتاريخ ${D(x.d)}.\nللاستفسار: 16926\nCrown Developments`;
function waCard() {
  const R = waRows(); if (!R.length) return '';
  const withP = R.filter(x => x.ph);
  return `<div class="card"><h2>💬 ${L('تذكير العملاء على واتساب', 'WhatsApp reminders')} <small>${N(R.length)}</small></h2>
    <p class="sub">${L('الأقساط المتأخرة واللي مستحقة خلال 7 أيام. دوس «ابعت» يفتحلك واتساب برسالة جاهزة للعميل — راجعها وابعتها.', 'Overdue and due within 7 days. «Send» opens WhatsApp with a ready message.')}${R.length > withP.length ? ` ${L(`(${N(R.length - withP.length)} عميل مالوش رقم موبايل متسجل)`, `(${R.length - withP.length} without a phone)`)}` : ''}</p>
    ${table([{ h: L('الاستحقاق', 'Due') }, { h: L('العميل', 'Customer') }, { h: L('الوحدة', 'Unit') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: '' }],
      R.slice(0, 80).map(x => `<tr class="${x.d < TODAY ? 'bad' : ''}">${td(D(x.d))}${td(esc(x.who))}${td(esc([x.pid, x.unit].filter(Boolean).join(' · ')))}${td(M(x.a), 1)}${td(x.ph ? `<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${x.ph}?text=${encodeURIComponent(waText(x))}">${L('ابعت', 'Send')} ↗</a>` : `<span class="note">${L('مفيش رقم', 'no phone')}</span>`)}</tr>`), '', 'stack')}</div>`;
}
if (VIEWS.collect) { const base = VIEWS.collect.render; VIEWS.collect.render = function (fixed) { const h = base.apply(this, arguments); return (fixed || TAB.collect || 'cust') === 'cust' ? waCard() + h : h; }; }
