'use strict';
// a paid invoice shows its receipt (click to open) — or a warning + «رجّعها» when no receipt exists
const invTxs = v => list('txns').filter(t => t.invoice === v.id);
function invTxLink(v) { const xs = invTxs(v);
  if (xs.length) return xs.map(t => `<a href="#" class="drill" data-act="viewTx" data-id="${esc(t.id)}">${esc(t.sn || t.doc || L('السند', 'Receipt'))}</a>`).join(' ');
  return `<span class="pill bad">${L('مالهاش سند', 'No receipt')}</span>${CAN.owner || (typeof canFin === 'function' && canFin()) ? ` <button class="btn sm" data-act="invReopen" data-id="${esc(v.id)}">${L('رجّعها', 'Reopen')}</button>` : ''}`; }
ACT.invReopen = async el => { const v = get('invoices', el.dataset.id); if (!v || v.status !== 'paid' || invTxs(v).length) return;
  if (!(await askYesNo(L(`الفاتورة ${esc(v.period || '')} (${M(+v.total)}) متعلّمة «محصّلة» ومفيش سند قبض مربوط بيها. ترجع «مستحقة» عشان تحصّلها صح؟<br>لو السند موجود بس مش مربوط، متعملش ده — اربطه من السند.`, 'Reopen invoice?')))) return;
  const { id, by: _b, at: _a, paid: _p, ...d } = v; if (await save('invoices', id, { ...d, status: 'open', reopened: TODAY }, 'inv-reopen')) toast(L('الفاتورة رجعت مستحقة ✓', 'Reopened ✓')); };
/* ================= mall invoices: three separate invoices per tenant — rent · maintenance & services · chilled water =================
   invoices.type: 'rent' | 'svc' | 'chw' (old combined invoices have no type and show as «مجمّعة»)
   svc = the tenant's share of the month's service charges (CAM) + maintenance tickets charged to the tenant (tickets.lease, tickets.billed)
   chw = chilled-water meter (previous reading = last chilled-water invoice) × lease.chw (rate per unit; falls back to lease.meter) */
const INV_T = { rent: ['إيجار', 'Rent'], svc: ['صيانة وخدمات', 'Maintenance & services'], chw: ['مياه مبردة', 'Chilled water'] };
const invType = v => v.type || 'mix';
const invLab = v => v.type ? L(...INV_T[v.type]) : L('مجمّعة (قديمة)', 'Combined (old)');
ACT.newInvoice = el => {
  const l = get('leases', el.dataset.id); if (!l) return;
  const lastChw = list('invoices').filter(v => v.lease === l.id && v.type === 'chw').sort((a, b) => (b.period || '').localeCompare(a.period || ''))[0];
  const tks = () => list('tickets').filter(t => t.tenant && t.lease === l.id && +t.cost > 0 && !t.billed && ['done', 'closed'].includes(t.st));
  modal(`${L('فاتورة', 'Invoice')} — ${esc(l.tenant)}`, `<div class="fg">
    ${fld('type', L('نوع الفاتورة', 'Invoice type'), optMap(INV_T, Q.invT || 'rent'), 'select')}${fld('period', L('الشهر', 'Month'), TODAY.slice(0, 7), 'month')}${fld('doc', L('رقم الفاتورة', 'Invoice no.'), '', 'text', 'req')}
    <label class="f" data-only="rent">${L('مبيعات المستأجر المُبلّغة (لو العقد نسبة)', 'Reported tenant sales')}<input type="number" name="sales" value="0"></label>
    <label class="f" data-only="chw">${L('قراءة العداد السابقة', 'Previous reading')}<input type="number" name="mPrev" value="${esc(lastChw?.mCur ?? 0)}"></label>
    <label class="f" data-only="chw">${L('قراءة العداد الحالية', 'Current reading')}<input type="number" name="mCur" value="0"></label>
    <label class="f" data-only="chw">${L('سعر الوحدة', 'Rate per unit')}<input type="number" name="rate" value="${esc(l.chw ?? l.meter ?? 0)}"></label></div>
    <div id="tkBox" data-only="svc"></div><div class="calc" id="ic" style="margin-top:12px"></div>`, `<button class="btn pri" data-ok>${L('إصدار', 'Issue')}</button>`, f => {
      const calc = () => {
        const o = readForm(f), t = o.type || 'rent';
        f.querySelectorAll('[data-only]').forEach(x => x.style.display = x.dataset.only === t ? '' : 'none');
        let rent = 0, cam = 0, rep = 0, util = 0, lines = [];
        if (t === 'rent') { const base = currentRent(l), sh = (+o.sales || 0) * (+l.share || 0) / 100; rent = l.model === 'share' ? sh : l.model === 'greater' ? Math.max(base, sh) : base; }
        if (t === 'svc') {
          const units = list('leases').filter(x => x.pid === l.pid && x.active !== false && x.dir !== 'in').map(x => ({ x, a: +get('units', x.unit)?.area || +x.area || 0 })), tA = sum(units, u => u.a) || 1, myA = units.find(u => u.x.id === l.id)?.a || 0;
          cam = sum(list('cam').filter(c => c.pid === l.pid && c.period === o.period), c => c.amount) * myA / tA;
          const ts = tks(), pick = new Set([...f.querySelectorAll('[name^=tk_]:checked')].map(x => x.name.slice(3)));
          f.querySelector('#tkBox').innerHTML = ts.length ? `<p class="sub">${L('بلاغات صيانة على المستأجر لسه ما اتفوترتش:', 'Tenant-chargeable tickets not yet billed:')}</p>${ts.map(k => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="tk_${esc(k.id)}" ${f.dataset.init && !pick.has(k.id) ? '' : 'checked'}> ${esc(k.no || '')} · ${esc(k.cat || '')} — ${esc(k.desc || '')} — <b class="num">${N(k.cost)}</b></label>`).join('')}` : '';
          f.dataset.init = 1;
          lines = ts.filter(k => f.querySelector(`[name="tk_${CSS.escape(k.id)}"]`)?.checked); rep = sum(lines, k => +k.cost || 0);
        }
        if (t === 'chw') util = Math.max(0, (+o.mCur || 0) - (+o.mPrev || 0)) * (+o.rate || 0);
        const vr = vatRate(o.period), base3 = rent + cam + rep + util, vat = base3 * vr, wht = l.whtX ? 0 : base3 * .03;
        f.querySelector('#ic').innerHTML = `${t === 'rent' ? `<div><span>${L('الإيجار', 'Rent')}</span><b class="num">${N(rent)}</b></div>` : ''}${t === 'svc' ? `<div><span>${L('نصيبه من مصروفات التشغيل (CAM)', 'Service charge share')}</span><b class="num">${N(cam)}</b></div><div><span>${L('أعمال صيانة على المستأجر', 'Repairs charged')}</span><b class="num">${N(rep)}</b></div>` : ''}${t === 'chw' ? `<div><span>${L('استهلاك', 'Consumption')} ${N(Math.max(0, (+o.mCur || 0) - (+o.mPrev || 0)))} × ${N(+o.rate || 0)}</span><b class="num">${N(util)}</b></div>` : ''}<div><span>${L('ضريبة القيمة المضافة', 'VAT')} ${P(vr * 100)}</span><b class="num">${N(vat)}</b></div><div class="t"><span>${L('الإجمالي', 'Total')}</span><b class="num">${N(base3 + vat)}</b></div>`;
        return { type: t, rent: Math.round(rent), cam: Math.round(cam + rep), rep: Math.round(rep), util: Math.round(util), vatR: vr, vat: Math.round(vat), total: Math.round(base3 + vat), wht: Math.round(wht), net: Math.round(base3 + vat - wht), tks: lines.map(k => k.id), ...(t === 'chw' ? { mPrev: +o.mPrev || 0, mCur: +o.mCur || 0, rate: +o.rate || 0 } : {}) };
      };
      f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), c = calc(); if (!o.doc) return toast(L('رقم الفاتورة مطلوب', 'Invoice no. required'));
        if (list('invoices').some(v => v.lease === l.id && v.period === o.period && (invType(v) === c.type || invType(v) === 'mix'))) return toast(L(`اتعملت فاتورة ${INV_T[c.type][0]} للشهر ده قبل كده`, 'Already invoiced for this month'));
        if (!c.total) return toast(L('الفاتورة قيمتها صفر', 'The invoice total is zero'));
        Q.invT = c.type; const id = uid('i');
        if (await save('invoices', id, { lease: l.id, pid: l.pid, period: o.period, due: o.period + '-05', sales: +o.sales || 0, doc: o.doc, status: 'open', eta: '', ...c })) {
          for (const k of c.tks) { const t = get('tickets', k); if (t) { const { id: ti, by: _b, at: _a, ...d } = t; await save('tickets', ti, { ...d, billed: id }, 'ticket-billed'); } }
          dlg().close(); TAB.malls = 'inv'; render();
        }
      };
    });
};
{ const base = VIEWS.malls.inv; VIEWS.malls.inv = function () {
  const ft = Q.invF || '', tn = Q.invL || '', all = list('invoices'), vs = all.filter(v => (!ft || invType(v) === ft) && (!tn || v.lease === tn)).sort((a, b) => (b.period || '').localeCompare(a.period || '') || invType(a).localeCompare(invType(b)));
  const bar = `<div class="bar" style="flex-wrap:wrap"><select data-chg="invF" style="max-width:200px">${opt([['', L('كل الأنواع', 'All types')], ...Object.entries(INV_T).map(([k, v]) => [k, L(...v)]), ['mix', L('مجمّعة (قديمة)', 'Combined (old)')]], ft)}</select><select data-chg="invL" style="max-width:240px"><option value="">${L('كل المستأجرين', 'All tenants')}</option>${opt(list('leases').map(l => [l.id, l.tenant]), tn)}</select></div>`;
  const kp = `<div class="kpis">${Object.entries(INV_T).map(([k, v]) => { const a = all.filter(x => invType(x) === k); return kpi(L(...v), M(sum(a, x => x.total)), `${N(a.filter(x => x.status !== 'paid').length)} ${L('غير محصّلة', 'unpaid')} · ${M(sum(a.filter(x => x.status !== 'paid'), x => x.total))}`); }).join('')}</div>`;
  if (!vs.length) return bar + kp + empty(L('مفيش فواتير. أصدر فاتورة (إيجار / صيانة / مياه مبردة) من عقد الإيجار.', 'No invoices. Issue one from a lease.'));
  return bar + kp + table([{ h: L('الفترة', 'Period') }, { h: L('النوع', 'Type') }, { h: L('رقم', 'No.') }, { h: L('المستأجر', 'Tenant') }, { h: L('القيمة', 'Amount'), n: 1 }, { h: L('ق.م', 'VAT'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: 'ETA' }, { h: L('الحالة', 'Status') }, { h: '' }],
    vs.map(v => `<tr>${td(`<span class="num">${esc(v.period)}</span>`)}${td(`<span class="pill">${invLab(v)}</span>`)}${td(`<span class="num">${esc(v.doc || '')}</span>`)}${td(esc(get('leases', v.lease)?.tenant || ''))}${td(M((+v.rent || 0) + (+v.cam || 0) + (+v.util || 0)), 1)}${td(M(v.vat), 1)}${td(`<b>${M(v.total)}</b>`, 1)}${td(v.eta ? `<span class="pill ok num">${esc(String(v.eta).slice(0, 10))}</span>` : `<span class="pill warn">${L('لم يُرسل', 'Not sent')}</span>`)}${td(v.status === 'paid' ? `<span class="pill ok">${L('محصّلة', 'Paid')}</span>` : `<span class="pill ${v.due < TODAY ? 'bad' : 'warn'}">${v.due < TODAY ? L('متأخرة', 'Overdue') : L('مستحقة', 'Due')}</span>`)}
      ${td(`${v.status !== 'paid' ? `<button class="btn sm" data-act="collectInv" data-id="${esc(v.id)}" ${CAN.write ? '' : 'disabled'}>${L('تحصيل', 'Collect')}</button>` : invTxLink(v)} <button class="btn sm" data-act="etaInv" data-id="${esc(v.id)}" ${CAN.write ? '' : 'disabled'}>UUID</button>`)}</tr>`),
    `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td('')}${td(M(sum(vs, v => (+v.rent || 0) + (+v.cam || 0) + (+v.util || 0))), 1)}${td(M(sum(vs, v => v.vat)), 1)}${td(M(sum(vs, v => v.total)), 1)}${td('')}${td('')}${td('')}`, 'stack');
}; }
ACT.invF = el => { Q.invF = el.value; render(); }; ACT.invL = el => { Q.invL = el.value; render(); };
// the receipt carries the invoice type as its sub-item
{ const base = save; save = async function (c, id, data, action) { if (c === 'txns' && data?.invoice && !data.sub && !S.txns?.[id]) { const v = get('invoices', data.invoice); if (v?.type) data = { ...data, sub: L(...INV_T[v.type]) }; } return base(c, id, data, action); }; }
// lease: chilled-water rate
{ const base = ACT.editLease; ACT.editLease = el => { base(el); const l = get('leases', el.dataset?.id) || {}, m = dlg()?.querySelector('[name=meter]')?.closest('label'); m?.insertAdjacentHTML('afterend', fld('chw', L('سعر وحدة المياه المبردة', 'Chilled-water rate per unit'), l.chw ?? '', 'number')); }; }
