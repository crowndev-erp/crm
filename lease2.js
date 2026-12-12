/* Leases in both directions:
   - out  : we are the landlord (our mall / building) — invoices and collections as before.
   - in   : we rent a space from someone else — rent we pay (expense), no tax invoice from us.
   - a lease «out» can sit on top of a lease «in» (sub-lease): we rent a floor and re-let parts of it → the margin shows per head lease.
   The lease form can also create a new shop / office / floor on the spot. */
const LEASE_DIR = { out: ['إحنا المؤجر (بنأجر للغير)', 'We are the landlord'], in: ['إحنا المستأجر (بنأجر من الغير)', 'We are the tenant'] };
const SPACE_T = [['com', L('محل تجاري', 'Shop')], ['adm', L('مكتب / وحدة إدارية', 'Office')], ['floor', L('دور كامل', 'Whole floor')], ['kiosk', L('كشك / مساحة', 'Kiosk / space')], ['other', L('أخرى', 'Other')]];
const leaseDir = l => l?.dir === 'in' ? 'in' : 'out';
const leasePaid = l => sum(list('txns').filter(t => t.lease === l.id && t.dir === 'out' && posted(t)), t => t.amount);
const leaseGot = l => sum(list('txns').filter(t => t.lease === l.id && t.dir === 'in' && posted(t)), t => t.amount)
  + sum(list('invoices').filter(v => v.lease === l.id && v.status === 'paid'), v => v.total || 0);
const monthsRun = l => { if (!l.start) return 0; const e = l.end && l.end < TODAY ? l.end : TODAY; return Math.max(0, Math.floor(daysBetween(l.start, e) / 30.44) + 1); };

{ const base = ACT.editLease; ACT.editLease = el => {
  base(el); const l = get('leases', el.dataset?.id) || {}, d = dlg(), f = d?.querySelector('#mf'); if (!f) return;
  const fg = f.querySelector('.fg'), tenantL = f.querySelector('[name=tenant]')?.closest('label'), unitS = f.querySelector('[name=unit]'), pidS = f.querySelector('[name=pid]');
  // direction + head lease
  const heads = list('leases').filter(x => leaseDir(x) === 'in' && x.id !== l.id);
  fg.insertAdjacentHTML('afterbegin', fld('dir', L('نوع العقد', 'Lease side'), optMap(LEASE_DIR, leaseDir(l)), 'select')
    + `<span class="hd-wrap">${fld('head', L('من الباطن من عقد (لو إحنا وسيط)', 'Sub-let from (if we are in the middle)'), opt([['', L('— لأ، المكان بتاعنا —', '— no, our own space —')], ...heads.map(h => [h.id, `${h.tenant} · ${h.pid} · ${get('units', h.unit)?.code || ''}`])], l.head || ''), 'select')}</span>`);
  // every project can hold a leased space (the old list hid projects marked residential, so it could come up empty)
  if (pidS) pidS.innerHTML = projOpts(l.pid || (list('projects').find(p => ['mall', 'admin'].includes(p.sector)) || {}).id);
  // unit list: every unit of the chosen project + «new space»
  const fillUnits = () => { const pid = pidS?.value, cur = unitS.value || l.unit || '';
    unitS.innerHTML = opt([['', '—'], ...list('units').filter(u => !pid || u.pid === pid).map(u => [u.id, `${u.code}${u.floor ? ' · ' + u.floor : ''}${u.area ? ' · ' + u.area + ' م²' : ''}${u.type === 'res' ? ' · ' + L('سكني', 'res.') : ''}`]), ['__new', L('+ وحدة / مساحة جديدة…', '+ New space…')]], cur); };
  if (unitS) { fillUnits(); pidS?.addEventListener('change', fillUnits);
    unitS.closest('label').insertAdjacentHTML('afterend', `<div class="f wide nu-box" style="display:none;border:1px dashed var(--line,#ddd);border-radius:10px;padding:8px">
      <b>${L('وحدة / مساحة جديدة في المشروع المختار', 'New space in the selected project')}</b><div class="fg" style="margin-top:6px">
      ${fld('nuCode', L('الكود / الاسم', 'Code / name'), '', 'text')}${fld('nuType', L('النوع', 'Type'), opt(SPACE_T, 'com'), 'select')}${fld('nuFloor', L('الدور', 'Floor'), '', 'text')}${fld('nuArea', L('المساحة م²', 'Area m²'), '', 'number')}</div>
      <button type="button" class="btn sm pri nu-save" style="margin-top:6px">${L('إضافة الوحدة', 'Add space')}</button></div>`);
    const box = f.querySelector('.nu-box');
    unitS.addEventListener('change', () => { box.style.display = unitS.value === '__new' ? '' : 'none'; });
    box.querySelector('.nu-save').onclick = async () => {
      const code = f.querySelector('[name=nuCode]').value.trim(), pid = pidS?.value; if (!code) return toast(L('اكتب كود أو اسم الوحدة', 'Enter a code / name')); if (!pid) return toast(L('اختار المشروع الأول', 'Choose the project first'));
      if (list('units').some(u => u.pid === pid && normA(u.code) === normA(code))) return toast(L('الكود ده موجود في المشروع', 'Code already exists in this project'));
      const nid = uid('u'); const ok = await save('units', nid, { pid, code, type: f.querySelector('[name=nuType]').value, floor: f.querySelector('[name=nuFloor]').value, area: +f.querySelector('[name=nuArea]').value || 0, status: 'available' }, 'new-space');
      if (!ok) return; fillUnits(); unitS.value = nid; box.style.display = 'none'; const a = f.querySelector('[name=area]'); if (a && !a.value) a.value = f.querySelector('[name=nuArea]').value; toast(L('الوحدة اتضافت ✓', 'Space added ✓'));
    };
  }
  // labels follow the side
  const sync = () => { const dir = f.querySelector('[name=dir]').value, t = tenantL?.firstChild;
    if (t && t.nodeType === 3) t.textContent = dir === 'in' ? L('المؤجر (صاحب المكان)', 'Landlord') : L('المستأجر', 'Tenant');
    f.querySelector('.hd-wrap').style.display = dir === 'in' ? 'none' : '';
    ['share', 'meter', 'whtX', 'chw'].forEach(n => { const x = f.querySelector(`[name=${n}]`)?.closest('label'); if (x) x.style.display = dir === 'in' ? 'none' : ''; }); };
  f.querySelector('[name=dir]').addEventListener('change', sync); sync();
  // keep base save, but: never send «__new», and a space we rent ourselves is not marked as leased-out
  const ok = f.querySelector('[data-ok]'); ok.addEventListener('click', e => { if (unitS?.value === '__new') { e.stopImmediatePropagation(); toast(L('اضغط «إضافة الوحدة» الأول أو اختار وحدة', 'Add the space first or pick one')); } }, true);
}; }
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'leases' && data) { const { nuCode: _a, nuType: _b, nuFloor: _c, nuArea: _d, ...d } = data; data = { ...d, dir: d.dir === 'in' ? 'in' : 'out', head: d.dir === 'in' ? '' : (d.head || '') }; }
  return base(c, id, data, action);
}; }
// pay rent on a lease we hold as tenant
ACT.payLease = el => { const l = get('leases', el.dataset.id); if (!l) return;
  modal(L('دفع إيجار', 'Pay rent'), `<p class="sub">${esc(l.tenant)} · ${esc(l.pid)} · ${esc(get('units', l.unit)?.code || '')}</p><div class="fg">
    ${fld('period', L('عن شهر', 'For month'), TODAY.slice(0, 7), 'month')}${fld('amount', L('المبلغ', 'Amount'), Math.round(currentRent(l)), 'number')}
    ${fld('acc', L('من حساب', 'From account'), accOpts(''), 'select')}${fld('method', L('الطريقة', 'Method'), optMap(METHODS, 'transfer'), 'select')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('note', L('ملاحظات', 'Notes'), '')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ السند', 'Save voucher')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!(+o.amount > 0)) return toast(L('المبلغ مطلوب', 'Amount required'));
      if (await save('txns', uid('t'), { dir: 'out', cat: 'rent', sub: L('إيجار مدفوع لصاحب المكان', 'Rent paid to landlord'), amount: +o.amount, date: o.date || TODAY, acc: o.acc, method: o.method, pid: l.pid, party: l.tenant, lease: l.id, period: o.period, note: o.note || `${L('إيجار', 'Rent')} ${o.period}`, st: 'draft' }, 'lease-pay')) { dlg().close(); toast(L('اتعمل سند صرف — مستني الاعتماد', 'Payment voucher created')); }
    });
};
// leases tab: side column, pay button for «in», margin card for sub-lets
{ const base = VIEWS.malls.leases; VIEWS.malls.leases = function () {
  let h = base.call(this); const ls = list('leases');
  const ins = ls.filter(l => leaseDir(l) === 'in');
  // tag rows: add a pill after tenant name and swap invoice → pay for «in»
  ls.forEach(l => {
    const tag = leaseDir(l) === 'in' ? ` <span class="pill warn">${L('إحنا المستأجر', 'We rent')}</span>` : l.head ? ` <span class="pill">${L('من الباطن', 'Sub-let')}</span>` : '';
    h = h.replace(`<b>${esc(l.tenant)}</b>`, `<b>${esc(l.tenant)}</b>${tag}`);
    if (leaseDir(l) === 'in') h = h.replace(`data-act="newInvoice" data-id="${esc(l.id)}"`, `data-act="payLease" data-id="${esc(l.id)}"`).replace(new RegExp(`(data-act="payLease" data-id="${esc(l.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>)${L('فاتورة', 'Invoice')}`), `$1${L('دفع إيجار', 'Pay rent')}`);
  });
  if (ins.length) h += `<div class="card" style="margin-top:12px"><h2>${L('أماكن إحنا مستأجرينها', 'Spaces we rent')}</h2>${table([{ h: L('المؤجر', 'Landlord') }, { h: L('المكان', 'Space') }, { h: L('الإيجار الحالي', 'Current rent'), n: 1 }, { h: L('المفروض يتدفع لحد النهارده', 'Due to date'), n: 1 }, { h: L('اتدفع', 'Paid'), n: 1 }, { h: L('من الباطن: اتحصّل', 'Sub-lets collected'), n: 1 }, { h: L('الفرق (مكسب الوساطة)', 'Margin'), n: 1 }],
    ins.map(l => { const subs = ls.filter(x => x.head === l.id), due = currentRent(l) * monthsRun(l), paid = leasePaid(l), got = sum(subs, leaseGot);
      return `<tr>${td(`<b>${esc(l.tenant)}</b>`)}${td(`${esc(l.pid)} · ${esc(get('units', l.unit)?.code || '')}${subs.length ? `<br><span class="sub">${L('مؤجّر منه', 'Sub-let to')}: ${subs.map(x => esc(x.tenant)).join('، ')}</span>` : ''}`)}${td(M(currentRent(l)), 1)}${td(M(due), 1)}${td(M(paid), 1)}${td(subs.length ? M(got) : '—', 1)}${td(subs.length ? `<b>${M(got - paid)}</b>` : '—', 1)}</tr>`; }))}
    <p class="note">${L('«دفع إيجار» بيعمل سند صرف (بند إيجارات) على المشروع ويروح للاعتماد. عقد «من الباطن» هو عقد إحنا فيه المؤجر واخترناله العقد اللي إحنا مستأجرينه.', 'Pay rent creates a payment voucher. A sub-let is a landlord-side lease linked to the space we rent.')}</p></div>`;
  return h;
}; }
// CAM and invoices only for spaces we let out
{ const base = VIEWS.malls.cam; VIEWS.malls.cam = function () { const orig = S.leases, keep = {}; Object.entries(orig || {}).forEach(([k, v]) => { if (leaseDir(v) !== 'in') keep[k] = v; }); S.leases = keep; try { return base.call(this); } finally { S.leases = orig; } }; }
