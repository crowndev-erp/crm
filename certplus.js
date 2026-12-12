'use strict';
/* ================= Contractor certificate: automatic number + several work items in one certificate ================= */
const certNextNo = (vendor, pid) => {
  if (!vendor || !pid) return '';
  const docs = new Set(list('certs').filter(c => c.kind !== 'po' && c.vendor === vendor && c.pid === pid).map(c => c.doc).filter(Boolean));
  return `${pid}/${docs.size + 1}`;
};
{ const base = ACT.newCert; ACT.newCert = el => {
  base(el);
  const f = document.querySelector('#dlg #mf'); if (!f) return;
  const doc = $n(f, 'doc'); let typed = false;
  if (doc) { doc.placeholder = L('بيتكتب لوحده — تقدر تغيّره', 'Filled automatically — editable'); doc.addEventListener('input', () => { typed = !!doc.value; }); }
  const auto = () => { if (doc && !typed) doc.value = certNextNo($n(f, 'vendor')?.value, $n(f, 'pid')?.value); };
  f.addEventListener('change', e => { if (e.target.name === 'vendor' || e.target.name === 'pid') auto(); }); auto();
  // extra work items
  const fg = f.querySelector('.fg');
  fg.insertAdjacentHTML('beforeend', `<div class="wide" style="grid-column:1/-1"><div class="bar" style="margin:6px 0"><b class="grow">${L('بنود تانية في نفس المستخلص', 'More items in this certificate')}</b><button type="button" class="btn sm ghost" data-cadd>${L('+ بند', '+ Item')}</button></div>
    <div style="overflow:auto"><table class="tbl"><tbody id="cxT"></tbody></table></div><p class="note" id="cxTot"></p></div>`);
  const tb = f.querySelector('#cxT'); let n = 0;
  const row = i => `<tr data-l="${i}"><td><select name="cs${i}">${plain(FLOORS)}</select></td><td><select name="cc${i}">${subOpts('construction')}</select></td><td><input name="cd${i}" placeholder="${L('وصف الأعمال', 'Description')}" style="min-width:140px"></td><td><select name="cu${i}">${plain(UOM)}</select></td><td><input name="cq${i}" type="number" step="0.01" placeholder="${L('الكمية', 'Qty')}" style="width:80px"></td><td><input name="cr${i}" type="number" step="0.01" placeholder="${L('الفئة', 'Rate')}" style="width:90px"></td><td><b class="num" id="cv${i}"></b></td><td><button type="button" class="btn sm ghost" data-cdel>✕</button></td></tr>`;
  const lines = () => [...tb.querySelectorAll('tr')].map(tr => { const i = tr.dataset.l, g = k => f.querySelector(`[name=${k}${i}]`)?.value || ''; return { stage: g('cs'), cat: g('cc'), desc: g('cd').trim(), uom: g('cu'), qty: +g('cq') || 0, rate: +g('cr') || 0 }; }).filter(l => l.qty || l.rate || l.desc);
  const upd = () => { [...tb.querySelectorAll('tr')].forEach(tr => { const i = tr.dataset.l, v = (+f.querySelector(`[name=cq${i}]`)?.value || 0) * (+f.querySelector(`[name=cr${i}]`)?.value || 0); const b = f.querySelector('#cv' + i); if (b) b.textContent = v ? N(v) : ''; });
    const L_ = lines(); if (!L_.length) return (f.querySelector('#cxTot').textContent = '');
    const o = readForm(f), all = [{ qty: +o.qty || 0, rate: +o.rate || 0 }, ...L_], g = sum(all, l => l.qty * l.rate), c = sum(all, l => certCalc({ ...o, qty: l.qty, rate: l.rate }).net);
    f.querySelector('#cxTot').innerHTML = `${L('إجمالي المستخلص كله', 'Whole certificate')}: ${L('الأعمال', 'work')} <b>${N(g)}</b> · ${L('الصافي بعد الاستقطاعات', 'net after deductions')} <b>${N(c)}</b> (${N(all.length)} ${L('بند', 'items')})`; };
  f.querySelector('[data-cadd]').onclick = () => { tb.insertAdjacentHTML('beforeend', row(n++)); upd(); };
  tb.addEventListener('click', e => { if (e.target.closest('[data-cdel]')) { e.target.closest('tr').remove(); upd(); } });
  f.addEventListener('input', upd); f.addEventListener('change', upd);
  const ok = f.querySelector('[data-ok]');
  ok.addEventListener('click', async e => {
    const L_ = lines(); if (!L_.length) return;           // single item: the normal save runs
    e.stopImmediatePropagation(); e.preventDefault();
    const o = readForm(f), first = { stage: o.stage, cat: o.cat, desc: o.desc, uom: o.uom, qty: +o.qty || 0, rate: +o.rate || 0, mat: o.mat === '__new' ? '' : o.mat || '' }, all = [first, ...L_];
    if (!check(o, [[!o.vendor, L('اختر المقاول', 'Choose the contractor')], [!o.pid, L('المشروع مطلوب', 'Project required')], [!String(o.doc || '').trim(), L('رقم المستخلص مطلوب', 'Certificate no. required')], [all.some(l => !l.stage || !l.cat || !l.uom), L('كل بند لازم له دور وبند أعمال ووحدة قياس', 'Every item needs a floor, work item and unit')], [all.some(l => !(l.qty > 0) || !(l.rate > 0)), L('كل بند لازم له كمية وفئة', 'Every item needs quantity and rate')]])) return;
    ok.disabled = true; const grp = uid('g'); let firstRec = null, k = 0; S.__bulk = 1;
    try {
      for (const l of all) {
        const id = uid('r'), rec = { kind: 'cert', vendor: o.vendor, pid: o.pid, boq: '', desc: l.desc, qty: l.qty, rate: l.rate, adv: o.adv, ret: o.ret, wht: o.wht, vat: o.vat, date: o.date, doc: String(o.doc).trim(), vo: false, st: 'draft', grp, stage: l.stage, floor: l.stage, cat: l.cat, uom: l.uom, mat: l.mat || '', ...certCalc({ ...o, qty: l.qty, rate: l.rate }), ...(firstRec ? { att: firstRec.att || [] } : {}) };
        const r = await save('certs', id, rec, firstRec ? 'split' : undefined);
        if (!r) { if (!firstRec) { ok.disabled = false; return; } break; }
        if (!firstRec) firstRec = S.certs[id] || {}; k++;
      }
    } finally { delete S.__bulk; }
    dlg().close(); toast(L(`اتسجل المستخلص ${o.doc} بـ ${k} بند ✓`, `Certificate saved with ${k} items ✓`));
  }, true);
}; }
