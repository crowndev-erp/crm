'use strict';
/* ================= Daily treasury report (تقرير يومية الخزينة) =================
   balances now, what came in / went out in the period with a running balance, cheques still open both ways
   (receivable = مدين لنا / payable = دائن علينا) and the balance after them. Approved movements only; pending shown apart. */
const DAY_ACCS = () => list('accounts').filter(a => a.type !== 'custody' && !/تاريخي/.test(a.name || ''));
VIEWS.treasury.day = function () {
  const from = Q.dFrom || TODAY, to = Q.dTo || TODAY, accF = Q.dAcc || '';
  const A = DAY_ACCS().filter(a => !accF || a.id === accF), ids = new Set(A.map(a => a.id));
  const P = PTX().filter(t => ids.has(t.acc));
  const fxOf = t => fx(get('accounts', t.acc) || {}), eg = t => (+t.amount || 0) * fxOf(t);
  const rows = A.map(a => {
    const tx = P.filter(t => t.acc === a.id), sg = t => (t.dir === 'in' ? 1 : -1) * (+t.amount || 0);
    const before = (+a.opening || 0) + sum(tx.filter(t => (t.date || '') < from), sg);
    const inn = sum(tx.filter(t => t.date >= from && t.date <= to && t.dir === 'in'), t => +t.amount || 0), out = sum(tx.filter(t => t.date >= from && t.date <= to && t.dir === 'out'), t => +t.amount || 0);
    const now = accBal(a);
    const qIn = sum(list('cheques').filter(q => q.dir === 'in' && q.acc === a.id && ['portfolio', 'deposited'].includes(q.status)), q => +q.amount || 0);
    const qOut = sum(list('cheques').filter(q => q.dir === 'out' && q.acc === a.id && ['issued', 'bounced'].includes(q.status)), q => +q.amount || 0);
    return { a, before, inn, out, end: before + inn - out, now, qIn, qOut, avail: now + qIn - qOut };
  });
  const loose = sum(list('cheques').filter(q => q.dir === 'in' && ['portfolio', 'deposited'].includes(q.status) && !accF && !ids.has(q.acc)), q => +q.amount || 0);
  if (loose) rows.push({ a: { name: L('شيكات في الحافظة لسه ماتودعتش في بنك', 'Cheques in portfolio, not yet deposited'), cur: 'EGP' }, before: 0, inn: 0, out: 0, end: 0, now: 0, qIn: loose, qOut: 0, avail: loose, loose: 1 });
  const T = k => sum(rows, r => r[k] * fx(r.a));
  // movements of the period, oldest first, with a running balance (EGP)
  const mv = P.filter(t => t.date >= from && t.date <= to).sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.sn || '').localeCompare(String(y.sn || '')));
  let run = sum(rows, r => r.before * fx(r.a));
  const mvRows = mv.map(t => { run += (t.dir === 'in' ? 1 : -1) * eg(t); const a = get('accounts', t.acc) || {}; return `<tr>${td(D(t.date))}${td(`<span class="num">${esc(t.sn || t.doc || '')}</span>`)}${td(esc(a.name || ''))}${td(esc(t.party || ''))}${td(`${t.cat === 'xfer' ? '' : cat(t.cat) + ' · '}${esc(t.sub || '')}${t.note ? `<br><span class="note">${esc(String(t.note).slice(0, 90))}</span>` : ''}`)}${td(esc(t.pid || ''))}${td(typeof whoTx === 'function' ? whoTx(t) : '')}${td(t.dir === 'in' ? N(t.amount) : '', 1)}${td(t.dir === 'out' ? N(t.amount) : '', 1)}${td(N(run), 1)}</tr>`; });
  const pend = list('txns').filter(t => ids.has(t.acc) && !posted(t) && t.st !== 'rejected' && t.st !== 'cancelled');
  const qInL = list('cheques').filter(q => q.dir === 'in' && ['portfolio', 'deposited'].includes(q.status) && (!accF || q.acc === accF)).sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')));
  const qOutL = list('cheques').filter(q => q.dir === 'out' && ['issued', 'bounced'].includes(q.status) && (!accF || q.acc === accF)).sort((a, b) => String(a.due || '').localeCompare(String(b.due || '')));
  const qT = (h, L_) => L_.length ? table([{ h: L('الاستحقاق', 'Due') }, { h: L('رقم الشيك', 'No.') }, { h: h }, { h: L('البنك / الحساب', 'Bank / account') }, { h: L('المشروع', 'Project') }, { h: L('الحالة', 'Status') }, { h: L('المبلغ', 'Amount'), n: 1 }],
    L_.map(q => `<tr class="${q.due && q.due < TODAY ? 'bad' : ''}">${td(D(q.due))}${td(`<span class="num">${esc(q.no || '')}</span>`)}${td(esc(q.party || ''))}${td(esc(q.bank || get('accounts', q.acc)?.name || ''))}${td(esc(q.pid || (q.split ? L(`${q.split.length} مشروعات`, `${q.split.length} projects`) : '')))}${td(pill(CHQ_ST, q.status))}${td(N(q.amount), 1)}</tr>`), `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}<td></td><td></td><td></td><td></td><td></td>${td(`<b>${N(sum(L_, q => +q.amount || 0))}</b>`, 1)}</tr>`, 'stack') : `<p class="note">${L('مفيش', 'None')}</p>`;
  // شيكات اتستلمت في الفترة (بتتحسب في الرصيد لما تتحصّل بس — هنا عشان تبان في يومية القبض)
  const qRcv = q => q.rcv || q.tx?.date || String(q.at || '').slice(0, 10);
  const qNew = list('cheques').filter(q => q.dir === 'in' && q.status !== 'cancelled' && q.status !== 'collected' && (!accF || q.acc === accF) && qRcv(q) >= from && qRcv(q) <= to).sort((a, b) => qRcv(a).localeCompare(qRcv(b)));
  const qNewT = qNew.length ? table([{ h: L('تاريخ الاستلام', 'Received') }, { h: L('رقم الشيك', 'No.') }, { h: L('من (العميل)', 'From') }, { h: L('البنك / الحساب', 'Bank / account') }, { h: L('المشروع', 'Project') }, { h: L('الاستحقاق', 'Due') }, { h: L('الحالة', 'Status') }, { h: L('المبلغ', 'Amount'), n: 1 }],
    qNew.map(q => `<tr>${td(D(qRcv(q)))}${td(`<span class="num">${esc(q.no || '')}</span>`)}${td(esc(q.party || ''))}${td(esc(get('accounts', q.acc)?.name || q.bank || ''))}${td(esc(q.pid || ''))}${td(D(q.due))}${td(pill(CHQ_ST, q.status))}${td(N(q.amount), 1)}</tr>`),
    `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}<td></td><td></td><td></td><td></td><td></td><td></td>${td(`<b>${N(sum(qNew, q => +q.amount || 0))}</b>`, 1)}</tr>`, 'stack') : `<p class="note">${L('مفيش شيكات اتستلمت في الفترة دي', 'No cheques received in this period')}</p>`;
  const lab = from === to ? `${L('يوم', 'Day')} ${from.split('-').reverse().join('/')}` : `${from.split('-').reverse().join('/')} → ${to.split('-').reverse().join('/')}`;
  return `<div class="bar" style="flex-wrap:wrap"><label class="f" style="max-width:170px">${L('من', 'From')}<input type="date" value="${from}" data-chg="dFrom"></label><label class="f" style="max-width:170px">${L('إلى', 'To')}<input type="date" value="${to}" data-chg="dTo"></label>
      <label class="f" style="max-width:260px">${L('الحساب', 'Account')}<select data-chg="dAcc">${opt([['', L('كل البنوك والخزائن', 'All banks & cash')], ...DAY_ACCS().map(a => [a.id, a.name])], accF)}</select></label>
      <button class="btn ghost sm" data-act="dToday">${L('النهارده', 'Today')}</button><button class="btn ghost sm" data-act="dMonth">${L('الشهر ده', 'This month')}</button></div>
    <div class="kpis">${kpi(L('رصيد البنوك والخزائن دلوقتي', 'Bank & cash now'), M(T('now')), '', true)}${kpi(L('تحصيلات', 'Received') + ' — ' + lab, M(T('inn')), qNew.length ? `+ ${L('شيكات اتستلمت', 'cheques received')} ${N(sum(qNew, q => +q.amount || 0))}` : '')}${kpi(L('مصروفات', 'Paid') + ' — ' + lab, M(T('out')))}${kpi(L('شيكات لينا تحت التحصيل (مدين)', 'Cheques receivable (debit)'), M(sum(qInL, q => +q.amount || 0)), `${N(qInL.length)} ${L('شيك', 'cheques')}`)}${kpi(L('شيكات علينا لسه ماتصرفتش (دائن)', 'Cheques payable (credit)'), M(sum(qOutL, q => +q.amount || 0)), `${N(qOutL.length)} ${L('شيك', 'cheques')}`)}${kpi(L('الرصيد بعد الشيكات', 'Balance after cheques'), M(T('now') + sum(qInL, q => +q.amount || 0) - sum(qOutL, q => +q.amount || 0)))}</div>
    <div class="card"><h2>${L('أرصدة البنوك والخزائن', 'Bank & cash balances')}</h2>${table([{ h: L('الحساب', 'Account') }, { h: L('رصيد أول المدة', 'Opening'), n: 1 }, { h: L('تحصيل', 'In'), n: 1 }, { h: L('صرف', 'Out'), n: 1 }, { h: L('رصيد آخر المدة', 'Closing'), n: 1 }, { h: L('الرصيد دلوقتي', 'Now'), n: 1 }, { h: L('شيكات لينا', 'Cheques in'), n: 1 }, { h: L('شيكات علينا', 'Cheques out'), n: 1 }, { h: L('بعد الشيكات', 'After cheques'), n: 1 }],
      rows.map(r => `<tr class="${r.now < 0 ? 'bad' : ''}">${td(r.loose ? `<i>${esc(r.a.name)}</i>` : `<b>${esc(r.a.name)}</b> <span class="note">${esc(r.a.cur || 'EGP')}</span>`)}${td(N(r.before), 1)}${td(r.inn ? N(r.inn) : '—', 1)}${td(r.out ? N(r.out) : '—', 1)}${td(`<b>${N(r.end)}</b>`, 1)}${td(N(r.now), 1)}${td(r.qIn ? N(r.qIn) : '—', 1)}${td(r.qOut ? N(r.qOut) : '—', 1)}${td(`<b>${N(r.avail)}</b>`, 1)}</tr>`),
      `<tr>${td(`<b>${L('الإجمالي بالجنيه', 'Total EGP')}</b>`)}${['before', 'inn', 'out', 'end', 'now', 'qIn', 'qOut', 'avail'].map(k => td(`<b>${N(T(k))}</b>`, 1)).join('')}</tr>`, 'stack')}</div>
    <div class="card"><h2>${L('حركة الفترة', 'Movements')} — ${lab}</h2>${mvRows.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('رقم السند', 'No.') }, { h: L('الحساب', 'Account') }, { h: L('الاسم', 'Name') }, { h: L('البيان', 'Description') }, { h: L('المشروع', 'Project') }, { h: L('سجّله / اعتمده', 'Entered / approved by') }, { h: L('تحصيل', 'In'), n: 1 }, { h: L('صرف', 'Out'), n: 1 }, { h: L('الرصيد التراكمي', 'Running balance'), n: 1 }],
      mvRows, `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}<td></td><td></td><td></td><td></td><td></td><td></td>${td(`<b>${N(sum(mv.filter(t => t.dir === 'in'), eg))}</b>`, 1)}${td(`<b>${N(sum(mv.filter(t => t.dir === 'out'), eg))}</b>`, 1)}${td(`<b>${N(run)}</b>`, 1)}</tr>`, 'stack mv') : empty(L('مفيش حركة معتمدة في الفترة دي', 'No approved movements in this period'))}
      ${pend.length ? `<p class="note">⚠️ ${L(`فيه ${N(pend.length)} سند بإجمالي ${N(sum(pend, t => +t.amount || 0))} مستني اعتماد ومش داخل في الأرصدة دي.`, `${pend.length} vouchers pending approval are not included.`)} <a href="#finance/approvals">${L('الاعتمادات', 'Approvals')}</a></p>` : ''}</div>
    <div class="card"><h2>${L('شيكات اتستلمت', 'Cheques received')} — ${lab} <span class="note">(${N(qNew.length)} ${L('شيك', 'cheques')} · ${N(sum(qNew, q => +q.amount || 0))})</span></h2>${qNewT}<p class="note">${L('الشيكات اللي اتحصّلت بتظهر فوق كسند قبض بس. الشيكات دي مش داخلة في رصيد البنك لسه — بتدخل يوم ما تتعلّم «محصّل» في حافظة الشيكات.', 'Not in the bank balance until marked collected.')}</p></div>
    <div class="card"><h2>${L('شيكات لينا تحت التحصيل (مدين)', 'Cheques receivable — debit')}</h2>${qT(L('من (العميل)', 'From'), qInL)}</div>
    <div class="card"><h2>${L('شيكات علينا لسه ماتصرفتش (دائن)', 'Cheques payable — credit')}</h2>${qT(L('لـ (المورد)', 'To'), qOutL)}<p class="note">${L('الأحمر: الشيك عدّى ميعاد استحقاقه.', 'Red: past its due date.')}</p></div>`;
};
ACT.dAcc = el => { Q.dAcc = el.value; render(); };
ACT.dToday = () => { Q.dFrom = TODAY; Q.dTo = TODAY; render(); };
ACT.dMonth = () => { Q.dFrom = TODAY.slice(0, 8) + '01'; Q.dTo = TODAY; render(); };
