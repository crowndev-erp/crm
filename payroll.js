'use strict';
/* ================= SALARIES, WAGES & COMMISSIONS ================= */
const PAY_T = [
  ['adm', 'رواتب الإدارة والموظفين', 'Staff salaries'],
  ['sal', 'مرتبات فريق المبيعات', 'Sales team salaries'],
  ['bon', 'حوافز ومكافآت وتأمينات', 'Bonuses & insurance'],
  ['day', 'يوميات وأجور عمالة المواقع', 'Site day-labour wages'],
  ['com', 'عمولات مبيعات للعاملين', 'Staff sales commissions'],
  ['brk', 'عمولات شركات تسويق / بروكر', 'Broker commissions']
];
const payLab = k => { const t = PAY_T.find(x => x[0] === k); return t ? L(t[1], t[2]) : k; };
function payType(t) {
  if (t.dir !== 'out' || t.st === 'cancelled') return '';
  const s = nS(t.sub), n = nS(`${t.note || ''} ${t.party || ''}`);
  if (t.cat === 'commission') return /بروكر|تسويق|broker/i.test(s + ' ' + n) ? 'brk' : 'com';
  if (t.cat === 'salesExp') return /مرتب|رواتب|راتب/.test(s + ' ' + n) ? 'sal' : /عموله/.test(s + ' ' + n) ? 'com' : /broker|بروكر/i.test(n) ? 'brk' : '';
  if (t.cat === 'admin') return /حوافز|مكاف|تامينات/.test(s) ? 'bon' : /رواتب|مرتب|راتب/.test(s + ' ' + n) ? 'adm' : '';
  if (t.cat === 'construction') return /عماله يوميه|يوميه|يوميات|يوميه|اجر عامل|اجور/.test(s + ' ' + n) ? 'day' : '';
  return '';
}
const payWho = t => {
  const p = String(t.party || '').trim();
  if (t.cat === 'construction' || !p || /^(اعمال|أعمال|مصاريف|عمالة|حفر|محارة|مباني)/.test(p)) { const m = String(t.note || '').match(/المورد-([^-|]+)/); if (m) return m[1].trim(); }
  return p.replace(/\s*(مرتب|راتب).*$/, '').trim() || L('غير محدد', 'Unnamed');
};
VIEWS.payroll = {
  t: ['المرتبات <b>والأجور والعمولات</b>', 'Salaries, <b>wages & commissions</b>'],
  render() {
    const all = list('txns').map(t => ({ t, k: payType(t) })).filter(x => x.k);
    const years = [...new Set(all.map(x => (x.t.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
    const y = Q.payY ?? (years[0] || ''), ty = Q.payT || '', pid = Q.payP || '', q = nS(Q.payQ || '');
    const rows = all.filter(x => (!y || x.t.date?.startsWith(y)) && (!ty || x.k === ty) && (!pid || x.t.pid === pid) && (!q || nS(payWho(x.t) + ' ' + (x.t.note || '')).includes(q)));
    const amt = x => egp(x.t), tot = sum(rows, amt);
    const bar = `<div class="bar"><select data-chg="payY" style="max-width:130px"><option value="">${L('كل السنين', 'All years')}</option>${years.map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select data-chg="payT" style="max-width:240px"><option value="">${L('كل الأنواع', 'All types')}</option>${PAY_T.map(([k]) => `<option value="${k}" ${k === ty ? 'selected' : ''}>${payLab(k)}</option>`).join('')}</select>
      <select data-chg="payP" style="max-width:240px"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pid)}</select>
      <input class="search" placeholder="${L('بحث باسم الموظف / العامل', 'Search name')}" data-inp="payQ" value="${esc(Q.payQ || '')}"><span class="grow"></span>${wbtn('newTx', L('+ صرف مرتب / عمولة', '+ Pay salary / commission'), 'data-d="out"')}</div>`;
    const byK = by(rows, x => x.k);
    const kp = `<div class="kpis">${kpi(L('الإجمالي', 'Total'), M(tot), `${N(rows.length)} ${L('حركة', 'payments')}${y ? ' · ' + y : ''}`, true)}${PAY_T.filter(([k]) => byK[k]).map(([k]) => kpi(payLab(k), M(sum(byK[k], amt)), `${N(byK[k].length)} ${L('حركة', 'payments')}`)).join('')}</div>`;
    if (!rows.length) return bar + kp + empty(L('لا توجد مرتبات أو عمولات بالفلاتر دي', 'Nothing matches these filters'));
    // monthly pivot
    const months = [...new Set(rows.map(x => (x.t.date || '').slice(0, 7)))].sort().reverse();
    const ks = PAY_T.filter(([k]) => byK[k]).map(([k]) => k);
    const piv = table([{ h: L('الشهر', 'Month') }, ...ks.map(k => ({ h: payLab(k), n: 1 })), { h: L('الإجمالي', 'Total'), n: 1 }],
      months.map(m => { const r = rows.filter(x => x.t.date?.startsWith(m)); return `<tr>${td(`<span class="num">${m.split('-').reverse().join('/')}</span>`)}${ks.map(k => td(M(sum(r.filter(x => x.k === k), amt)), 1)).join('')}${td(`<b>${M(sum(r, amt))}</b>`, 1)}</tr>`; }),
      `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${ks.map(k => td(`<b>${M(sum(byK[k], amt))}</b>`, 1)).join('')}${td(`<b>${M(tot)}</b>`, 1)}</tr>`, 'stack');
    // per person
    const ppl = Object.entries(by(rows, x => nS(payWho(x.t)))).map(([, a]) => ({ who: payWho(a[0].t), n: a.length, tot: sum(a, amt), last: a.map(x => x.t.date).sort().pop(), ks: [...new Set(a.map(x => x.k))], pids: [...new Set(a.map(x => x.t.pid).filter(Boolean))] })).sort((a, b) => b.tot - a.tot);
    const pt = table([{ h: L('الاسم', 'Name') }, { h: L('النوع', 'Type') }, { h: L('المشروعات', 'Projects') }, { h: L('عدد', 'Count'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: L('آخر صرف', 'Last paid') }],
      ppl.slice(0, 300).map(p => `<tr>${td(`<b>${esc(p.who)}</b>`)}${td(p.ks.map(payLab).join('، '))}${td(esc(p.pids.slice(0, 4).join('، ')) + (p.pids.length > 4 ? '…' : ''))}${td(N(p.n), 1)}${td(M(p.tot), 1)}${td(D(p.last))}</tr>`), '', 'stack');
    const det = table([{ h: L('التاريخ', 'Date') }, { h: L('المستند', 'Doc') }, { h: L('الاسم', 'Name') }, { h: L('النوع', 'Type') }, { h: L('المشروع', 'Project') }, { h: L('البيان', 'Details') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: '' }],
      rows.sort((a, b) => (b.t.date || '').localeCompare(a.t.date || '')).slice(0, 400).map(({ t, k }) => `<tr>${td(D(t.date))}${td(esc(t.doc || ''))}${td(esc(payWho(t)))}${td(payLab(k))}${td(esc(t.pid || ''))}${td(`<span class="sub">${esc(String(t.note || t.sub || '').split(' | ')[0].slice(0, 80))}</span>`)}${td(M(egp(t)), 1)}${td(t.st === 'approved' ? '' : `<span class="pill warn">${L('مسودة', 'Draft')}</span>`)}</tr>`), '', 'stack');
    return `${bar}${kp}
      <div class="card"><h2>${L('حسب الشهر', 'By month')}</h2>${piv}</div>
      <div class="card"><h2>${L('حسب الموظف / العامل / البروكر', 'By person')}</h2><p class="sub">${L('الاسم بيتاخد من خانة الجهة؛ ولليوميات من «المورد» المكتوب في البيان.', 'Name comes from the party field; for day labour from the supplier written in the note.')}</p>${pt}</div>
      <details class="card"><summary><h2 style="display:inline">${L('تفاصيل الحركات', 'Payment details')}</h2> <span class="pill">${N(rows.length)}</span></summary>${rows.length > 400 ? `<p class="note">${L('ظاهر آخر 400 حركة — ضيّق الفلاتر أو صدّر Excel', 'Showing latest 400 — narrow filters or export')}</p>` : ''}${det}</details>`;
  }
};
ACT.payY = el => { Q.payY = el.value; render(); };
ACT.payT = el => { Q.payT = el.value; render(); };
ACT.payP = el => { Q.payP = el.value; render(); };
