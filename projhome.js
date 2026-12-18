'use strict';
/* ================= Projects home: grouped by region, quick filters, one card per project =================
   Opening «المشروعات» shows every project as a card under its region (collapsible), with chips to filter by region,
   partnership type, partner kind (فرد / شركة / مالك أرض) and a single partner. A card opens the project page as before;
   the project page has «← كل المشروعات» to come back. */
const PKIND = { person: ['فرد', 'Individual'], company: ['شركة', 'Company'], landowner: ['مالك أرض', 'Landowner'] };
const pkindOf = pa => pa?.kind && PKIND[pa.kind] ? pa.kind : 'person';
const PH = (window.PH = window.PH || { rg: '', pt: '', pk: '', pa: '', q: '', fold: {} });
function phStats(p) {
  const f = projectFlows(p.id), units = list('units').filter(u => u.pid === p.id), cs = list('contracts').filter(c => c.pid === p.id && c.status !== 'cancelled');
  const sold = units.filter(u => u.status === 'sold').length || cs.length;
  const late = cs.reduce((n, c) => n + (c.inst || []).filter(i => i.s !== 'paid' && i.s !== 'cheque' && i.d && i.d < TODAY).length, 0);
  const sales = sum(f.rows.filter(r => r.cat === 'sales'), r => r.in);
  return { f, units: units.length, sold, late, sales };
}
const phPartners = p => (p.shares || []).filter(s => +s.pct > 0).map(s => ({ ...s, pa: get('partners', s.partner) }));
function projectsHome() {
  PH.q = Q.phQ || ''; const all = list('projects').filter(p => p.status !== 'archived'), pts = ptypeList();
  const q = nS(PH.q || '');
  const ok = p => (!PH.rg || (p.region || '—') === PH.rg) && (!PH.pt || ptypeOf(p) === PH.pt)
    && (!PH.pk || phPartners(p).some(s => pkindOf(s.pa) === PH.pk)) && (!PH.pa || phPartners(p).some(s => s.partner === PH.pa))
    && (!q || nS(`${p.id} ${p.name} ${p.region || ''} ${p.group || ''} ${phPartners(p).map(s => s.pa?.name || '').join(' ')}`).includes(q));
  const ps = all.filter(ok);
  const chip = (act, v, cur, label, n) => `<button class="chip ${v === cur ? 'on' : ''}" data-act="${act}" data-v="${esc(v)}">${label}${n != null ? ` <span>${N(n)}</span>` : ''}</button>`;
  const regions = [...new Set(all.map(p => p.region || '—'))].sort((a, b) => a === '—' ? 1 : b === '—' ? -1 : a.localeCompare(b, 'ar'));
  const partners = [...new Map(all.flatMap(phPartners).filter(s => s.pa).map(s => [s.partner, s.pa])).entries()].sort((a, b) => (a[1].name || '').localeCompare(b[1].name || '', 'ar'));
  const groups = by(ps, p => p.region || '—');
  const card = p => { const s = phStats(p), pct = s.units ? Math.round(s.sold / s.units * 100) : 0, sh = phPartners(p);
    return `<div class="phc" data-act="phOpen" data-id="${esc(p.id)}" tabindex="0" role="button">
      <div class="phc-h"><b>${esc(p.id)}</b><span class="pill mut">${esc(L(...(pts[ptypeOf(p)] || ['', ''])))}</span></div>
      <div class="phc-s">${esc(p.name && p.name !== p.id ? p.name : lab(SECTORS, p.sector))}${p.group ? ' · ' + esc(p.group) : ''}${p.parent ? ` · ${L('تابع لـ', 'in')} ${esc(p.parent)}` : ''}${list('projects').some(k => k.parent === p.id) ? ` · ${N(list('projects').filter(k => k.parent === p.id).length)} ${L('مشروع تابع', 'linked')}` : ''}</div>
      ${sh.length ? `<div class="phc-p">${sh.slice(0, 3).map(x => `${esc(x.pa?.name || x.partner)} ${N(+x.pct)}%`).join(' · ')}${sh.length > 3 ? ` +${sh.length - 3}` : ''}</div>` : ''}
      ${s.units ? `<div class="phc-bar"><i style="width:${pct}%"></i></div><div class="phc-r"><span>${L('بيع', 'Sold')} ${N(s.sold)} / ${N(s.units)}</span><span>${L('تحصيل', 'Collected')} ${N(s.sales)}</span></div>` : `<div class="phc-r"><span>${L('تحصيل', 'In')} ${N(s.f.in)}</span><span>${L('صرف', 'Out')} ${N(s.f.out)}</span></div>`}
      <div class="phc-r"><span class="${s.late ? 'bad' : 'ok'}">${s.late ? L(`متأخر ${N(s.late)} قسط`, `${s.late} overdue`) : L('مفيش متأخرات', 'No overdue')}</span><span>${L('صافي', 'Net')} <b class="num ${s.f.net < 0 ? 'bad' : ''}">${N(s.f.net)}</b></span></div></div>`; };
  const sect = ([rg, arr]) => { const fold = PH.fold[rg], fs = arr.map(p => projectFlows(p.id));
    return `<section class="phg"><div class="phg-h" data-act="phFold" data-v="${esc(rg)}" role="button" tabindex="0"><b>${esc(rg === '—' ? L('من غير منطقة', 'No region') : rg)}</b> <span class="sub">· ${N(arr.length)} ${L('مشروع', 'projects')}</span><span class="grow"></span><span class="sub">${L('تحصيل', 'In')} ${N(sum(fs, x => x.in))} · ${L('صافي', 'Net')} ${N(sum(fs, x => x.net))}</span> <span aria-hidden="true">${fold ? '▸' : '▾'}</span></div>
      ${fold ? '' : `<div class="phg-c">${arr.sort((a, b) => a.id.localeCompare(b.id)).map(card).join('')}</div>`}</section>`; };
  return `<div class="bar"><input class="search" placeholder="${L('ابحث بكود المشروع أو المنطقة أو الشريك', 'Search project, region or partner')}" data-inp="phQ" value="${esc(PH.q || '')}" style="max-width:360px"><span class="grow"></span>
      ${CAN.owner ? `<button class="btn" data-act="phKinds">${L('أنواع الشركاء', 'Partner kinds')}</button> ` : ''}${wbtn('pjStart', L('استيراد مشروع من Excel', 'Import project from Excel'), '', '')} ${wbtn('editProject', L('+ مشروع', '+ Project'))}</div>
    <div class="phf"><span>${L('المنطقة', 'Region')}</span>${chip('phRg', '', PH.rg, L('الكل', 'All'), all.length)}${regions.map(r => chip('phRg', r, PH.rg, esc(r === '—' ? L('من غير منطقة', 'No region') : r), all.filter(p => (p.region || '—') === r).length)).join('')}</div>
    <div class="phf"><span>${L('نوع الشراكة', 'Partnership')}</span>${chip('phPt', '', PH.pt, L('الكل', 'All'))}${Object.keys(pts).filter(k => all.some(p => ptypeOf(p) === k)).map(k => chip('phPt', k, PH.pt, esc(L(...pts[k])), all.filter(p => ptypeOf(p) === k).length)).join('')}</div>
    <div class="phf"><span>${L('الشريك', 'Partner')}</span>${chip('phPk', '', PH.pk, L('الكل', 'All'))}${Object.keys(PKIND).map(k => chip('phPk', k, PH.pk, L(...PKIND[k]))).join('')}
      <select data-chg="phPa" style="max-width:230px"><option value="">${L('— شريك معيّن —', '— a partner —')}</option>${partners.filter(([, pa]) => !PH.pk || pkindOf(pa) === PH.pk).map(([id, pa]) => `<option value="${esc(id)}" ${id === PH.pa ? 'selected' : ''}>${esc(pa.name)}</option>`).join('')}</select>
      ${PH.rg || PH.pt || PH.pk || PH.pa || PH.q ? `<button class="btn sm ghost" data-act="phClear">${L('مسح الفلاتر', 'Clear')}</button>` : ''}</div>
    ${ps.length ? Object.entries(groups).sort((a, b) => a[0] === '—' ? 1 : b[0] === '—' ? -1 : a[0].localeCompare(b[0], 'ar')).map(sect).join('') : empty(L('مفيش مشروعات بالفلاتر دي', 'No projects match'))}`;
}
ACT.phRg = el => { PH.rg = el.dataset.v; render(); };
ACT.phPt = el => { PH.pt = el.dataset.v; render(); };
ACT.phPk = el => { PH.pk = el.dataset.v; PH.pa = ''; render(); };
ACT.phPa = el => { PH.pa = el.value; render(); };
ACT.phClear = () => { Object.assign(PH, { rg: '', pt: '', pk: '', pa: '', q: '' }); Q.phQ = ''; render(); };
ACT.phFold = el => { PH.fold[el.dataset.v] = !PH.fold[el.dataset.v]; render(); };
ACT.phOpen = el => { Q.project = el.dataset.id; PH.home = false; render(); scrollTo(0, 0); };
ACT.phHome = () => { PH.home = true; Q.project = ''; render(); scrollTo(0, 0); };
// partner kinds: one screen to tag every partner as فرد / شركة / مالك أرض
ACT.phKinds = () => {
  const ps = list('partners').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
  modal(L('أنواع الشركاء', 'Partner kinds'), `<p class="sub">${L('حدد كل شريك: فرد ولا شركة ولا مالك أرض — عشان تفلتر بيه في المشروعات.', 'Tag each partner.')}</p>
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('النوع', 'Kind') }, { h: L('مشروعات', 'Projects'), n: 1 }], ps.map(pa => `<tr>${td(esc(pa.name))}${td(`<select name="k_${esc(pa.id)}" style="max-width:160px">${opt(Object.keys(PKIND).map(k => [k, L(...PKIND[k])]), pkindOf(pa))}</select>`)}${td(N(list('projects').filter(p => (p.shares || []).some(s => s.partner === pa.id)).length), 1)}</tr>`), '', 'stack')}`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); let n = 0; S.__bulk = 1;
      try { for (const pa of ps) { const k = o['k_' + pa.id]; if (k && k !== pkindOf(pa) || (k && !pa.kind)) { const { id, by: _b, at: _a, ...d } = pa; if (await save('partners', id, { ...d, kind: k }, 'partner-kind')) n++; } } } finally { delete S.__bulk; schedule(); }
      dlg().close(); toast(L(`اتحفظ ✓ (${N(n)})`, 'Saved ✓')); render();
    });
};
{ const base = VIEWS.projects.render; VIEWS.projects.render = function () {
  if (typeof PJ !== 'undefined' && PJ.open) return base.apply(this, arguments);
  if (!list('projects').length) return base.apply(this, arguments);
  if (PH.home !== false && (!Q.project || !get('projects', Q.project))) return projectsHome();
  const h = base.apply(this, arguments);
  return h.replace('<div class="bar"><select style="max-width:340px" data-chg="pickProject">', `<div class="bar"><button class="btn" data-act="phHome">→ ${L('كل المشروعات', 'All projects')}</button><select style="max-width:340px" data-chg="pickProject">`);
}; }
// opening a project from anywhere else (dashboard, search) still goes straight to it
{ const base = ACT.openProject; ACT.openProject = el => { PH.home = false; base(el); }; }
{ const base = ACT.pickProject; ACT.pickProject = el => { PH.home = false; base(el); }; }
