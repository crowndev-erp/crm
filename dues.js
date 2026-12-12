'use strict';
/* ================= DUES: what customers owe us and what we owe others, with filters ================= */
const DUE_W = [['overdue', 'المتأخر فقط', 'Overdue only'], ['30', 'متأخر + خلال 30 يوم', 'Overdue + next 30 days'], ['month', 'الشهر الحالي', 'This month'], ['90', 'خلال 90 يوم', 'Next 90 days'], ['open', 'كل المفتوح', 'All open'], ['range', 'فترة محددة', 'Date range']];
function dueRecv() {
  const out = [];
  list('contracts').filter(c => c.status !== 'cancelled').forEach(c => {
    const cu = get('customers', c.cust), u = get('units', c.unit);
    (c.inst || []).forEach((i, k) => { if (i.s === 'paid') return; out.push({ d: i.d, a: +i.a || 0, pid: c.pid, who: cu?.name || c.custName || '—', ref: `${u?.code || ''}${i.k === 'maintenance' ? ' · ' + L('وديعة صيانة', 'maintenance') : ''} · ${L('قسط', 'inst.')} ${i.n ?? k + 1}`, kind: i.k === 'penalty' ? L('غرامة تأخير', 'Late penalty') : L('قسط عميل', 'Installment'), st: i.s === 'cheque' ? 'cheque' : '', act: `data-act="openContract" data-id="${esc(c.id)}"` }); });
  });
  list('invoices').filter(v => v.status !== 'paid' && v.status !== 'cancelled').forEach(v => { const l = get('leases', v.lease); out.push({ d: v.due || (v.period || '') + '-05', a: +(v.net ?? v.total) || 0, pid: v.pid, who: l?.tenant || '—', ref: `${L('فاتورة إيجار', 'Rent invoice')} ${v.period || ''}`, kind: L('إيجار', 'Rent'), st: '' }); });
  return out;
}
function duePay() {
  const out = liabItems().filter(x => !x.s.paid).map(x => ({ d: x.s.d, a: x.amt, pid: x.l.pid, who: x.l.creditor, ref: `${lab(LIAB_T, x.l.type)} · ${L('قسط', 'inst.')} ${x.s.n ?? x.i + 1}`, kind: lab(LIAB_T, x.l.type), st: '' }));
  list('cheques').filter(c => c.dir === 'out' && c.status === 'issued').forEach(c => out.push({ d: c.due || c.date, a: +c.amount || 0, pid: c.pid, who: c.party || '—', ref: `${L('شيك', 'Cheque')} ${c.no || ''}`, kind: L('شيك صادر', 'Issued cheque'), st: '' }));
  list('vendors').forEach(v => { const s = vendorStats(v); if (s.net < -1) out.push({ d: '', a: -s.net, pid: v.pid || '', who: v.name, ref: L('رصيد مستخلصات معتمدة لم يُصرف', 'Approved certificates unpaid'), kind: L('مقاول / مورد', 'Vendor'), st: 'open' }); });
  return out;
}
VIEWS.dues = {
  t: ['<b>المستحقات</b> — لنا وعلينا', '<b>Dues</b> — receivable & payable'],
  render(fixed) {
    const tab = fixed || TAB.dues || 'recv', w = Q.duW || '30', pid = Q.duP || '', q = nS(Q.duQ || ''), from = Q.duF || '', to = Q.duT || '';
    const end = w === '30' ? addD(TODAY, 30) : w === '90' ? addD(TODAY, 90) : w === 'month' ? TODAY.slice(0, 8) + '31' : null;
    const all = tab === 'recv' ? dueRecv() : duePay();
    const rows = all.filter(x => (!pid || x.pid === pid) && (!q || nS(`${x.who} ${x.ref}`).includes(q)) && (
      !x.d ? w === 'open' || w === 'overdue' :
      w === 'overdue' ? x.d < TODAY : w === 'open' ? true : w === 'range' ? (!from || x.d >= from) && (!to || x.d <= to) : w === 'month' ? x.d >= TODAY.slice(0, 8) + '01' && x.d <= end : x.d <= end)).sort((a, b) => (a.d || '0').localeCompare(b.d || '0'));
    const od = rows.filter(x => !x.d || x.d < TODAY), up = rows.filter(x => x.d && x.d >= TODAY);
    const age = x => x.d ? Math.round((parseD(TODAY) - parseD(x.d)) / 864e5) : 999;
    const B = [[L('1–30 يوم', '1–30 d'), 1, 30], [L('31–90 يوم', '31–90 d'), 31, 90], [L('91–180 يوم', '91–180 d'), 91, 180], [L('أكثر من 180 يوم', '180+ d'), 181, 1e9]];
    const bar = `${fixed ? '' : tabs('dues', [['recv', L('مستحق لنا (عملاء وإيجارات)', 'Receivable (customers & rents)')], ['pay', L('مستحق علينا (قروض، مقاولين، شيكات، إيجار المقر)', 'Payable (loans, vendors, cheques, office rent)')]])}
      <div class="bar"><select data-chg="duW" style="max-width:220px">${DUE_W.map(([k, a, e]) => `<option value="${k}" ${k === w ? 'selected' : ''}>${L(a, e)}</option>`).join('')}</select>
      ${w === 'range' ? `<input type="date" data-chg="duF" value="${esc(from)}" style="max-width:160px"><input type="date" data-chg="duT" value="${esc(to)}" style="max-width:160px">` : ''}
      <select data-chg="duP" style="max-width:240px"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select>
      <input class="search" placeholder="${L('بحث بالاسم أو الوحدة', 'Search name or unit')}" data-inp="duQ" value="${esc(Q.duQ || '')}"></div>`;
    const kp = `<div class="kpis">${kpi(L('الإجمالي حسب الفلتر', 'Total for filter'), M(sum(rows, x => x.a)), `${N(rows.length)} ${L('بند', 'items')}`, true)}${kpi(L('متأخر', 'Overdue'), `<span class="bad">${N(sum(od, x => x.a))}</span>`, `${N(od.length)} ${L('بند', 'items')}`)}${kpi(L('لم يحن موعده', 'Not yet due'), M(sum(up, x => x.a)), `${N(up.length)} ${L('بند', 'items')}`)}</div>`;
    const aging = od.length ? `<div class="card"><h2>${L('أعمار المتأخرات', 'Overdue ageing')}</h2>${table([{ h: L('المدة', 'Age') }, { h: L('عدد', 'Count'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }], B.map(([l, a, b]) => { const r = od.filter(x => age(x) >= a && age(x) <= b); return `<tr>${td(l)}${td(N(r.length), 1)}${td(M(sum(r, x => x.a)), 1)}</tr>`; }))}</div>` : '';
    const byWho = Object.values(by(rows, x => nS(x.who))).map(a => ({ who: a[0].who, n: a.length, a: sum(a, x => x.a), o: sum(a.filter(x => !x.d || x.d < TODAY), x => x.a), first: a[0].d })).sort((x, y) => y.o - x.o || y.a - x.a);
    const whoT = `<div class="card"><h2>${tab === 'recv' ? L('حسب العميل / المستأجر', 'By customer / tenant') : L('حسب الدائن', 'By creditor')}</h2>${table([{ h: L('الاسم', 'Name') }, { h: L('عدد', 'Count'), n: 1 }, { h: L('متأخر', 'Overdue'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: L('أقدم استحقاق', 'Oldest due') }], byWho.slice(0, 300).map(r => `<tr>${td(`<b>${esc(r.who)}</b>`)}${td(N(r.n), 1)}${td(`<span class="num ${r.o ? 'bad' : ''}">${N(r.o)}</span>`, 1)}${td(M(r.a), 1)}${td(D(r.first))}</tr>`), '', 'stack')}</div>`;
    const det = table([{ h: L('الاستحقاق', 'Due') }, { h: L('النوع', 'Type') }, { h: L('الاسم', 'Name') }, { h: L('البيان', 'Detail') }, { h: L('المشروع', 'Project') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الحالة', 'Status') }],
      rows.slice(0, 600).map(x => `<tr ${x.act ? `class="click" ${x.act}` : ''}>${td(D(x.d) || '—')}${td(x.kind)}${td(esc(x.who))}${td(`<span class="sub">${esc(x.ref)}</span>`)}${td(esc(x.pid || ''))}${td(M(x.a), 1)}${td(x.st === 'cheque' ? `<span class="pill warn">${L('شيك تحت التحصيل', 'Cheque pending')}</span>` : !x.d || x.d < TODAY ? `<span class="pill bad">${L('متأخر', 'Overdue')} ${x.d ? N(age(x)) + ' ' + L('يوم', 'd') : ''}</span>` : `<span class="pill mut">${L('قادم', 'Upcoming')}</span>`)}</tr>`), '', 'stack');
    return bar + kp + (rows.length ? `<div class="grid2">${aging}${whoT}</div><div class="card"><h2>${L('التفاصيل', 'Details')} <small>${rows.length > 600 ? L('أول 600 — صدّر Excel للباقي', 'first 600 — export for all') : ''}</small></h2>${det}</div>` : empty(L('مفيش مستحقات بالفلاتر دي', 'Nothing due for these filters')));
  }
};
['duW', 'duP', 'duF', 'duT'].forEach(k => { ACT[k] = el => { Q[k] = el.value; render(); }; });
