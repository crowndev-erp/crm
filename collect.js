'use strict';
/* ================= COLLECTIONS FOLLOW-UP: overdue, upcoming, reminders, optional late penalty ================= */
KINDS.penalty = ['غرامة تأخير', 'Late penalty'];
const PEN = () => ({ on: false, rate: 2, basis: 'month', grace: 15, cap: 10, ...(get('settings', 'penalty') || {}) });
const PEN_B = { month: ['% شهرياً من المتأخر', '% per month of the overdue amount'], year: ['% سنوياً (تحسب باليوم)', '% per year (daily)'], flat: ['% مرة واحدة من القسط', '% once of the installment'] };
// penalty accrued on one unpaid installment, from max(due + grace, last charge date) to today
function penOf(c, i, p = PEN()) {
  // a contract can be exempted, or charged on its own terms agreed with that customer
  const live = !c.pen?.until || TODAY <= c.pen.until;
  if (live && c.pen?.mode === 'off') return 0;
  if (live && c.pen?.mode === 'custom') p = { ...PEN(), ...c.pen, on: true };
  if (!p.on || i.s === 'paid' || i.s === 'cheque' || i.k === 'penalty' || !i.d) return 0;
  const start = addD(i.d, +p.grace || 0); if (start >= TODAY) return 0;
  const from = c.penAt && c.penAt > start ? c.penAt : start, days = Math.max(0, Math.round((parseD(TODAY) - parseD(from)) / 864e5)); if (!days) return 0;
  const a = +i.a || 0, r = (+p.rate || 0) / 100;
  let v = p.basis === 'flat' ? (c.penAt && c.penAt > start ? 0 : a * r) : p.basis === 'year' ? a * r * days / 365 : a * r * days / 30;
  const capLeft = a * (+p.cap || 0) / 100 - sum((c.inst || []).filter(x => x.k === 'penalty' && x.for === i.d), x => x.a);
  if (+p.cap > 0) v = Math.min(v, Math.max(0, capLeft));
  return Math.round(v);
}
function collectRows() {
  const p = PEN();
  return list('contracts').filter(c => c.status !== 'cancelled').map(c => {
    const cu = get('customers', c.cust), u = get('units', c.unit), open = (c.inst || []).filter(i => i.s !== 'paid');
    const od = open.filter(i => i.s !== 'cheque' && i.d && i.d < TODAY), up = open.filter(i => i.d >= TODAY).sort((a, b) => a.d.localeCompare(b.d));
    const oldest = od.map(i => i.d).sort()[0];
    return { c, cu, u, od: sum(od, i => i.a), odN: od.length, days: oldest ? Math.round((parseD(TODAY) - parseD(oldest)) / 864e5) : 0, oldest, next: up[0], up30: sum(up.filter(i => i.d <= addD(TODAY, 30)), i => i.a), chq: sum(open.filter(i => i.s === 'cheque'), i => i.a), pen: sum(od, i => penOf(c, i, p)), penOpen: sum(open.filter(i => i.k === 'penalty'), i => i.a), rest: sum(open, i => i.a) };
  });
}
const coMsg = r => encodeURIComponent(`السيد/ ${r.cu?.name || ''}،\nنود تذكيركم بأن عليكم مستحقات متأخرة بقيمة ${N(r.od)} جنيه عن الوحدة ${r.u?.code || ''} (${r.c.pid})${r.oldest ? ' منذ ' + r.oldest.split('-').reverse().join('/') : ''}.\nبرجاء السداد في أقرب وقت. شكراً لكم — Crown Developments`);
const coWa = (ph, msg) => { let n = String(ph || '').replace(/\D/g, ''); if (!n) return ''; if (n.startsWith('0')) n = '20' + n.slice(1); return `https://wa.me/${n}?text=${msg}`; };
VIEWS.collect = {
  t: ['متابعة <b>التحصيل والأقساط</b>', '<b>Collections</b> follow-up'],
  render(fixed) {
    const tab = fixed || TAB.collect || 'cust', p = PEN();
    const head = fixed ? '' : tabs('collect', [['cust', L('العملاء المتأخرين والقادمين', 'Customers')], ['inst', L('كل الأقساط (فلاتر)', 'All installments')], ['pen', L('غرامة التأخير', 'Late penalty')]]);
    if (tab === 'inst') return head + VIEWS.dues.render('recv');
    if (tab === 'pen') return head + penSettings(p);
    const all = collectRows(), pid = Q.coP || '', q = nS(Q.coQ || ''), f = Q.coF || 'late', ag = Q.coA || '';
    const rows = all.filter(r => (!pid || r.c.pid === pid) && (!ag || r.cu?.agent === ag) && (!q || nS(`${r.cu?.name || ''} ${r.cu?.phone || ''} ${r.u?.code || ''}`).includes(q)) &&
      (f === 'late' ? r.od > 0 : f === 'l30' ? r.days > 30 : f === 'l90' ? r.days > 90 : f === 'soon' ? r.up30 > 0 : f === 'chq' ? r.chq > 0 : f === 'pen' ? r.pen + r.penOpen > 0 : r.rest > 0))
      .sort((a, b) => b.days - a.days || b.od - a.od || (a.next?.d || '9').localeCompare(b.next?.d || '9'));
    const agents = [...new Set(list('customers').map(c => c.agent).filter(Boolean))].sort();
    const paidM = sum(list('contracts').flatMap(c => (c.inst || []).filter(i => i.s === 'paid' && i.k !== 'comp' && (i.pd || '').startsWith(TODAY.slice(0, 7)))), i => i.a);
    const dueM = sum(list('contracts').filter(c => c.status !== 'cancelled').flatMap(c => (c.inst || []).filter(i => (i.d || '').startsWith(TODAY.slice(0, 7)))), i => i.a);
    const F = [['late', 'عليهم متأخرات', 'Overdue'], ['l30', 'متأخر أكتر من 30 يوم', 'Late > 30 days'], ['l90', 'متأخر أكتر من 90 يوم', 'Late > 90 days'], ['soon', 'أقساط خلال 30 يوم', 'Due in 30 days'], ['chq', 'شيكات تحت التحصيل', 'Cheques pending'], ['pen', 'عليهم غرامات', 'With penalties'], ['all', 'كل العملاء بمتبقي', 'All with balance']];
    const bar = `<div class="bar"><select data-chg="coF" style="max-width:220px">${F.map(([k, a, e]) => `<option value="${k}" ${k === f ? 'selected' : ''}>${L(a, e)}</option>`).join('')}</select>
      <select data-chg="coP" style="max-width:220px"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select>
      ${agents.length ? `<select data-chg="coA" style="max-width:180px"><option value="">${L('كل مسؤولي المبيعات', 'All agents')}</option>${agents.map(a => `<option ${a === ag ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}
      <input class="search" placeholder="${L('بحث بالاسم أو الموبايل أو الوحدة', 'Search name, phone or unit')}" data-inp="coQ" value="${esc(Q.coQ || '')}"></div>`;
    const kp = `<div class="kpis">${kpi(L('المتأخرات الآن', 'Overdue now'), `<span class="bad">${N(sum(all, r => r.od))}</span>`, `${N(all.filter(r => r.od).length)} ${L('عميل', 'customers')}`, true)}${kpi(L('مستحق الشهر ده', 'Due this month'), M(dueM), `${L('اتحصل منه', 'collected')} ${N(paidM)}`)}${kpi(L('أقساط خلال 30 يوم', 'Due in 30 days'), M(sum(all, r => r.up30)))}${kpi(L('شيكات تحت التحصيل', 'Cheques pending'), M(sum(all, r => r.chq)))}${p.on ? kpi(L('غرامات محسوبة لم تُطبق', 'Penalties not yet charged'), M(sum(all, r => r.pen)), L('اضغط «تطبيق» عند العميل', 'Apply per customer')) : ''}</div>`;
    const tbl = table([{ h: L('العميل', 'Customer') }, { h: L('المشروع / الوحدة', 'Project / unit') }, { h: L('المتأخر', 'Overdue'), n: 1 }, { h: L('أيام التأخير', 'Days late'), n: 1 }, { h: L('القسط القادم', 'Next installment') }, ...(p.on ? [{ h: L('غرامة', 'Penalty'), n: 1 }] : []), { h: L('المتبقي الكلي', 'Total remaining'), n: 1 }, { h: '' }],
      rows.slice(0, 400).map(r => { const wl = coWa(r.cu?.phone, coMsg(r));
        return `<tr>${td(`<b>${esc(r.cu?.name || '—')}</b>${r.cu?.phone ? `<br><span class="num sub">${esc(r.cu.phone)}</span>` : ''}`)}${td(`${esc(r.c.pid)} · ${esc(r.u?.code || '')}`)}${td(`<span class="num ${r.od ? 'bad' : ''}">${N(r.od)}</span>${r.odN > 1 ? ` <span class="sub">(${r.odN})</span>` : ''}`, 1)}${td(r.days ? `<span class="pill ${r.days > 90 ? 'bad' : r.days > 30 ? 'warn' : 'mut'}">${N(r.days)}</span>` : '', 1)}${td(r.next ? `${D(r.next.d)} · ${M(r.next.a)}` : '—')}${p.on ? td(r.pen || r.penOpen ? `${M(r.pen)}${r.penOpen ? `<br><span class="sub">${L('مطبق', 'charged')} ${N(r.penOpen)}</span>` : ''}` : '', 1) : ''}${td(M(r.rest), 1)}
          ${td(`<button class="btn sm" data-act="openContract" data-id="${esc(r.c.id)}">${L('العقد', 'Contract')}</button>${wl && r.od ? ` <a class="btn sm" href="${wl}" target="_blank" rel="noopener">${L('تذكير واتساب', 'WhatsApp')}</a>` : ''}${r.pen > 0 ? ` <button class="btn sm pri" data-act="applyPen" data-id="${esc(r.c.id)}" ${CAN.write ? '' : 'disabled'}>${L('تطبيق الغرامة', 'Charge')}</button>` : ''}`)}</tr>`; }), '', 'stack');
    return head + bar + kp + (rows.length ? `<div class="card">${tbl}${rows.length > 400 ? `<p class="note">${L('ظاهر أول 400 — ضيّق الفلتر أو صدّر Excel', 'First 400 shown')}</p>` : ''}</div>` : empty(L('مفيش عملاء بالفلتر ده', 'No customers for this filter')));
  }
};
function penSettings(p) {
  const adm = window.ACCESS ? ACCESS.admin() : CAN.owner;
  return `<div class="card"><h2>${L('غرامة التأخير (اختيارية)', 'Late penalty (optional)')}</h2><p class="sub">${L('لما تكون مفعّلة، النظام بيحسب الغرامة على كل قسط متأخر بعد فترة السماح، ويوريها في «العملاء المتأخرين». الغرامة ما بتتسجلش على العميل غير لما تدوس «تطبيق الغرامة»؛ ساعتها بتتضاف للعقد كبند «غرامة تأخير» وتتحصّل زي أي قسط، وتتسجل كإيراد غرامات (3203). التسليم بيتمنع لحد ما الغرامة تتسدد.', 'When on, the system computes a penalty on each overdue installment after the grace period. It is charged only when you press “Charge”: it is added to the contract as a “late penalty” line, collected like any installment and booked as penalty income (3203). Handover is blocked until it is paid.')}</p>
    <div class="fg">${fld('on', L('الحالة', 'Status'), `<option value="0">${L('غير مفعّلة', 'Off')}</option><option value="1" ${p.on ? 'selected' : ''}>${L('مفعّلة', 'On')}</option>`, 'select')}
    ${fld('rate', L('النسبة %', 'Rate %'), p.rate, 'number')}${fld('basis', L('طريقة الحساب', 'Basis'), optMap(PEN_B, p.basis), 'select')}
    ${fld('grace', L('فترة السماح (أيام)', 'Grace days'), p.grace, 'number')}${fld('cap', L('أقصى غرامة % من القسط (0 = بدون حد)', 'Cap % of installment (0 = none)'), p.cap, 'number')}</div>
    ${adm ? `<div class="bar"><span class="grow"></span><button class="btn pri" data-act="savePen">${L('حفظ', 'Save')}</button></div>` : `<p class="note">${L('تعديل الإعدادات للمدير المالي فقط', 'Only the finance manager can change this')}</p>`}
    <p class="note">${L('مثال: 2% شهرياً بعد 15 يوم سماح، على قسط 100,000 متأخر 45 يوم = 100,000 × 2% × 30/30 = 2,000.', 'Example: 2%/month after 15 grace days on 100,000 late 45 days = 2,000.')}</p></div>`;
}
ACT.savePen = async () => {
  const f = document.getElementById('view'), g = n => f.querySelector(`[name="${n}"]`)?.value;
  const o = { on: g('on') === '1', rate: +g('rate') || 0, basis: g('basis'), grace: +g('grace') || 0, cap: +g('cap') || 0 };
  if (o.rate < 0 || o.rate > 50) return toast(L('النسبة غير منطقية', 'Unrealistic rate'));
  if (await save('settings', 'penalty', o, 'penalty-settings')) toast(L('تم حفظ إعدادات الغرامة', 'Penalty settings saved'));
};
ACT.applyPen = el => {
  const c = get('contracts', el.dataset.id); if (!c) return; const p = PEN();
  const items = (c.inst || []).map(i => ({ i, v: penOf(c, i, p) })).filter(x => x.v > 0);
  if (!items.length) return toast(L('مفيش غرامة مستحقة', 'No penalty due'));
  const tot = sum(items, x => x.v), cu = get('customers', c.cust);
  modal(L('تطبيق غرامة تأخير', 'Charge late penalty'), `<p class="sub">${esc(cu?.name || '')} · ${esc(c.pid)} · ${L('محسوبة حتى', 'computed up to')} ${D(TODAY)}</p>
    ${table([{ h: L('القسط', 'Installment') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('أيام', 'Days'), n: 1 }, { h: L('الغرامة', 'Penalty'), n: 1 }], items.map(x => `<tr>${td(D(x.i.d))}${td(M(x.i.a), 1)}${td(N(Math.round((parseD(TODAY) - parseD(x.i.d)) / 864e5)), 1)}${td(M(x.v), 1)}</tr>`), `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td('')}${td('')}${td(`<b>${M(tot)}</b>`, 1)}</tr>`)}
    <div class="fg">${fld('amount', L('مبلغ الغرامة (تقدر تخفضه)', 'Penalty amount (you may reduce it)'), tot, 'number')}${fld('due', L('تاريخ استحقاق الغرامة', 'Penalty due date'), addD(TODAY, 7), 'date')}${fld('m', L('سبب الغرامة / ملاحظات الاعتماد', 'Reason / approval note'), c.pen?.why || '', 'text', 'wide')}${fld('apBy', L('وافق عليها (من الإدارة)', 'Approved by (management)'), c.pen?.apBy || '', 'text')}</div>`,
    `<button class="btn pri" data-ok>${L('إضافة للعقد', 'Add to contract')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), a = Math.round(+o.amount || 0); if (!(a > 0)) return toast(L('المبلغ غير صحيح', 'Invalid amount'));
      if (!String(o.m || '').trim()) return toast(L('اكتب سبب الغرامة / ملاحظات الاعتماد', 'Enter the reason / approval note'));
      const cur = get('contracts', c.id), { id, by: _b, at: _a, ...d } = cur;
      const inst = [...(cur.inst || []).map(x => ({ ...x })), { k: 'penalty', d: o.due, a, s: '', m: (L('غرامة تأخير حتى ', 'Late penalty to ') + TODAY) + (o.m ? ' · ' + o.m : ''), why: o.m, apBy: o.apBy || '', pby: ME.id || '', for: items.length === 1 ? items[0].i.d : '' }];
      if (await save('contracts', id, { ...d, inst, penAt: TODAY }, 'penalty')) { dlg().close(); toast(L('تمت إضافة الغرامة للعقد', 'Penalty added to the contract')); }
    });
};
/* late penalty for one customer only: follow the general setting, exempt, or own terms — with the reason and who approved it */
ACT.penContract = el => {
  const c = get('contracts', el.dataset.id); if (!c) return; const g = PEN(), p = { ...g, ...(c.pen || {}) }, mode = c.pen?.mode || '';
  if (!canFin()) return toast(L('غرامة التأخير يحددها المدير المالي', 'Only the finance manager sets penalties'));
  modal(L('غرامة التأخير لهذا العميل', 'Late penalty for this customer'), `<p class="sub">${esc(get('customers', c.cust)?.name || '')} · ${esc(c.pid)} ${esc(get('units', c.unit)?.code || '')}</p>
    <p class="note">${L('الإعداد العام للشركة', 'Company setting')}: ${g.on ? `${L('مفعّل', 'on')} ${N(g.rate)}% ${L(...PEN_B[g.basis])}` : L('غير مفعّل', 'off')}</p><div class="fg">
    ${fld('mode', L('الغرامة على العميل ده', 'Penalty for this customer'), opt([['', L('زي الإعداد العام', 'Same as company setting')], ['custom', L('مفعّلة له بشروط خاصة', 'On, own terms')], ['off', L('معفى من الغرامة', 'Exempt')]], mode), 'select')}
    ${fld('rate', L('النسبة %', 'Rate %'), p.rate, 'number')}${fld('basis', L('طريقة الحساب', 'Basis'), Object.entries(PEN_B).map(([k, v]) => `<option value="${k}" ${k === p.basis ? 'selected' : ''}>${L(...v)}</option>`).join(''), 'select')}
    ${fld('grace', L('فترة السماح (أيام)', 'Grace days'), p.grace, 'number')}${fld('cap', L('أقصى غرامة % من القسط', 'Cap %'), p.cap, 'number')}
    ${fld('why', L('سبب الغرامة / الإعفاء — ملاحظات الاعتماد', 'Reason — approval note'), c.pen?.why || '', 'text', 'wide')}${fld('apBy', L('وافق عليها (من الإدارة)', 'Approved by (management)'), c.pen?.apBy || '', 'text')}${fld('until', L('سارية حتى (اختياري)', 'Valid until (optional)'), c.pen?.until || '', 'date')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      if (o.mode && !String(o.why || '').trim()) return toast(L('اكتب السبب وملاحظات الاعتماد', 'Enter the reason and approval note'));
      const cur = get('contracts', c.id), { id, by: _b, at: _a, ...d } = cur;
      const pen = o.mode ? { mode: o.mode, rate: +o.rate || 0, basis: o.basis, grace: +o.grace || 0, cap: +o.cap || 0, why: o.why, apBy: o.apBy || '', until: o.until || '', by: ME.id || '', at: new Date().toISOString() } : null;
      if (pen) d.pen = pen; else delete d.pen;
      if (await save('contracts', id, d, 'penalty-terms')) { dlg().close(); toast(L('اتحفظت شروط الغرامة للعميل ✓', 'Penalty terms saved ✓')); }
    });
};
['coF', 'coP', 'coA'].forEach(k => { ACT[k] = el => { Q[k] = el.value; render(); }; });

/* ---------- installments register: like the Excel pivot (month → project → unit → customer) ---------- */
const IP_ST = [['open', 'لم يُحصّل (الكل)', 'Not collected (all)', x => x.st !== 'paid'], ['overdue', 'متأخر', 'Overdue', x => x.st === 'overdue'], ['soon', 'مستحق خلال 7 أيام', 'Due within 7 days', x => x.st === 'due' && x.d <= addD(TODAY, 7)], ['due', 'مطلوب — لم يحن موعده', 'Not yet due', x => x.st === 'due'], ['cheque', 'شيكات تحت التحصيل', 'Cheques pending', x => x.st === 'cheque'], ['paid', 'تم التحصيل', 'Collected', x => x.st === 'paid'], ['all', 'الكل', 'All', () => true]];
const IPO = {};
function instRegister() {
  DR = {};
  const st = Q.ipS || 'open', g = Q.ipG || 'mp', f = { from: Q.ipF || '', to: Q.ipT || '', pid: '', sec: 'all' }, q = nS(Q.ipQ || ''), mo = Q.ipM || '', un = Q.ipU || '', cu = Q.ipC || '';
  const yr = Q.ipY || '', kd = Q.ipK || '', pset = new Set(String(Q.ipP || '').split(',').filter(Boolean));
  const kOK = pid => !kd || ptypeOf(get('projects', pid)) === kd;
  const every = instAll(f).filter(x => inRange(x.d, f));
  const all = every.filter(x => kOK(x.pid) && (!pset.size || pset.has(x.pid)));
  const years = [...new Set(every.map(x => (x.d || '').slice(0, 4)).filter(Boolean))].sort();
  const base = all.filter(x => (!yr || (x.d || '').startsWith(yr)) && (!mo || (x.d || '').startsWith(mo)) && (!un || x.unit === un) && (!cu || x.cust === cu) && (!q || nS(`${x.cust} ${x.unit} ${get('customers', x.c.cust)?.phone || ''}`).includes(q)));
  const rows = base.filter(IP_ST.find(s => s[0] === st)[3]).sort((a, b) => (a.d || '').localeCompare(b.d || '') || a.pid.localeCompare(b.pid) || a.unit.localeCompare(b.unit, 'ar', { numeric: true }));
  const mk = x => (x.d || '').slice(0, 7), mlab = k => k ? k.split('-').reverse().join('/') : '—';
  const G = { mp: ['الشهر ← المشروع', 'Month → project', mk, x => x.pid, mlab, k => k], pm: ['المشروع ← الشهر', 'Project → month', x => x.pid, mk, k => k, mlab], cu: ['العميل ← الشهر', 'Customer → month', x => x.cust, mk, k => k, mlab], pu: ['المشروع ← الوحدة', 'Project → unit', x => x.pid, x => `${x.unit} · ${x.cust}`, k => k, k => k] };
  const gd = G[g] || G.mp;
  const uniq = (a, fn) => [...new Set(a.map(fn).filter(Boolean))];
  const months = uniq(all.filter(x => !yr || (x.d || '').startsWith(yr)), mk).sort(), units = uniq(all, x => x.unit).sort((a, b) => a.localeCompare(b, 'ar', { numeric: true })), custs = uniq(all.filter(x => !un || x.unit === un), x => x.cust).sort((a, b) => a.localeCompare(b, 'ar'));
  const sel = (k, lbl, opts, v, w = 170) => `<label class="f" style="max-width:${w}px">${lbl}<select data-chg="${k}"><option value="">${L('الكل', 'All')}</option>${opts.map(([val, t]) => `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const kp = IP_ST.slice(0, 6).map(s => { const r = base.filter(s[3]); return kpi(L(s[1], s[2]), dk(sum(r, x => x.a), L(s[1], s[2]), 'inst', r, s[0] === 'overdue' ? 'bad' : ''), `${N(r.length)} ${L('قسط', 'inst.')}`, s[0] === st); }).join('');
  const bar = `<div class="bar" style="flex-wrap:wrap"><label class="f" style="max-width:190px">${L('الحالة', 'Status')}<select data-chg="ipS">${IP_ST.map(([k, a, e]) => `<option value="${k}" ${k === st ? 'selected' : ''}>${L(a, e)}</option>`).join('')}</select></label>
    ${sel('ipY', L('العام', 'Year'), years.map(y => [y, y]), yr, 100)}${sel('ipM', L('الشهر', 'Month'), months.map(m => [m, mlab(m)]), mo, 130)}
    ${sel('ipK', L('نوع الشراكة', 'Partnership'), Object.keys(ptypeList()).map(k => [k, L(...PTYPES[k])]), kd, 190)}
    <div class="f" style="max-width:240px"><span>${L('المشروعات', 'Projects')}</span><details class="msel" ${Q.ipPo ? 'open' : ''}><summary>${pset.size ? [...pset].join('، ') : L('كل المشروعات', 'All projects')}</summary><div class="mselb">
      ${pset.size ? `<button type="button" class="btn sm" data-act="ipPclr">${L('كل المشروعات', 'All projects')}</button>` : ''}
      ${list('projects').filter(p => kOK(p.id)).sort((a, b) => a.id.localeCompare(b.id, 'ar', { numeric: true })).map(p => `<label><input type="checkbox" data-chg="ipPx" value="${esc(p.id)}" ${pset.has(p.id) ? 'checked' : ''}> <span>${esc(p.id)}${p.name && p.name !== p.id && p.name !== 'مشروع ' + p.id ? ` <span class="sub">${esc(p.name)}</span>` : ''}</span></label>`).join('')}</div></details></div>
    ${sel('ipU', L('الوحدة', 'Unit'), units.map(u => [u, u]), un, 150)}${sel('ipC', L('العميل', 'Customer'), custs.map(x => [x, x]), cu, 230)}
    <label class="f" style="max-width:140px">${L('من تاريخ', 'From')}<input type="date" data-chg="ipF" value="${esc(f.from)}"></label><label class="f" style="max-width:140px">${L('إلى تاريخ', 'To')}<input type="date" data-chg="ipT" value="${esc(f.to)}"></label>
    <label class="f" style="max-width:190px">${L('التجميع', 'Grouping')}<select data-chg="ipG">${Object.entries(G).map(([k, v]) => `<option value="${k}" ${k === g ? 'selected' : ''}>${L(v[0], v[1])}</option>`).join('')}</select></label>
    <input class="search" placeholder="${L('بحث سريع: عميل / وحدة / موبايل', 'Quick search')}" data-inp="ipQ" value="${esc(Q.ipQ || '')}">
    ${mo || yr || kd || pset.size || un || cu || f.from || f.to || q ? `<button class="btn sm" data-act="ipClear">${L('مسح الفلاتر', 'Clear filters')}</button>` : ''}</div>`;
  if (!rows.length) return bar + `<div class="kpis">${kp}</div>` + empty(L('مفيش أقساط بالفلاتر دي', 'No installments for these filters'));
  const g1 = by(rows, gd[2]), k1s = Object.keys(g1).sort((a, b) => (g === 'mp' ? a.localeCompare(b) : sum(g1[b], x => x.a) - sum(g1[a], x => x.a)));
  const many = rows.length > 60 && !mo && !un && !cu, isOpen = k => IPO[g + k] ?? !many;
  const sums = a => { const od = sum(a.filter(x => x.st === 'overdue'), x => x.a); return `${td(`<b>${N(a.length)}</b>`, 1)}${td(`<b>${dk(sum(a, x => x.a), L('أقساط المجموعة', 'Group installments'), 'inst', a)}</b>`, 1)}${td(od ? `<span class="num bad">${N(od)}</span>` : '', 1)}`; };
  const tg = (k, open, lvl, label, a) => `<tr class="grp g${lvl} click" data-act="ipTog" data-k="${esc(k)}"><td colspan="5"><span class="tgl">${open ? '▾' : '▸'}</span> <b>${esc(label)}</b></td>${sums(a)}<td></td></tr>`;
  const body = []; let n = 0;
  for (const k1 of k1s) {
    const a1 = g1[k1], o1 = isOpen('1|' + k1); body.push(tg('1|' + k1, o1, 1, gd[4](k1), a1)); if (!o1) continue;
    const g2 = by(a1, gd[3]), k2s = Object.keys(g2).sort();
    for (const k2 of k2s) {
      const a2 = g2[k2], key2 = '2|' + k1 + '|' + k2, o2 = IPO[g + key2] ?? (a1.length <= 40);
      body.push(tg(key2, o2, 2, '   ' + gd[5](k2), a2)); if (!o2) continue;
      for (const x of a2) { if (++n > 2000) break; body.push(`<tr class="click${x.st === 'due' && x.d <= addD(TODAY, 7) ? ' soon' : ''}" data-act="openContract" data-id="${esc(x.c.id)}">${td(esc(x.pid))}${td(esc(x.unit))}${td(esc(x.cust))}${td(D(x.d))}${td(lab(KINDS, x.i.k) + (x.i.ins ? ` · <span class="sub">${lab(INSTR, x.i.ins)}</span>` : ''))}${td('', 1)}${td(M(x.a), 1)}${td('', 1)}${td((x.st === 'due' && x.d <= addD(TODAY, 7) ? `<span class="pill warn">${L('خلال 7 أيام', 'Within 7 days')}</span>` : pill(INST_ST, x.st)) + (x.st === 'paid' && x.paidD ? ` <span class="sub">${D(x.paidD)}</span>` : '') + ((x.st === 'overdue' || x.st === 'due') && coWa(get('customers', x.c.cust)?.phone, instMsg(x)) ? ` <a class="btn sm" href="${coWa(get('customers', x.c.cust)?.phone, instMsg(x))}" target="_blank" rel="noopener" data-act="noop">${L('تذكير واتساب', 'WhatsApp')}</a>` : ''))}</tr>`); }
    }
  }
  return bar + `<div class="kpis">${kp}</div><div class="card"><div class="bar"><h2 class="grow">${L('سجل الأقساط', 'Installments register')} — ${L(IP_ST.find(s => s[0] === st)[1], IP_ST.find(s => s[0] === st)[2])}</h2><button class="btn sm" data-act="ipAll" data-o="1">${L('فتح الكل', 'Expand all')}</button><button class="btn sm" data-act="ipAll" data-o="0">${L('ضم الكل', 'Collapse all')}</button></div>
    ${n > 2000 ? `<p class="note">${L('ظاهر أول 2000 قسط — ضيّق الفلاتر', 'First 2000 shown')}</p>` : ''}
    ${table([{ h: L('المشروع', 'Project') }, { h: L('الوحدة', 'Unit') }, { h: L('العميل', 'Customer') }, { h: L('التاريخ', 'Date') }, { h: L('نوع الدفعة', 'Type') }, { h: L('عدد', 'Count'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('منه متأخر', 'Of which overdue'), n: 1 }, { h: L('الحالة', 'Status') }], body, `<tr>${td(`<b>${L('الإجمالي', 'Grand total')}</b>`)}${td('')}${td('')}${td('')}${td('')}${sums(rows)}${td('')}</tr>`, 'stack')}</div>`;
}
ACT.ipTog = el => { const g = Q.ipG || 'mp'; IPO[g + el.dataset.k] = el.querySelector('.tgl')?.textContent !== '▾'; render(); };
ACT.ipAll = el => { const g = Q.ipG || 'mp', o = el.dataset.o === '1'; for (let i = 0; i < (o ? 2 : 1); i++) { document.querySelectorAll('#view tr.grp').forEach(r => { IPO[g + r.dataset.k] = o; }); render(); } };
ACT.ipClear = () => { Q.ipM = Q.ipP = Q.ipU = Q.ipC = Q.ipF = Q.ipT = Q.ipQ = Q.ipY = Q.ipK = ''; Q.ipPo = 0; render(); };
ACT.ipY = el => { Q.ipY = el.value; if (Q.ipM && !Q.ipM.startsWith(el.value)) Q.ipM = ''; render(); };
ACT.ipK = el => { Q.ipK = el.value; Q.ipP = Q.ipU = Q.ipC = ''; render(); };
ACT.ipPx = el => { const s = new Set(String(Q.ipP || '').split(',').filter(Boolean)); el.checked ? s.add(el.value) : s.delete(el.value); Q.ipP = [...s].join(','); Q.ipU = Q.ipC = ''; Q.ipPo = 1; render(); };
ACT.ipPclr = () => { Q.ipP = Q.ipU = Q.ipC = ''; Q.ipPo = 0; render(); };
// reminder message for one installment
const instMsg = x => encodeURIComponent(`السيد/ ${x.cust || ''}،\nنذكّركم بقسط ${lab(KINDS, x.i.k).replace(/<[^>]+>/g, '')} بقيمة ${N(x.a)} جنيه ${x.d < TODAY ? 'كان مستحقاً' : 'مستحق'} بتاريخ ${String(x.d || '').split('-').reverse().join('/')} عن الوحدة ${x.unit} (${x.pid}).\nبرجاء السداد في الموعد. شكراً لكم.\nكراون للتطوير العقاري — 16926`);
['ipS', 'ipF', 'ipT', 'ipP', 'ipG', 'ipM', 'ipU', 'ipC'].forEach(k => { ACT[k] = el => { Q[k] = el.value; if (k === 'ipP') Q.ipU = Q.ipC = ''; if (k === 'ipU') Q.ipC = ''; render(); }; });
