'use strict';
/* ================= CONSTRUCTION ================= */
VIEWS.construction = {
  t: ['<b>المقاولات</b> والمستخلصات', '<b>Construction</b> & certificates'],
  render() {
    const t = curTab('construction', 'vendors');
    return tabs('construction', [['vendors', L('كشف حساب الموردين والمقاولين', 'Vendor statements')], ['certs', L('المستخلصات وأوامر الشراء', 'Certificates & POs')], ['phases', L('المراحل والبنود', 'Stages & items')], ['boq', L('المقايسة والانحرافات', 'BOQ & variance')]]) + this[t]();
  },
  phases() {
    const work = list('certs').filter(c => c.kind === 'cert' && c.st === 'approved'), pays = list('vpay');
    const pids = [...new Set([...work, ...pays].map(x => x.pid))].sort(); if (!pids.length) return empty(L('مفيش دفتر مصروفات إنشائية لسه — استورده من «المشروعات ← استيراد مشروع من Excel».', 'No construction ledger yet — import it from “Projects → Import project from Excel”.'));
    const size = p => sum(work.filter(c => c.pid === p), c => c.gross); pids.sort((a, b) => size(b) - size(a));
    const pid = pids.includes(Q.consP) ? Q.consP : (Q.consP = pids[0]);
    const W = work.filter(c => c.pid === pid), PY = pays.filter(p => p.pid === pid);
    const txPaid = PY.length ? [] : list('txns').filter(t => t.pid === pid && t.cat === 'construction' && t.dir === 'out');
    const proj = get('projects', pid) || {}, bud = proj.cbud || {}, hasB = k => Object.values(bud[k] || {}).some(v => +v);
    const grp = (k, label) => { const m = {}; W.forEach(c => { const g = c[k] || L('غير مصنف', 'Unclassified'); (m[g] = m[g] || { w: 0, p: 0, n: 0 }).w += c.gross; m[g].n++; }); [...PY, ...txPaid.map(t => ({ ...t, cat: t.sub }))].forEach(p => { const g = p[k] || L('غير مصنف', 'Unclassified'); (m[g] = m[g] || { w: 0, p: 0, n: 0 }).p += +p.amount || 0; });
      Object.keys(bud[k] || {}).forEach(g => { if (+bud[k][g] && !m[g]) m[g] = { w: 0, p: 0, n: 0 }; });
      const rows = Object.entries(m).sort((a, b) => b[1].w - a[1].w), B = hasB(k), b = g => +(bud[k] || {})[g] || 0;
      return `<div class="card"><h2>${label}</h2>${table([{ h: label }, { h: L('قيمة الأعمال', 'Work value'), n: 1 }, { h: L('المدفوع', 'Paid'), n: 1 }, { h: L('المتبقي للمورد', 'Owed'), n: 1 }, ...(B ? [{ h: L('الموازنة', 'Budget'), n: 1 }, { h: L('المتبقي من الموازنة', 'Budget left'), n: 1 }] : [])],
        rows.map(([g, x]) => { const over = B && b(g) && x.w > b(g); return `<tr${over ? ' class="over"' : ''}>${td(esc(g) + (over ? ` <span class="pill bad">${L('تجاوز', 'Over')} ${P((x.w / b(g) - 1) * 100)}</span>` : ''))}${td(M(x.w), 1)}${td(M(x.p), 1)}${td(`<b class="${x.w - x.p > 0 ? 'warn' : ''}">${M(x.w - x.p)}</b>`, 1)}${B ? td(b(g) ? M(b(g)) : '—', 1) + td(b(g) ? `<b class="${over ? 'bad' : 'ok'}">${N(b(g) - x.w)}</b>` : '', 1) : ''}</tr>`; }),
        `${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td(`<b>${M(sum(rows, r => r[1].w))}</b>`, 1)}${td(`<b>${M(sum(rows, r => r[1].p))}</b>`, 1)}${td(`<b>${M(sum(rows, r => r[1].w - r[1].p))}</b>`, 1)}${B ? td(`<b>${M(sum(rows, r => b(r[0])))}</b>`, 1) + td(`<b>${N(sum(rows, r => b(r[0]) ? b(r[0]) - r[1].w : 0))}</b>`, 1) : ''}`)}</div>`; };
    const overs = ['stage', 'cat'].flatMap(k => Object.entries(bud[k] || {}).filter(([g, v]) => +v && sum(W.filter(c => (c[k] || L('غير مصنف', 'Unclassified')) === g), c => c.gross) > +v).map(([g, v]) => ({ g, v: +v, w: sum(W.filter(c => (c[k] || L('غير مصنف', 'Unclassified')) === g), c => c.gross) })));
    const tw = sum(W, c => c.gross), tp = sum(PY, p => p.amount) + sum(txPaid, t => t.amount);
    const vend = {}; W.forEach(c => { (vend[c.vendor] = vend[c.vendor] || { w: 0, p: 0 }).w += c.gross; }); [...PY, ...txPaid].forEach(p => { if (p.vendor) (vend[p.vendor] = vend[p.vendor] || { w: 0, p: 0 }).p += +p.amount || 0; });
    const top = Object.entries(vend).sort((a, b) => b[1].w - a[1].w).slice(0, 12);
    return `<div class="bar"><label class="f" style="max-width:320px">${L('المشروع', 'Project')}<select data-chg="consP">${opt(pids.map(p => [p, `${p} — ${get('projects', p)?.name || p}`]), pid)}</select></label><span class="grow"></span>${wbtn('editCbud', L('الموازنة التقديرية للمراحل والبنود', 'Stage & item budget'), `data-id="${esc(pid)}"`, '')}</div>
    ${overs.map(o => `<div class="alert"><b>${L('تجاوز الموازنة', 'Budget overrun')}:</b> ${esc(o.g)} — ${L('المنفذ', 'executed')} ${N(o.w)} ${L('مقابل موازنة', 'vs budget')} ${N(o.v)} (+${P((o.w / o.v - 1) * 100)})</div>`).join('')}
    <div class="kpis">${kpi(L('قيمة الأعمال المنفذة', 'Work executed'), M(tw), `${N(W.length)} ${L('بند', 'lines')}`, 1)}${kpi(L('المدفوع للموردين', 'Paid to vendors'), M(tp), `${tw ? Math.round(tp / tw * 100) : 0}%`)}${kpi(L('المتبقي للموردين', 'Owed to vendors'), M(tw - tp))}${kpi(L('عدد الموردين', 'Vendors'), N(Object.keys(vend).length))}</div>
    <div class="grid2">${grp('stage', L('المرحلة', 'Stage'))}${grp('cat', L('النوع', 'Category'))}</div>
    <div class="card"><h2>${L('أكبر الموردين والمقاولين في المشروع', 'Top vendors & contractors on the project')}</h2>${bars(top.map(([id, x]) => ({ label: esc(get('vendors', id)?.name || id), right: `${M(x.w)} · ${L('مدفوع', 'paid')} ${M(x.p)}`, a: x.w, b: x.p })))}</div>`;
  },
  vendors() {
    const vs = list('vendors').map(v => ({ v, s: vendorStats(v) })).sort((a, b) => b.s.gross - a.s.gross);
    const tot = k => sum(vs, x => x.s[k]);
    const stt = n => n < 0 ? `<span class="bad">${L('مستحق للمورد (دائن)', 'Owed to vendor (credit)')}</span>` : n > 0 ? `<span class="warn">${L('دفعات مقدمة مستحقة لنا عند المورد', 'Advance held by the vendor')}</span>` : `<span class="ok">${L('خالص', 'Settled')}</span>`;
    return `<div class="kpis">${kpi(L('إجمالي الأعمال المنفذة', 'Total work done'), M(tot('gross')))}${kpi(L('المدفوع فعلياً', 'Paid'), M(tot('paid')))}${kpi(L('صافي التزامات الموردين', 'Net vendor position'), M(-tot('net')), L('موجب = مستحق للموردين · سالب = دفعات مقدمة لدى الموردين', 'Positive = owed to vendors · negative = advances held by vendors'), true)}${kpi(L('محتجزات ضمان أعمال (لم ترد)', 'Retention not yet released'), M(sum(retRows(), r => r.rest)), L('إجمالي المحتجز', 'Total held') + ' ' + N(tot('ret')))}</div>
    <div class="bar"><span class="grow"></span>${impBtn('vendors')}${wbtn('editVendor', L('+ مورد / مقاول', '+ Vendor'), '', '')}${wbtn('payVendor', L('صرف دفعة', 'Pay vendor'))}</div>
    ${vs.length ? table([{ h: L('المورد / المقاول', 'Vendor') }, { h: L('النوع', 'Type') }, { h: L('الكمية', 'Qty'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: L('المدفوع', 'Paid'), n: 1 }, { h: L('مستحق للمورد (+) / مقدم لدى المورد (−)', 'Owed (+) / advance (−)'), n: 1 }, { h: L('الموقف المحاسبي', 'Position') }],
      vs.map(({ v, s }) => `<tr class="click" data-act="editVendor" data-id="${esc(v.id)}">${td(`<b>${esc(v.name)}</b>`)}${td(lab(VEND_T, v.type))}${td(s.qty ? M(s.qty) : '', 1)}${td(M(s.gross), 1)}${td(M(s.paid), 1)}${td(`<span class="num ${s.net < 0 ? 'bad' : ''}">${N(-s.net)}</span>`, 1)}${td(stt(s.net) + ` <button class="btn sm" data-act="vendorStmt" data-id="${esc(v.id)}">${L('كشف تفصيلي', 'Statement')}</button>`)}</tr>`),
      `${td('Grand Total')}${td('')}${td(M(tot('qty')), 1)}${td(M(tot('gross')), 1)}${td(M(tot('paid')), 1)}${td(M(-tot('net')), 1)}${td('')}`, 'stack') : empty(L('لا يوجد موردين', 'No vendors yet'))}
    ${(rr => rr.length ? `<div class="card" style="margin-top:14px"><h2>${L('المحتجزات (تأمين ضمان أعمال)', 'Retention held')}</h2><p class="sub">${L('بتترد للمقاول بعد الاستلام النهائي ومرور فترة الضمان.', 'Released to the contractor after final handover and the warranty period.')}</p>
      ${table([{ h: L('المقاول', 'Contractor') }, { h: L('المشروع', 'Project') }, { h: L('آخر مستخلص', 'Last certificate') }, { h: L('المحتجز', 'Held'), n: 1 }, { h: L('اترد', 'Released'), n: 1 }, { h: L('الباقي', 'Left'), n: 1 }, { h: '' }],
        rr.map(r => `<tr>${td(`<b>${esc(get('vendors', r.vendor)?.name || '')}</b>`)}${td(esc(r.pid))}${td(r.last ? D(r.last) : '')}${td(M(r.held), 1)}${td(M(r.rel) + (r.pend ? ` <span class="note">(${L('بانتظار الاعتماد', 'pending')} ${N(r.pend)})</span>` : ''), 1)}${td(`<b>${M(r.rest)}</b>`, 1)}${td(r.rest > 0 ? `<button class="btn sm pri" data-act="payRet" data-v="${esc(r.vendor)}" data-p="${esc(r.pid)}" ${CAN.write ? '' : 'disabled'}>${L('رد المحتجز', 'Release')}</button>` : `<span class="pill ok">${L('اترد بالكامل', 'Released')}</span>`)}</tr>`), '', 'stack')}</div>` : '')(retRows())}
    <p class="note" style="margin-top:8px">${L('الأرصدة تبدأ برصيد افتتاحي من شيت المصروفات الإنشائية، وتُضاف إليها المستخلصات المعتمدة وسندات الصرف. الصافي = المدفوع + ضريبة المنبع المخصومة − الإجمالي.', 'Balances start from the construction-sheet opening balance, plus approved certificates and payment vouchers. Net = paid + withholding deducted − total.')}</p>`;
  },
  certs() {
    const cs = list('certs').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const STAGE = { po: [L('أمر شراء', 'PO'), 'mut'], grn: [L('تم الاستلام بالموقع', 'Received on site'), 'warn'], inv: [L('فاتورة المورد', 'Supplier invoice'), 'ok'] };
    return `<div class="bar"><span class="grow"></span>${wbtn('newPO', L('+ أمر شراء خامات', '+ Purchase order'), '', '')}${wbtn('newCert', L('+ مستخلص مقاول', '+ Contractor certificate'))}</div>
    ${cs.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('النوع', 'Type') }, { h: L('المورد', 'Vendor') }, { h: L('المشروع / البند', 'Project / item') }, { h: L('الإجمالي', 'Gross'), n: 1 }, { h: L('الاستقطاعات', 'Deductions'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }, { h: L('الحالة', 'Status') }, { h: L('أنشأه / آخر تعديل', 'Created / last edit') }, { h: '' }],
      cs.map(c => { const stg = c.kind === 'po' ? STAGE[c.stage || 'po'] : null; return `<tr>${td(D(c.date))}${td(c.kind === 'po' ? `<span class="pill ${stg[1]}">${stg[0]}</span>` : L('مستخلص', 'Certificate'))}${td(esc(get('vendors', c.vendor)?.name || ''))}${td(`${esc(c.pid)} · ${esc(get('boq', c.boq)?.item || c.desc || '')}`)}${td(M(c.gross), 1)}${td(M((c.advA || 0) + (c.retA || 0) + (c.whtA || 0)), 1)}${td(`<b>${M(c.net)}</b>`, 1)}${td(stPill(c.st) + (c.vo ? ` <span class="pill warn">VO</span>` : '') + ' ' + attBtn('certs', c, ''))}${td(typeof whoStamp === 'function' ? whoStamp(c) : '')}
        ${td(`${c.kind === 'po' && c.stage !== 'inv' ? `<button class="btn sm" data-act="poNext" data-id="${esc(c.id)}" ${CAN.write ? '' : 'disabled'}>${c.stage === 'grn' ? L('تسجيل الفاتورة', 'Record invoice') : L('محضر استلام', 'Receive')}</button>` : ''}
        ${c.st !== 'approved' && CAN.approve && (c.kind !== 'po' || c.stage === 'inv') ? `<button class="btn sm" data-act="approve" data-c="certs" data-id="${esc(c.id)}">${L('اعتماد', 'Approve')}</button>` : ''}
        ${c.st !== 'approved' && c.st !== 'cancelled' && CAN.approve ? `<button class="btn sm ghost" data-act="reject" data-c="certs" data-id="${esc(c.id)}">${L('رفض / إلغاء', 'Reject / cancel')}</button>` : ''}${c.st === 'approved' && (c.kind !== 'po' || c.stage === 'inv') ? (cp => `<span class="note">${L('اتصرف', 'paid')} ${N(cp.paid)} · ${L('باقي', 'left')} <b>${N(cp.rest)}</b></span>${cp.rows.length ? `<div class="cpays">${cp.rows.map(t => `<div${t.hid ? ` class="click" data-act="vpView" data-v="${esc(t.vendor)}" data-id="${esc(t.id)}"` : t.st ? ` class="click" data-act="viewTx" data-id="${esc(t.id)}"` : ''}>${D(t.date || t.due)} · <b>${N(t.part)}</b>${t.part < (+t.amount || 0) - 0.5 ? ` <span class="note">${L('من', 'of')} ${N(t.amount)}</span>` : ''} · ${lab(METHODS, t.method || (t.no ? 'cheque' : ''))}${t.chq || t.chequeNo || t.no ? ` ${L('رقم', 'no.')} ${esc(t.chq || t.chequeNo || t.no)}` : ''}${t.acc ? ` · ${esc(S.accounts?.[t.acc]?.name || t.accName || '')}` : ''} ${t.st ? (posted(t) ? `<span class="pill ok">${L('اتصرف', 'paid')}</span>` : `<span class="pill warn">${L('بانتظار الاعتماد', 'pending')}</span>`) : `<span class="pill warn">${L('شيك لم يُصرف', 'cheque not cashed')}</span>`}</div>`).join('')}</div>` : ''} ${cp.rest > 0 ? `<button class="btn sm pri" data-act="payCert" data-id="${esc(c.id)}" ${CAN.write ? '' : 'disabled'}>${cp.paid ? L('صرف الباقي', 'Pay the rest') : L('صرف', 'Pay')}</button> ` : `<span class="pill ok">${L('اتصرف بالكامل', 'Fully paid')}</span> `}`)(certPaid(c)) : ''}${c.st === 'approved' && typeof isGM === 'function' && isGM() ? `<button class="btn sm ghost" data-act="unapproveTx" data-c="certs" data-id="${esc(c.id)}">${L('إلغاء الاعتماد', 'Un-approve')}</button>` : ''}${c.st !== 'approved' && (ACCESS.base || CAN).owner ? ` <button class="btn sm ghost" data-act="del" data-c="certs" data-id="${esc(c.id)}">${L('حذف', 'Delete')}</button>` : ''}`)}</tr>`; }), '', 'stack')
      : empty(L('لا توجد مستخلصات أو أوامر شراء', 'No certificates or purchase orders'))}
    <p class="note" style="margin-top:8px">${L('دورة الخامات: أمر شراء ← محضر استلام بالموقع ← فاتورة المورد الضريبية ← اعتماد ← صرف. لا يُعتمد أمر شراء قبل الاستلام والفاتورة.', 'Materials cycle: PO → site receipt → tax invoice → approval → payment. A PO cannot be approved before receipt and invoice.')}</p>`;
  },
  boq() {
    const pid = Q.bpid && get('projects', Q.bpid) ? Q.bpid : list('projects')[0]?.id;
    const items = list('boq').filter(b => b.pid === pid);
    const rows = items.map(b => {
      const cs = list('certs').filter(c => c.st === 'approved' && (c.boq === b.id || (!c.boq && b.key && c.pid === b.pid && certKey(c) === b.key)));
      const qty = sum(cs, c => c.qty), act = sum(cs, c => c.gross), bud = (+b.qty || 0) * (+b.rate || 0);
      return { b, qty, act, bud, v: bud ? (act - bud) / bud * 100 : 0 };
    });
    const tb = sum(rows, r => r.bud), ta = sum(rows, r => r.act);
    const spentCons = sum(list('txns').filter(t => t.pid === pid && t.cat === 'construction' && t.dir === 'out'), egp);
    const p = get('projects', pid);
    return `<div class="bar"><select style="max-width:280px" data-chg="bpid">${projOpts(pid)}</select><span class="grow"></span>${impBtn('boq')}${wbtn('editBoq', L('+ بند مقايسة', '+ BOQ item'), `data-p="${esc(pid || '')}"`)}</div>
    <div class="kpis">${kpi(L('الموازنة التقديرية', 'Budget'), M(p?.budget || tb), p?.budget ? L('من بيانات المشروع', 'From the project') : L('مجموع المقايسة', 'Sum of BOQ'))}${kpi(L('المنفذ (مستخلصات معتمدة)', 'Certified to date'), M(ta))}${kpi(L('المصروف الإنشائي الفعلي', 'Actual construction cash'), M(spentCons))}
    ${kpi(L('الانحراف', 'Variance'), `<span class="${(p?.budget || tb) && spentCons > (p?.budget || tb) * 1.05 ? 'bad' : ''}">${(p?.budget || tb) ? P((Math.max(spentCons, ta) - (p?.budget || tb)) / (p?.budget || tb) * 100) : '—'}</span>`, L('إنذار عند تجاوز 5%', 'Alert above 5%'), true)}</div>
    ${rows.filter(r => r.v > 5).map(r => `<div class="alert">${L('تجاوز تكلفة', 'Cost overrun')}: ${esc(r.b.item)} ${P(r.v)}</div>`).join('')}
    ${rows.length ? table([{ h: L('الكود', 'Code') }, { h: L('البند', 'Item') }, { h: L('الفئة', 'Category') }, { h: L('الكمية المعتمدة', 'Approved qty'), n: 1 }, { h: L('المنفذ', 'Done'), n: 1 }, { h: L('الموازنة', 'Budget'), n: 1 }, { h: L('الفعلي', 'Actual'), n: 1 }, { h: L('الانحراف', 'Variance'), n: 1 }],
      rows.map(r => `<tr>${td(`<span class="num">${esc(r.b.code || '')}</span>`)}${td(esc(r.b.item))}${td(esc(r.b.cat || ''))}${td(`${M(r.b.qty)} ${esc(r.b.unit || '')}`, 1)}${td(`<span class="num ${r.qty > r.b.qty ? 'bad' : ''}">${N(r.qty)}</span>`, 1)}${td(M(r.bud), 1)}${td(M(r.act), 1)}${td(`<span class="num ${r.v > 5 ? 'bad' : r.v > 0 ? 'warn' : 'ok'}">${P(r.v)}</span>`, 1)}</tr>`),
      `${td('')}${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td('')}${td(M(tb), 1)}${td(M(ta), 1)}${td(tb ? `<span class="num">${P((ta - tb) / tb * 100)}</span>` : '', 1)}`, 'stack')
      : empty(L('لم تُدخل المقايسة التقديرية لهذا المشروع بعد. أدخل البنود (حفر، خرسانات، حديد وأسمنت، مصنعيات، عزل، كهرباء، تراخيص) بالكمية والفئة.', 'No BOQ for this project yet. Add items (excavation, concrete, steel & cement, labour, insulation, electrical, permits) with quantity and rate.'))}`;
  }
};
ACT.bpid = el => { Q.bpid = el.value; render(); };
ACT.editVendor = el => {
  const v = get('vendors', el.dataset.id) || { type: 'contractor' };
  modal(v.id ? esc(v.name) : L('مورد / مقاول جديد', 'New vendor'), `<div class="fg">
    ${fld('name', L('الاسم', 'Name'), v.name, 'text', 'req')}${fld('type', L('النوع', 'Type'), optMap(VEND_T, v.type), 'select')}${fld('tax', L('رقم التسجيل الضريبي', 'Tax registration no.'), v.tax)}${fld('pid', L('المشروع الأساسي', 'Main project'), projOpts(v.pid), 'select')}
    ${fld('og', L('رصيد افتتاحي: إجمالي الأعمال', 'Opening: total work'), v.og, 'number')}${fld('op', L('رصيد افتتاحي: المدفوع', 'Opening: paid'), v.op, 'number')}${fld('oq', L('رصيد افتتاحي: الكمية', 'Opening: quantity'), v.oq, 'number')}</div>`,
    `<button class="btn pri" data-ok ${CAN.write ? '' : 'disabled'}>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.name) return; if (await save('vendors', v.id || uid('v'), o)) dlg().close();
    });
};
const vendOpts = v => opt(list('vendors').sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(x => [x.id, x.name]), v);
function certCalc(o) {
  const gross = (+o.qty || 0) * (+o.rate || 0);
  const advA = gross * (+o.adv || 0) / 100, retA = gross * (+o.ret || 0) / 100, whtA = gross * (+o.wht || 0) / 100, vatA = gross * (+o.vat || 0) / 100;
  return { gross: Math.round(gross), advA: Math.round(advA), retA: Math.round(retA), whtA: Math.round(whtA), vatA: Math.round(vatA), net: Math.round(gross + vatA - advA - retA - whtA) };
}
ACT.newCert = () => {
  modal(L('مستخلص أعمال مقاول', 'Contractor certificate'), `<div class="fg">
    ${fld('vendor', L('المقاول', 'Contractor'), vendOpts(), 'select')}${fld('pid', L('المشروع', 'Project'), projOpts(), 'select')}
    ${fld('boq', L('بند المقايسة', 'BOQ item'), opt([['', L('— بدون بند —', '— none —')], ...list('boq').map(b => [b.id, `${b.pid} · ${b.item}`])]), 'select')}${fld('desc', L('وصف الأعمال', 'Work description'), '')}
    ${fld('qty', L('الكمية', 'Quantity'), '', 'number')}${fld('rate', L('الفئة', 'Rate'), '', 'number')}
    ${fld('adv', L('استقطاع دفعة مقدمة %', 'Advance recovery %'), 10, 'number')}${fld('ret', L('تأمين أعمال محجوز %', 'Retention %'), 5, 'number')}
    ${fld('wht', L('ضريبة خصم من المنبع %', 'Withholding tax %'), 1, 'number')}${fld('vat', L('ضريبة قيمة مضافة % (إن وجدت)', 'VAT % (if any)'), 0, 'number')}
    ${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('doc', L('رقم المستخلص', 'Certificate no.'), '', 'text', 'req')}</div>
    <div class="calc" id="cc" style="margin-top:12px"></div><div class="fg">${attFld('certs')}</div>`, `<button class="btn pri" data-ok>${L('حفظ كمسودة', 'Save as draft')}</button>`, f => {
      const show = () => { const c = certCalc(readForm(f)); f.querySelector('#cc').innerHTML = `<div><span>${L('إجمالي الأعمال المنفذة', 'Gross work')}</span><b class="num">${N(c.gross)}</b></div>${c.vatA ? `<div><span>${L('ق.م', 'VAT')}</span><b class="num">+${N(c.vatA)}</b></div>` : ''}<div><span>${L('(-) دفعة مقدمة', '(−) Advance')}</span><b class="num">(${N(c.advA)})</b></div><div><span>${L('(-) تأمين أعمال', '(−) Retention')}</span><b class="num">(${N(c.retA)})</b></div><div><span>${L('(-) ضريبة منبع', '(−) WHT')}</span><b class="num">(${N(c.whtA)})</b></div><div class="t"><span>${L('صافي المستحق للصرف', 'Net payable')}</span><b class="num">${N(c.net)}</b></div>`; return c; };
      f.addEventListener('input', show); show();
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!o.doc || !o.qty || !o.rate) return toast(L('الكمية والفئة ورقم المستخلص مطلوبين', 'Quantity, rate and certificate no. required'));
        let vo = false;
        if (o.boq) { const b = get('boq', o.boq); const done = sum(list('certs').filter(c => c.boq === o.boq), c => c.qty); if (done + o.qty > (+b.qty || 0)) { vo = true; toast(L('الكمية تتجاوز المقايسة: يحتاج أمر تغيير (VO) واعتماد مدير المشروعات', 'Quantity exceeds the BOQ: needs a variation order approved by the projects manager')); } }
        if (await save('certs', uid('r'), { kind: 'cert', vendor: o.vendor, pid: o.pid, boq: o.boq, desc: o.desc, qty: o.qty, rate: o.rate, adv: o.adv, ret: o.ret, wht: o.wht, vat: o.vat, date: o.date, doc: o.doc, vo, st: 'draft', ...certCalc(o) })) dlg().close();
      };
    });
};
ACT.newPO = () => modal(L('أمر شراء خامات', 'Purchase order'), `<div class="fg">${fld('vendor', L('المورد', 'Supplier'), vendOpts(), 'select')}${fld('pid', L('المشروع', 'Project'), projOpts(), 'select')}
  ${fld('desc', L('الخامة', 'Material'), '', 'text', 'req')}${fld('boq', L('بند المقايسة', 'BOQ item'), opt([['', '—'], ...list('boq').map(b => [b.id, `${b.pid} · ${b.item}`])]), 'select')}${fld('qty', L('الكمية', 'Qty'), '', 'number')}${fld('rate', L('سعر الوحدة', 'Unit price'), '', 'number')}
  ${fld('vat', L('ق.م %', 'VAT %'), 14, 'number')}${fld('wht', L('خصم منبع %', 'WHT %'), 1, 'number')}${fld('doc', L('رقم أمر الشراء', 'PO no.'), '', 'text', 'req')}${attFld('certs')}</div>`,
  `<button class="btn pri" data-ok>${L('إصدار', 'Issue')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const o = readForm(f); if (!o.doc || !o.desc) return toast(L('الخامة ورقم الأمر مطلوبين', 'Material and PO no. required'));
    if (await save('certs', uid('r'), { kind: 'po', stage: 'po', vendor: o.vendor, pid: o.pid, boq: o.boq, desc: o.desc, qty: o.qty, rate: o.rate, vat: o.vat, wht: o.wht, adv: 0, ret: 0, date: TODAY, doc: o.doc, st: 'draft', ...certCalc(o) })) dlg().close();
  });
ACT.poNext = el => {
  const c = get('certs', el.dataset.id), next = c.stage === 'grn' ? 'inv' : 'grn';
  modal(next === 'grn' ? L('محضر استلام خامات بالموقع', 'Site receipt') : L('فاتورة المورد الضريبية', 'Supplier tax invoice'), `<div class="fg">${fld('ref', next === 'grn' ? L('رقم إذن الإضافة', 'Receipt no.') : L('رقم الفاتورة', 'Invoice no.'), '', 'text', 'req')}${next === 'grn' ? fld('qty', L('الكمية المستلمة', 'Qty received'), c.qty, 'number') : ''}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.ref) return toast(L('رقم المستند مطلوب', 'Document no. required'));
      const { id, by: _b, at: _a, ...d } = c; const qty = next === 'grn' ? o.qty : d.qty;
      if (await save('certs', id, { ...d, stage: next, [next]: o.ref, qty, ...certCalc({ ...d, qty }) }, next)) dlg().close();
    });
};
ACT.editBoq = el => modal(L('بند مقايسة', 'BOQ item'), `<div class="fg">${fld('pid', L('المشروع', 'Project'), projOpts(el.dataset.p), 'select')}${fld('code', L('الكود', 'Code'), '')}${fld('item', L('البند', 'Item'), '', 'text', 'req')}
  ${fld('stage', L('الدور / العنصر', 'Floor / element'), plain(FLOORS), 'select')}${fld('cat', L('بند الأعمال', 'Work item'), opt([['', '— اختر —'], ...CONS_SUBS.map(s => [s, s])]), 'select')}${fld('unit', L('الوحدة', 'Unit'), 'م³')}${fld('qty', L('الكمية', 'Qty'), '', 'number')}${fld('rate', L('الفئة (سعر الوحدة)', 'Rate'), '', 'number')}</div>`,
  `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
    const o = readForm(f); if (!o.item) return; o.key = o.stage && o.cat ? `${o.stage} – ${o.cat}` : o.cat || ''; if (await save('boq', uid('b'), o)) dlg().close();
  });

/* ================= TREASURY ================= */
VIEWS.treasury = {
  t: ['<b>الخزينة</b> والبنوك', '<b>Treasury</b> & banks'],
  render() {
    const t = curTab('treasury', 'acc');
    return tabs('treasury', [['acc', L('الحسابات والأرصدة', 'Accounts')], ['tx', L('سندات القبض والصرف', 'Vouchers')], ['chq', L('حافظة الشيكات', 'Cheques')], ['day', L('الحركة اليومية', 'Daily report')]]) + this[t]();
  },
  acc() {
    const as = list('accounts');
    const ff = !window.ACCESS || ACCESS.fullFin();
    return `${ff ? '' : `<p class="note">${L('بتشوف الخزائن المخصصة ليك بس. باقي الخزائن والأرصدة للمدير المالي.', 'You see only the cash boxes assigned to you. Other balances are for the finance manager.')}</p>`}<div class="bar"><span class="grow"></span>${ff ? impBtn('accounts') + wbtn('editAcc', L('+ حساب / خزينة', '+ Account')) : ''}${wbtn('xferTx', L('تحويل بين الخزائن', 'Transfer between boxes'), '', '')}${ff ? wbtn('icoTx', L('تسوية بين الشركتين', 'Inter-company clearing'), '', '') : ''}</div>${ff ? (b => (b.p || b.c) ? `<div class="card"><h2>${L('جاري تسويات بين الشركتين', 'Inter-company clearing')}</h2><p>${b.c > 0 ? L(`كراون الداخلية مستحق عليها لمشاريع الشركاء ${N(b.c)}`, `Crown internal owes partner projects ${N(b.c)}`) : b.c < 0 ? L(`مشاريع الشركاء مستحق عليها لكراون الداخلية ${N(-b.c)}`, `Partner projects owe Crown internal ${N(-b.c)}`) : L('متسوية', 'Settled')}</p><p class="note">${L('دي فلوس اتحركت بين الشركتين وبتترد. مش إيراد ولا مصروف في أي شركة.', 'Money moved between the companies, to be settled. Not income or expense.')}</p></div>` : '')(icoBalance()) : ''}
    ${as.length ? table([{ h: L('الحساب', 'Account') }, { h: L('النوع', 'Type') }, { h: L('العملة', 'Currency') }, { h: L('الرصيد', 'Balance'), n: 1 }, { h: L('بالجنيه', 'In EGP'), n: 1 }, { h: '' }],
      as.map(a => { const b = accBal(a); return `<tr>${td(`<b>${esc(a.name)}</b><br><span class="note">${L(...COMPANIES[accCo(a)])}</span>`)}${td(lab(ACC_T, a.type))}${td(esc(a.cur || 'EGP'))}${td(`<span class="num ${b < 0 ? 'bad' : ''}">${N(b)}</span>`, 1)}${td(M(b * fx(a)), 1)}${td(`<button class="btn sm" data-act="editAcc" data-id="${esc(a.id)}" ${CAN.write ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button>`)}</tr>`; }),
      `${td(L('الإجمالي بالجنيه', 'Total in EGP'))}${td('')}${td('')}${td('')}${td(M(sum(as, a => accBal(a) * fx(a))), 1)}${td('')}`, 'stack') : empty(L('لا توجد حسابات', 'No accounts'))}`;
  },
  tx() {
    const f = Q.tf || {};
    let ts = list('txns').sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''));
    if (f.pid) ts = ts.filter(t => t.pid === f.pid); if (f.cat) ts = ts.filter(t => t.cat === f.cat); if (f.st) ts = ts.filter(t => (t.st || 'draft') === f.st);
    const shown = ts.slice(0, 300);
    return `<div class="bar"><select style="max-width:200px" data-chg="tfPid"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(f.pid)}</select>
      <select style="max-width:200px" data-chg="tfCat"><option value="">${L('كل البنود', 'All items')}</option>${optMap(Object.fromEntries(Object.entries(CATS).map(([k, v]) => [k, v])), f.cat)}</select>
      <select style="max-width:160px" data-chg="tfSt"><option value="">${L('كل الحالات', 'Any status')}</option>${opt([['draft', L('بانتظار المدير المالي', 'Awaiting finance')], ['pending_pm', L('بانتظار مدير المشروع', 'Awaiting PM')], ['approved', L('معتمد', 'Approved')], ['rejected', L('مرفوض', 'Rejected')]], f.st)}</select><span class="grow"></span>
      ${(n => n ? `<button class="btn ghost" data-act="delRejected">${L('حذف سنداتي المرفوضة', 'Delete my rejected')} (${N(n)})</button>` : '')(list('txns').filter(t => t.st === 'rejected' && !(t.unap || []).length && !t.imp && (t.cby || t.by) === ME.id).length)}${wbtn('bulkLP', L('إدخال جماعي (أرض وشركاء)', 'Bulk land & partners'), '', '')}${wbtn('landTx', L('ثمن أرض', 'Land price'), '', '')}${wbtn('partnerTx', L('مسحوبات / إيداع شريك', 'Partner draw / deposit'), '', '')}${impBtn('txns')}${wbtn('newTx', L('سند صرف', 'Payment voucher'), 'data-d="out"', '')}${wbtn('newTx', L('سند قبض', 'Receipt voucher'), 'data-d="in"')}</div>
    ${shown.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('المستند', 'Doc') }, { h: L('البند', 'Item') }, { h: L('المشروع', 'Project') }, { h: L('الطرف', 'Party') }, { h: L('الحساب', 'Account') }, { h: L('قبض', 'In'), n: 1 }, { h: L('صرف', 'Out'), n: 1 }, { h: L('الحالة', 'Status') }, { h: L('أنشأها / آخر تعديل', 'Created / last edit') }, { h: '' }],
      shown.map(t => `<tr>${td(D(t.date))}${td(`<span class="num">${esc(t.sn || t.doc || '')}</span>`)}${td(cat(t.cat) + (t.sub ? ` <span class="note">· ${esc(t.sub)}</span>` : '') + (t.mat ? ` <span class="note">· ${esc(t.mat)}${t.qty ? ` ${N(t.qty)} ${esc(t.uom || '')}` : ''}</span>` : ''))}${td(esc(t.pid || ''))}${td(esc(t.party || ''))}${td(esc(get('accounts', t.acc)?.name || ''))}${td(t.dir === 'in' ? M(t.amount) : '', 1)}${td(t.dir === 'out' ? M(t.amount) : '', 1)}${td(stPill(t.st, t) + (t.revBy ? ` <span class="pill mut">${L('اتعكس', 'Reversed')}</span>` : '') + (t.rev ? ` <span class="pill mut">${L('قيد عكسي', 'Reversal')}</span>` : ''))}
      ${td(typeof whoStamp === 'function' ? whoStamp(t) : uname(t.cby || t.by))}
      ${td(`${['fin', 'pm'].includes(stage(t)) && !t.imp ? `<button class="btn sm" data-act="approve" data-c="txns" data-id="${esc(t.id)}">${L('اعتماد', 'Approve')}</button>` : ''}${posted(t) && !t.revBy && !t.rev ? `<button class="btn sm ghost" data-act="reverseTx" data-id="${esc(t.id)}">${L('قيد عكسي', 'Reverse')}</button>` : ''} ${typeof canEditTx === 'function' && canEditTx(t) ? `<button class="btn sm pri" data-act="editTx" data-id="${esc(t.id)}">${L('تعديل', 'Edit')}</button> ` : ''}<button class="btn sm" data-act="viewTx" data-id="${esc(t.id)}">${L('عرض', 'View')}</button>${attList(t).length ? ' ' + attBtn('txns', t, '') : ''} <button class="btn sm ghost" data-act="printTx" data-id="${esc(t.id)}">PDF</button>${posted(t) && !t.imp && typeof isGM === 'function' && isGM() ? ` <button class="btn sm ghost" data-act="unapproveTx" data-id="${esc(t.id)}">${L('إلغاء الاعتماد', 'Un-approve')}</button>` : ''}${!posted(t) && !t.imp && (t.st === 'rejected' ? (t.cby || t.by) === ME.id : isMgr()) ? ` <button class="btn sm ghost" data-act="del" data-c="txns" data-id="${esc(t.id)}">${L('حذف', 'Delete')}</button>` : ''}`)}</tr>`),
      `${td(`${L('الإجمالي', 'Total')}<br><span class="sub">${L('الصافي (قبض − صرف)', 'Net (in − out)')}: <b class="num ${sum(ts, t => (t.dir === 'in' ? 1 : -1) * t.amount) < 0 ? 'bad' : 'br'}">${N(sum(ts, t => (t.dir === 'in' ? 1 : -1) * t.amount))}</b></span>`)}${td('')}${td('')}${td('')}${td('')}${td('')}${td(M(sum(ts.filter(t => t.dir === 'in'), t => t.amount)), 1)}${td(M(sum(ts.filter(t => t.dir === 'out'), t => t.amount)), 1)}${td('')}${td('')}${td('')}`, 'stack') : empty(L('لا توجد سندات', 'No vouchers'))}
    ${ts.length > 300 ? `<p class="note">${L('يُعرض أحدث 300 سند؛ استخدم الفلاتر.', 'Showing the latest 300; use the filters.')}</p>` : ''}`;
  },
  day() {
    const from = Q.dFrom || TODAY.slice(0, 8) + '01', to = Q.dTo || TODAY;
    const rows = list('accounts').map(a => {
      const tx = list('txns').filter(t => t.acc === a.id);
      const before = (+a.opening || 0) + sum(tx.filter(t => t.date < from), t => (t.dir === 'in' ? 1 : -1) * t.amount);
      const inn = sum(tx.filter(t => t.date >= from && t.date <= to && t.dir === 'in'), t => t.amount), out = sum(tx.filter(t => t.date >= from && t.date <= to && t.dir === 'out'), t => t.amount);
      return { a, before, inn, out, end: before + inn - out };
    });
    return `<div class="bar"><label class="f" style="max-width:180px">${L('من', 'From')}<input type="date" value="${from}" data-chg="dFrom"></label><label class="f" style="max-width:180px">${L('إلى', 'To')}<input type="date" value="${to}" data-chg="dTo"></label></div>
    <p class="sub">${L('رصيد أول المدة + التحصيلات − المصروفات = رصيد آخر المدة. يُطابق مع كشف البنك والجرد النقدي.', 'Opening + receipts − payments = closing. Reconcile with the bank statement and cash count.')}</p>
    ${table([{ h: L('الحساب', 'Account') }, { h: L('رصيد أول المدة', 'Opening'), n: 1 }, { h: L('التحصيلات', 'Receipts'), n: 1 }, { h: L('المصروفات', 'Payments'), n: 1 }, { h: L('رصيد آخر المدة', 'Closing'), n: 1 }],
      rows.map(r => `<tr>${td(`<b>${esc(r.a.name)}</b> <span class="note">${esc(r.a.cur || 'EGP')}</span>`)}${td(M(r.before), 1)}${td(M(r.inn), 1)}${td(M(r.out), 1)}${td(`<b>${M(r.end)}</b>`, 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td(M(sum(rows, r => r.before * fx(r.a))), 1)}${td(M(sum(rows, r => r.inn * fx(r.a))), 1)}${td(M(sum(rows, r => r.out * fx(r.a))), 1)}${td(M(sum(rows, r => r.end * fx(r.a))), 1)}`, 'stack') || empty(L('لا توجد حسابات', 'No accounts'))}`;
  }
};
ACT.tfPid = el => { Q.tf = { ...(Q.tf || {}), pid: el.value }; render(); };
ACT.tfCat = el => { Q.tf = { ...(Q.tf || {}), cat: el.value }; render(); };
ACT.tfSt = el => { Q.tf = { ...(Q.tf || {}), st: el.value }; render(); };
ACT.dFrom = el => { Q.dFrom = el.value; render(); };
ACT.dTo = el => { Q.dTo = el.value; render(); };
// deleting a voucher: managers only, and only while it has not moved any money (not approved)
const isMgr = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner) return true; const r = window.ACCESS && ACCESS.on() ? ACCESS.me()?.role : null; return ['fin', 'mgmt'].includes(r); };
ACT.delRejected = async () => {
  const R = list('txns').filter(t => t.st === 'rejected' && !(t.unap || []).length && !t.imp && (t.cby || t.by) === ME.id);
  if (!R.length) return toast(L('مفيش سندات مرفوضة', 'No rejected vouchers'));
  if (!(await askYesNo(L(`حذف ${R.length} سند مرفوض من سنداتك بإجمالي ${N(sum(R, t => t.amount))}؟ اتأكد إن مفيش نقدية خرجت فعلاً على أي واحد منهم. هيتسجلوا في سجل التدقيق.`, `Delete ${R.length} rejected vouchers?`)))) return;
  S.__bulk = 1; let n = 0; try { for (const t of R) if (await remove('txns', t.id)) n++; } finally { S.__bulk = 0; } render(); toast(L(`اتمسح ${n} سند مرفوض ✓`, `${n} deleted ✓`));
};
ACT.del = el => (el.dataset.c === 'txns' && get('txns', el.dataset.id)?.st === 'rejected' && !CAN.owner && (get('txns', el.dataset.id)?.cby || get('txns', el.dataset.id)?.by) !== ME.id) ? toast(L('السند المرفوض بيمسحه اللي عمله أو المالك بس — عشان هو اللي يعرف لو هيعمل سند بداله أو لو فيه نقدية خرجت فعلاً', 'Only the voucher’s creator can delete a rejected voucher')) : (el.dataset.c === 'txns' && (!(isMgr() || get('txns', el.dataset.id)?.st === 'rejected') || posted(get('txns', el.dataset.id) || {}) || get('txns', el.dataset.id)?.imp)) ? toast(L('حذف السندات للمدير بس، وقبل ما يتعتمد ويتصرف', 'Only a manager can delete, and only before approval')) : modal(L('تأكيد الحذف', 'Confirm delete'), `<p>${get(el.dataset.c, el.dataset.id)?.st === 'rejected' ? L('السند مرفوض ومتسجلش في الأرصدة. لو النقدية خرجت فعلاً، ماتمسحوش — عدّله وابعته تاني. لو هتمسحه هيتمسح نهائياً ويتسجل في سجل التدقيق.', 'Rejected voucher: deleted for good and logged.') : L('سيتم حذف المسودة نهائياً ويُسجّل ذلك في سجل التدقيق.', 'The draft will be deleted and the action logged in the audit trail.')}</p>`, `<button class="btn pri" data-ok>${L('حذف', 'Delete')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => { const pr = el.dataset.c === 'txns' && get('txns', el.dataset.id)?.pair; await remove(el.dataset.c, el.dataset.id); if (pr && S.txns?.[pr] && !posted(S.txns[pr])) await remove('txns', pr); dlg().close(); });
/* transfer between cash boxes: two linked vouchers, nothing moves until the finance manager approves */
ACT.xferTx = async () => {
  const mine = list('accounts'), all = Object.entries(S.accounts || {}).map(([id, a]) => ({ id, ...a }));
  // على الدومين الموظف مش بيشوف غير خزاينه — أسماء باقي الخزائن بتيجي من السيرفر (اسم وعملة بس، من غير أرصدة) عشان يقدر يحوّل لها
  if (window.DOMAIN && window.SB) { try { const { data } = await SB.rpc('acc_names'); const have = new Set(all.map(a => a.id)); (data || []).forEach(a => { if (a?.id && !have.has(a.id)) all.push({ id: a.id, name: a.name || a.id, type: a.type, cur: a.cur || 'EGP', co: a.co, ext: 1 }); }); } catch (e) {} }
  if (!mine.length) return toast(L('مفيش خزينة مخصصة ليك — كلّم المدير المالي', 'No cash box is assigned to you'));
  modal(L('تحويل بين الخزائن', 'Transfer between cash boxes'), `<p class="sub">${L('التحويل بيروح للمدير المالي يعتمده الأول. الفلوس مش بتخرج من الخزينة ولا بتدخل التانية غير بعد الاعتماد.', 'The transfer goes to the finance manager first. Nothing leaves or enters either box until it is approved.')}</p><div class="fg">
    ${fld('from', L('من خزينة', 'From'), opt(mine.map(a => [a.id, `${a.name} — ${L('الرصيد', 'balance')} ${N(accBal(a))}${typeof accPend === 'function' && accPend(a.id) ? ` · ${L('المتاح', 'available')} ${N(accAvail(a))}` : ''} ${a.cur || 'EGP'}`])), 'select')}
    ${fld('to', L('إلى خزينة', 'To'), opt([['', L('— اختر —', '— choose —')], ...all.map(a => [a.id, `${a.name} (${a.cur || 'EGP'})`])]), 'select')}
    ${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${snFld('out')}
    ${fld('note', L('السبب / البيان', 'Reason'), '', 'textarea')}</div>`,
    `<button class="btn pri" data-ok>${L('إرسال للاعتماد', 'Send for approval')}</button>`, f => f.querySelector('[data-ok]').onclick = async e => {
      const o = readForm(f), A = get('accounts', o.from), B = S.accounts?.[o.to] || all.find(a => a.id === o.to);
      if (!A || !B) return toast(L('اختار الخزينتين', 'Choose both boxes'));
      if (o.from === o.to) return toast(L('مينفعش تحوّل لنفس الخزينة', 'Choose a different box'));
      if (!(o.amount > 0)) return toast(L('المبلغ مطلوب', 'Amount required'));
      if ((A.cur || 'EGP') !== (B.cur || 'EGP')) return toast(L('الخزينتين بعملتين مختلفتين — سجّلها سند صرف وسند قبض', 'Different currencies — use a payment and a receipt voucher'));
      if (o.amount > (typeof accAvail === 'function' ? accAvail(A) : accBal(A)) + 0.5) return toast(L(typeof accPend === 'function' && accPend(A.id) ? `المبلغ أكبر من المتاح في الخزينة (${N(accAvail(A))} بعد خصم المعلّق ${N(accPend(A.id))})` : 'المبلغ أكبر من الرصيد المعتمد في الخزينة', 'More than the available balance of the box'));
      e.target.disabled = true;
      const a = uid('t'), b = uid('t'), base = { date: o.date, cat: 'xfer', amount: o.amount, method: 'transfer', st: 'draft', note: o.note || '' };
      if (await save('txns', a, { ...base, dir: 'out', acc: A.id, party: B.name, sub: L('تحويل إلى ', 'Transfer to ') + B.name, pair: b }) &&
          await save('txns', b, { ...base, dir: 'in', acc: o.to, party: A.name, sub: L('تحويل من ', 'Transfer from ') + A.name, pair: a })) { dlg().close(); toast(L('التحويل اتبعت للمدير المالي يعتمده', 'Sent to the finance manager for approval')); }
      else e.target.disabled = false;
    });
};
ACT.editAcc = el => {
  if (window.ACCESS && !ACCESS.fullFin()) return toast(L('الخزائن يضيفها ويعدّلها المدير المالي', 'Only the finance manager manages accounts'));
  const a = get('accounts', el.dataset.id) || { type: 'bank', cur: 'EGP', rate: 1 };
  modal(a.id ? L('تعديل حساب', 'Edit account') : L('حساب جديد', 'New account'), `<div class="fg">${fld('name', L('الاسم', 'Name'), a.name, 'text', 'req')}${fld('type', L('النوع', 'Type'), optMap(ACC_T, a.type), 'select')}
    ${fld('co', L('الشركة', 'Company'), optMap(COMPANIES, a.co || (curCo() === 'c' ? 'c' : 'p')), 'select')}${fld('cur', L('العملة', 'Currency'), opt([['EGP', 'EGP'], ['USD', 'USD'], ['AED', 'AED']], a.cur), 'select')}${fld('rate', L('سعر الصرف للجنيه', 'Rate to EGP'), a.rate, 'number')}${fld('opening', L('رصيد افتتاحي', 'Opening balance'), a.opening, 'number')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => { const o = readForm(f); if (!o.name) return; if (await save('accounts', a.id || uid('acc'), o)) dlg().close(); });
};
ACT.chqMove = async el => {
  const q = get('cheques', el.dataset.id), s = el.dataset.s;
  const { id, by: _b, at: _a, ...d } = q;
  if (!(await save('cheques', id, { ...d, status: s }, 'cheque-' + s))) return;
  if (q.dir === 'in' && q.contract) {
    const c = get('contracts', q.contract); if (c) {
      const inst = c.inst.map(x => ({ ...x })); const k = inst.findIndex(x => x.chq === q.id);
      if (k >= 0) { if (s === 'collected') { inst[k].s = 'paid'; inst[k].pd = TODAY; } if (s === 'bounced') { inst[k].s = 'due'; delete inst[k].chq; } }
      const { id: ci, by: _c, at: _e, ...cd } = c; await save('contracts', ci, { ...cd, inst }, 'cheque-' + s);
    }
  }
  if (s === 'collected') await save('txns', uid('t'), { date: TODAY, dir: 'in', cat: 'sales', amount: q.amount, acc: q.acc, pid: q.pid, party: q.party, method: 'cheque', chequeNo: q.no, doc: q.doc || q.no, st: 'draft', contract: q.contract, inst: q.inst });
  if (s === 'cashed' && q.split?.length) { const grp = uid('g'); let i0 = 0; for (const l of q.split) await save('txns', uid('t'), { date: TODAY, dir: 'out', cat: 'construction', sub: l.sub, stage: l.stage || '', note: q.note || '', amount: l.amount, acc: q.acc, pid: l.pid, party: q.party, vendor: q.vendor, method: 'cheque', chequeNo: q.no, doc: l.doc || q.doc || q.no, st: 'draft', grp, note: L(`جزء من شيك ${q.no || ''} بقيمة ${N(q.amount)} على ${q.split.length} مشروعات`, `Part of cheque ${q.no || ''}`), att: q.att || [] }, i0++ ? 'split' : 'cheque-cashed'); return; }
  if (s === 'cashed') await save('txns', uid('t'), { ...(q.onacc ? { onacc: 1, note: q.note || '' } : {}), date: TODAY, dir: 'out', cat: 'construction', sub: q.sub, amount: q.amount, acc: q.acc, pid: q.pid, party: q.party, vendor: q.vendor, cert: q.cert || '', rel: q.rel || '', stage: q.stage, mat: q.mat, method: 'cheque', chequeNo: q.no, doc: q.doc || q.no, st: 'draft' });
};

/* ================= OBLIGATIONS ================= */
VIEWS.liabs = {
  t: ['<b>المديونيات</b> والقروض', '<b>Obligations</b> & loans'],
  render() {
    const items = liabItems().sort((a, b) => a.s.d.localeCompare(b.s.d));
    const open = items.filter(x => !x.s.paid);
    const ls = list('liabs');
    return `<div class="kpis">${kpi(L('إجمالي الالتزامات القائمة', 'Open obligations'), M(sum(open, x => x.amt)), '', true)}${kpi(L('متأخر', 'Overdue'), `<span class="bad">${N(sum(open.filter(x => x.s.d < TODAY), x => x.amt))}</span>`)}${kpi(L('خلال 30 يوم', 'Next 30 days'), M(sum(open.filter(x => x.s.d >= TODAY && x.s.d <= addD(TODAY, 30)), x => x.amt)))}${kpi(L('فوائد متبقية', 'Interest remaining'), M(sum(open, x => +x.s.i || 0)))}</div>
    <div class="bar"><span class="grow"></span>${impBtn('liabs')}${wbtn('editLiab', L('+ التزام', '+ Obligation'))}</div>
    ${ls.length ? ls.map(l => { const sc = (l.sched || []); const rem = sum(sc.filter(s => !s.paid), s => (+s.p || 0) + (+s.i || 0));
      return `<div class="card"><div class="bar"><h2 class="grow">${esc(l.creditor)} <small>${lab(LIAB_T, l.type)}${l.pid ? ' · ' + esc(l.pid) : ''}${l.party ? ' · ' + esc(l.party) : ''}</small></h2><span class="num br">${N(rem)}</span>
        ${wbtn('editLiab', L('تعديل', 'Edit'), `data-id="${esc(l.id)}"`, 'sm')}</div>
        ${table([{ h: L('رقم القسط', 'No.') }, { h: L('الاستحقاق', 'Due') }, { h: L('أصل الدين', 'Principal'), n: 1 }, { h: L('الفائدة', 'Interest'), n: 1 }, { h: L('الإجمالي', 'Total'), n: 1 }, { h: L('الرصيد المتبقي', 'Remaining'), n: 1 }, { h: L('الحالة', 'Status') }],
          sc.map((s, i) => { const restAfter = sum(sc.slice(i + 1), x => +x.p || 0) + (s.paid ? 0 : 0); const st = s.paid ? `<span class="pill ok">${L('مسدد', 'Paid')}</span>` : s.d < TODAY ? `<span class="pill bad">${L('متأخر', 'Overdue')}</span>` : s.d <= addD(TODAY, 14) ? `<span class="pill warn">${L('قريب', 'Due soon')}</span>` : `<span class="pill mut">${L('قائم', 'Open')}</span>`;
            return `<tr>${td(`<span class="num">${esc(s.n ?? i + 1)}</span>`)}${td(D(s.d))}${td(M(s.p), 1)}${td(M(s.i), 1)}${td(M((+s.p || 0) + (+s.i || 0)), 1)}${td(M(restAfter), 1)}${td(st + (!s.paid ? ` <button class="btn sm" data-act="payLiab" data-id="${esc(l.id)}" data-i="${i}" ${CAN.write ? '' : 'disabled'}>${L('سداد', 'Pay')}</button>` : ''))}</tr>`; }), '', 'stack')}
        ${l.note ? `<p class="note">${esc(l.note)}</p>` : ''}</div>`; }).join('') : empty(L('لا توجد التزامات', 'No obligations'))}`;
  }
};
ACT.editLiab = el => {
  const l = get('liabs', el.dataset.id) || { type: 'loan', sched: [] };
  modal(l.id ? L('تعديل التزام', 'Edit obligation') : L('التزام جديد', 'New obligation'), `<div class="fg">${fld('creditor', L('الجهة الدائنة', 'Creditor'), l.creditor, 'text', 'req')}${fld('type', L('النوع', 'Type'), optMap(LIAB_T, l.type), 'select')}${fld('pid', L('المشروع', 'Project'), `<option value="">—</option>${projOpts(l.pid)}`, 'select')}${fld('party', L('مرتبط بـ', 'Related to'), l.party)}
    ${l.id ? '' : `${fld('principal', L('أصل المبلغ', 'Principal'), '', 'number')}${fld('rate', L('الفائدة السنوية %', 'Annual interest %'), 0, 'number')}${fld('n', L('عدد الأقساط', 'Installments'), 12, 'number')}${fld('first', L('أول استحقاق', 'First due'), addM(TODAY, 1), 'date')}${fld('every', L('كل (شهور)', 'Every (months)'), 1, 'number')}`}
    ${fld('note', L('ملاحظات', 'Notes'), l.note, 'textarea')}</div><p class="note">${L('القسط بنظام القسط الثابت مع فصل الأصل عن الفائدة تلقائياً.', 'Fixed-payment schedule with principal and interest split automatically.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.creditor) return;
      let sched = l.sched || [];
      if (!l.id && o.principal) {
        const n = Math.max(1, o.n | 0), every = Math.max(1, o.every | 0), r = (+o.rate || 0) / 100 * every / 12;
        const pay = r ? o.principal * r / (1 - Math.pow(1 + r, -n)) : o.principal / n; let bal = o.principal; sched = [];
        for (let i = 0; i < n; i++) { const it = bal * r, pr = pay - it; bal -= pr; sched.push({ n: i + 1, d: addM(o.first, i * every), p: Math.round(pr), i: Math.round(it), paid: false }); }
      }
      if (await save('liabs', l.id || uid('d'), { creditor: o.creditor, type: o.type, pid: o.pid, party: o.party, note: o.note, sched })) dlg().close();
    });
};
ACT.payLiab = el => {
  const l = get('liabs', el.dataset.id), i = +el.dataset.i, s = l.sched[i];
  modal(L('سداد قسط', 'Pay installment'), `<p class="sub">${esc(l.creditor)} · ${D(s.d)} · ${M((+s.p || 0) + (+s.i || 0))}</p><div class="fg">${fld('amount', L('المبلغ المسدد', 'Amount paid'), (+s.p || 0) + (+s.i || 0), 'number')}${fld('acc', L('الحساب', 'Account'), accOpts(), 'select')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${snFld('out')}${fld('doc', L('رقم المستند', 'Document no.') + L(' — اختياري', ' — optional'), '')}</div>
    <p class="note">${L('لو المبلغ أقل من القسط، الفرق يُرحّل كقسط مستقل.', 'If less than the installment, the difference becomes its own line.')}</p>`,
    `<button class="btn pri" data-ok>${L('سداد', 'Pay')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      const cur = get('liabs', l.id); const sched = cur.sched.map(x => ({ ...x })); const it = sched[i]; const due = (+it.p || 0) + (+it.i || 0);
      if (o.amount < due) sched.splice(i + 1, 0, { n: it.n, d: it.d, p: due - o.amount, i: 0, paid: false, rest: true });
      sched[i] = { ...it, paid: true, pd: o.date, ...(o.amount < due ? { p: Math.max(0, o.amount - (+it.i || 0)) } : {}) };
      const { id, by: _b, at: _a, ...d } = cur;
      if (!(await save('liabs', id, { ...d, sched }, 'pay'))) return;
      await save('txns', uid('t'), { date: o.date, dir: 'out', cat: cur.type === 'land' ? 'land' : cur.type === 'partner' ? 'partners' : cur.type === 'rent' || cur.type === 'operational' ? 'admin' : 'loan', sub: cur.creditor, amount: o.amount, acc: o.acc, pid: cur.pid, party: cur.creditor, method: 'transfer', doc: o.doc, st: 'draft', liab: id, interest: +it.i || 0 });
      dlg().close();
    });
};

ACT.consP = el => { Q.consP = el.value; render(); };

ACT.editCbud = el => {
  const pid = el.dataset.id, p = get('projects', pid) || {}, bud = p.cbud || {}, W = list('certs').filter(c => c.pid === pid && c.kind === 'cert');
  const names = k => [...new Set([...W.map(c => c[k]).filter(Boolean), ...Object.keys(bud[k] || {})])].sort();
  const sect = (k, t) => `<h3 style="margin:14px 0 6px">${t}</h3><div class="fg">${names(k).map(g => `<label class="f">${esc(g)} <span class="note">· ${L('منفذ', 'done')} ${N(sum(W.filter(c => c[k] === g), c => c.gross))}</span><input type="number" min="0" data-k="${k}" data-g="${esc(g)}" value="${+(bud[k] || {})[g] || ''}"></label>`).join('')}</div>`;
  modal(L('الموازنة التقديرية', 'Budget') + ' — ' + pid, `<p class="sub">${L('حط موازنة لكل مرحلة ولكل نوع. لما المنفذ يعدّي الموازنة، الصف بيتلوّن أحمر ويطلع تنبيه فوق الشاشة.', 'Set a budget per stage and per category. When work exceeds it the row turns red and an alert appears.')}</p>${sect('stage', L('المراحل', 'Stages'))}${sect('cat', L('الأنواع (البنود)', 'Categories'))}`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      f.querySelector('[data-ok]').onclick = async () => {
        const nb = { stage: {}, cat: {} }; f.querySelectorAll('input[data-k]').forEach(i => { if (+i.value) nb[i.dataset.k][i.dataset.g] = +i.value; });
        const { id, by, at, ...d } = p; if (await save('projects', pid, { ...d, cbud: nb })) dlg().close();
      };
    });
};
