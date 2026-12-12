'use strict';
/* ================= present value of notes receivable (unpaid instalments / cheques on contracts) =================
   PV = amount / (1 + r) ^ (days to due date / 365)   — r is the annual discount rate entered on the screen. */
const PVK = 'crown-pv';
const pvOpt = () => { let o = {}; try { o = JSON.parse(localStorage.getItem(PVK) || '{}'); } catch (e) { } return { r: 20, v: TODAY, od: 'nominal', ins: '', mt: '', pid: '', q: '', ...o, ...(Q.pv || {}), q: Q.pvQ || '' }; };
const pvSet = (k, v) => { const o = { ...pvOpt(), [k]: v }; Q.pv = o; try { localStorage.setItem(PVK, JSON.stringify({ r: o.r, od: o.od, mt: o.mt })); } catch (e) { } render(); };
const pvDays = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
function pvRows(o) {
  const r = (+o.r || 0) / 100, out = [];
  for (const c of list('contracts')) {
    if (c.status === 'cancelled' || (o.pid && c.pid !== o.pid)) continue;
    for (const i of c.inst || []) {
      if (i.s === 'paid' || !(+i.a) || i.k === 'penalty' || (i.k === 'maintenance' && !o.mt)) continue;
      if (o.ins && (i.ins || 'none') !== o.ins) continue;
      const days = i.d ? pvDays(o.v, i.d) : 0, late = days <= 0;
      if (late && o.od === 'skip') continue;
      const t = Math.max(0, days) / 365, a = +i.a, pv = late ? a : a / Math.pow(1 + r, t);
      out.push({ c, i, a, pv, t, days, late });
    }
  }
  return out;
}
const pvAt = (rows, rate) => sum(rows, x => x.late ? x.a : x.a / Math.pow(1 + rate / 100, x.t));
VIEWS.pv = {
  t: ['القيمة الحالية <b>لأوراق القبض</b>', 'Present value of <b>receivables</b>'],
  render() {
    const o = pvOpt(), rows = pvRows(o), nom = sum(rows, x => x.a), pv = sum(rows, x => x.pv), disc = nom - pv;
    const fut = rows.filter(x => !x.late), dur = sum(fut, x => x.a) ? sum(fut, x => x.a * x.t) / sum(fut, x => x.a) : 0, late = rows.filter(x => x.late);
    const B = [['late', L('متأخر (مستحق فات ميعاده)', 'Overdue')], ['y1', L('خلال سنة', 'Within 1 year')], ['y2', L('من سنة لـ 2', '1–2 years')], ['y3', L('من 2 لـ 3', '2–3 years')], ['y5', L('من 3 لـ 5', '3–5 years')], ['y9', L('أكتر من 5 سنين', 'Over 5 years')]];
    const bk = x => x.late ? 'late' : x.t <= 1 ? 'y1' : x.t <= 2 ? 'y2' : x.t <= 3 ? 'y3' : x.t <= 5 ? 'y5' : 'y9';
    const byB = by(rows, bk), byP = by(rows, x => x.c.pid || '—'), byY = by(fut, x => String(x.i.d).slice(0, 4));
    const line = (lab, a) => `<tr>${td(lab)}${td(N(a.length), 1)}${td(M(sum(a, x => x.a)), 1)}${td(M(sum(a, x => x.pv)), 1)}${td(M(sum(a, x => x.a - x.pv)), 1)}${td(`<span class="num">${sum(a, x => x.a) ? P(sum(a, x => x.pv) / sum(a, x => x.a) * 100) : '—'}</span>`, 1)}</tr>`;
    const H = [{ h: '' }, { h: L('عدد الأقساط', 'Instalments'), n: 1 }, { h: L('القيمة الاسمية', 'Face value'), n: 1 }, { h: L('القيمة الحالية', 'Present value'), n: 1 }, { h: L('الخصم', 'Discount'), n: 1 }, { h: L('الحالية ÷ الاسمية', 'PV / face'), n: 1 }];
    const tot = `<tr><td><b>${L('الإجمالي', 'Total')}</b></td><td class="num"><b>${N(rows.length)}</b></td><td class="num"><b>${M(nom)}</b></td><td class="num"><b>${M(pv)}</b></td><td class="num"><b>${M(disc)}</b></td><td class="num"><b>${nom ? P(pv / nom * 100) : '—'}</b></td></tr>`;
    const q = nS(o.q || ''), byC = Object.values(by(rows, x => x.c.id)).map(a => ({ c: a[0].c, a })).filter(({ c }) => !q || nS(`${get('customers', c.cust)?.name || ''} ${get('units', c.unit)?.code || ''} ${c.pid}`).includes(q)).sort((x, y) => sum(y.a, z => z.a) - sum(x.a, z => z.a));
    const sens = [-5, 0, 5, 10].map(d => Math.max(0, +o.r + d)).filter((v, i, s) => s.indexOf(v) === i);
    return `<div class="card"><p class="sub">${L('بتحسب قيمة الأقساط والشيكات اللي لسه ما اتحصلتش النهارده: كل قسط بيتخصم بمعدل الخصم السنوي على عدد الأيام الباقية لميعاده. الفرق بين القيمة الاسمية والحالية هو تكلفة البيع بالتقسيط (الفايدة الضمنية).', 'Unpaid instalments and cheques discounted to today at the annual rate.')}</p>
      <div class="bar" style="flex-wrap:wrap;gap:8px">
        <label class="f" style="max-width:150px">${L('معدل الخصم السنوي %', 'Annual discount rate %')}<input type="number" step="0.25" min="0" value="${esc(o.r)}" data-chg="pvR"></label>
        <label class="f" style="max-width:170px">${L('تاريخ التقييم', 'Valuation date')}<input type="date" value="${esc(o.v)}" data-chg="pvV"></label>
        <label class="f" style="max-width:230px">${L('المشروع', 'Project')}<select data-chg="pvP"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(o.pid)}</select></label>
        <label class="f" style="max-width:200px">${L('أداة السداد', 'Instrument')}<select data-chg="pvI">${opt([['', L('الكل', 'All')], ['cheque', L('شيكات', 'Cheques')], ['note', L('إيصالات أمانة', 'Promissory notes')], ['none', L('بدون أداة', 'None')]], o.ins)}</select></label>
        <label class="f" style="max-width:240px">${L('الأقساط المتأخرة', 'Overdue instalments')}<select data-chg="pvO">${opt([['nominal', L('تتحسب بقيمتها (من غير خصم)', 'At face value')], ['skip', L('تتشال من الدراسة', 'Excluded')]], o.od)}</select></label>
        <label class="f" style="max-width:200px">${L('وديعة الصيانة', 'Maintenance deposit')}<select data-chg="pvM">${opt([['', L('مش داخلة', 'Excluded')], ['1', L('داخلة', 'Included')]], o.mt)}</select></label></div></div>
      <div class="kpis">${kpi(L('القيمة الاسمية', 'Face value'), M(nom), `${N(rows.length)} ${L('قسط', 'instalments')} · ${N(new Set(rows.map(x => x.c.id)).size)} ${L('عقد', 'contracts')}`)}${kpi(L('القيمة الحالية', 'Present value'), M(pv), `${L('بمعدل', 'at')} ${P(+o.r)} ${L('سنوياً', 'a year')}`, true)}${kpi(L('قيمة الخصم', 'Discount'), M(disc), nom ? `${P(disc / nom * 100)} ${L('من الاسمية', 'of face')}` : '')}${kpi(L('متوسط المدة المرجّح', 'Weighted average term'), `${N(Math.round(dur * 10) / 10)} ${L('سنة', 'yrs')}`, late.length ? `${N(late.length)} ${L('قسط متأخر', 'overdue')} · ${M(sum(late, x => x.a))}` : '')}</div>
      <div class="card"><h2>${L('حسب ميعاد الاستحقاق', 'By maturity')}</h2>${table(H, B.filter(([k]) => byB[k]).map(([k, lab]) => line(lab, byB[k])), tot, 'stack')}</div>
      <div class="card"><h2>${L('حسب سنة الاستحقاق', 'By year')}</h2>${Object.keys(byY).length ? table(H, Object.keys(byY).sort().map(y => line(`<b>${y}</b>`, byY[y])), '', 'stack') : empty(L('مفيش أقساط مستقبلية', 'No future instalments'))}</div>
      <div class="card"><h2>${L('حسب المشروع', 'By project')}</h2>${table(H, Object.keys(byP).sort().map(p => line(`<b>${esc(p)}</b> <span class="note">${esc(get('projects', p)?.name && get('projects', p).name !== p ? get('projects', p).name : '')}</span>`, byP[p])), tot, 'stack')}</div>
      <div class="card"><h2>${L('حساسية القيمة الحالية لمعدل الخصم', 'Sensitivity to the rate')}</h2>${table([{ h: L('المعدل', 'Rate') }, { h: L('القيمة الحالية', 'Present value'), n: 1 }, { h: L('الخصم', 'Discount'), n: 1 }, { h: L('الحالية ÷ الاسمية', 'PV / face'), n: 1 }], sens.map(s => { const v = pvAt(rows, s); return `<tr${s === +o.r ? ' style="font-weight:700"' : ''}>${td(`<span class="num">${P(s)}</span>`)}${td(M(v), 1)}${td(M(nom - v), 1)}${td(`<span class="num">${nom ? P(v / nom * 100) : '—'}</span>`, 1)}</tr>`; }), '', 'stack')}</div>
      <div class="card"><h2>${L('حسب العقد', 'By contract')}</h2><div class="bar"><input class="search" placeholder="${L('بحث بالعميل أو الوحدة أو المشروع', 'Search customer, unit or project')}" data-inp="pvQ" value="${esc(o.q || '')}"></div>
      ${byC.length ? table([{ h: L('العميل', 'Customer') }, { h: L('المشروع · الوحدة', 'Project · unit') }, { h: L('أقساط باقية', 'Left'), n: 1 }, { h: L('آخر قسط', 'Last due') }, { h: L('القيمة الاسمية', 'Face value'), n: 1 }, { h: L('القيمة الحالية', 'Present value'), n: 1 }, { h: L('الخصم', 'Discount'), n: 1 }],
        byC.slice(0, 300).map(({ c, a }) => `<tr>${td(`<b>${esc(get('customers', c.cust)?.name || c.custName || '')}</b>`)}${td(`${esc(c.pid || '')} · ${esc(get('units', c.unit)?.code || '')}`)}${td(N(a.length), 1)}${td(D(a.map(x => x.i.d).sort().pop()))}${td(M(sum(a, x => x.a)), 1)}${td(M(sum(a, x => x.pv)), 1)}${td(M(sum(a, x => x.a - x.pv)), 1)}</tr>`), '', 'stack') + (byC.length > 300 ? `<p class="note">${L('معروض أكبر 300 عقد — استخدم البحث أو فلتر المشروع', 'Top 300 shown')}</p>` : '') : empty(L('مفيش أقساط غير محصلة', 'No unpaid instalments'))}</div>
      <p class="note">${L('المعادلة: القيمة الحالية = قيمة القسط ÷ (1 + المعدل) ^ (الأيام الباقية ÷ 365). المعدل عادة بيبقى سعر الإقراض في البنوك أو تكلفة التمويل عندكم. الأقساط المدفوعة والعقود الملغية مش داخلة، والشيكات اللي استلمتوها ولسه ما اتصرفتش داخلة لأنها لسه ورقة قبض.', 'PV = amount ÷ (1 + rate) ^ (days ÷ 365).')}</p>`;
  }
};
ACT.pvR = el => pvSet('r', +el.value || 0); ACT.pvV = el => pvSet('v', el.value || TODAY); ACT.pvP = el => pvSet('pid', el.value); ACT.pvI = el => pvSet('ins', el.value); ACT.pvO = el => pvSet('od', el.value); ACT.pvM = el => pvSet('mt', el.value);
