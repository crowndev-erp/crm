'use strict';
/* ================= duplicate units / customers cleanup =================
   Same unit entered twice (units sheet + schedule import): "شقة 01" and "شقه_رقم_(01)" in the same project.
   Keeps the fuller record, moves contracts / leads / leases / holds to it, copies missing details, removes the copy.
   Also re-attaches contracts whose unit was deleted, and merges customers with the same name. */
const DU_AR = s => String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
function duKey(pid, code) {
  const s = DU_AR(code).toLowerCase();
  const nums = (s.match(/\d+/g) || []).map(n => String(+n));
  const kind = s.replace(/\d+/g, ' ').replace(/رقم|no\.?|num/g, ' ').replace(/[ـ_()\[\]\-–.#/\\:]/g, ' ').replace(/ة/g, 'ه').replace(/[أإآ]/g, 'ا').replace(/\s+/g, '').trim();
  if (!nums.length) return '';
  return `${pid}|${kind || 'شقه'}|${nums.join('-')}`;
}
const duName = s => String(s || '').replace(/\([^)]*\)/g, ' ').replace(/[A-Za-z0-9]+/g, ' ').replace(/(^|\s)(لاغي|ملغي|ملغى)(\s|$)/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ـً-ْ]/g, '').replace(/\s+/g, '').trim();
const duScore = u => (+u.area > 0 ? 8 : 0) + (+u.ppm > 0 ? 4 : 0) + (u.floor ? 2 : 0) + (/_|\(/.test(u.code || '') ? 0 : 1);
const duCodeFromDoc = c => String(c.doc || '').replace(/^IMP-/, '').replace(new RegExp('^' + String(c.pid || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-'), '');

function dedupePlan() {
  const units = list('units'), groups = {};
  for (const u of units) { const k = duKey(u.pid, u.code); if (k) (groups[k] = groups[k] || []).push(u); }
  const uGroups = Object.values(groups).filter(g => g.length > 1).map(g => {
    const s = [...g].sort((a, b) => duScore(b) - duScore(a) || String(a.at || '').localeCompare(String(b.at || '')));
    return { keep: s[0], drop: s.slice(1) };
  });
  const dropTo = {}; uGroups.forEach(g => g.drop.forEach(d => dropTo[d.id] = g.keep.id));
  const moveK = list('contracts').filter(c => dropTo[c.unit]);
  // contracts whose unit no longer exists
  const byKey = {}; for (const u of units) { const k = duKey(u.pid, u.code); if (k && !dropTo[u.id]) byKey[k] = byKey[k] || u; }
  const orphans = list('contracts').filter(c => c.unit && !get('units', c.unit) || !c.unit).map(c => {
    const code = duCodeFromDoc(c), k = code ? duKey(c.pid, code) : '';
    return { c, code, to: k ? byKey[k] : null };
  });
  // customers with the same name
  const cg = by(list('customers').filter(c => duName(c.name)), c => duName(c.name));
  const refs = id => list('contracts').filter(c => c.cust === id).length * 3 + list('units').filter(u => u.resBy === id).length;
  const cGroups = Object.values(cg).filter(g => g.length > 1).map(g => {
    const s = [...g].sort((a, b) => refs(b.id) - refs(a.id) || (b.phone ? 1 : 0) - (a.phone ? 1 : 0) || String(a.at || '').localeCompare(String(b.at || '')));
    return { keep: s[0], drop: s.slice(1) };
  });
  return { uGroups, dropTo, moveK, orphans, cGroups };
}
function dupUnitCount() {
  if (dupUnitCount.src === S.units) return dupUnitCount.n;
  const seen = new Set(); let n = 0;
  for (const u of list('units')) { const k = duKey(u.pid, u.code); if (!k) continue; if (seen.has(k)) n++; else seen.add(k); }
  dupUnitCount.src = S.units; dupUnitCount.n = n; return n;
}

ACT.dedupeUnits = () => {
  if (!CAN.owner && !(window.ACCESS?.admin?.())) return toast(L('التنظيف ده للمالك أو المدير بس', 'Owner / admin only'));
  const p = dedupePlan(), nU = p.uGroups.reduce((t, g) => t + g.drop.length, 0), nC = p.cGroups.reduce((t, g) => t + g.drop.length, 0);
  const fixO = p.orphans.filter(o => o.to), newO = p.orphans.filter(o => !o.to && o.code);
  if (!nU && !nC && !p.orphans.length) return modal(L('تنظيف المكرر', 'Clean duplicates'), empty(L('مفيش وحدات ولا عملاء مكررين، وكل العقود مربوطة بوحداتها ✓', 'No duplicates found ✓')), '');
  const sample = p.uGroups.slice(0, 40).map(g => `<tr>${td(esc(g.keep.pid))}${td(`<b>${esc(g.keep.code)}</b>${g.keep.floor ? ' · ' + esc(g.keep.floor) : ''}`)}${td(g.drop.map(d => esc(d.code)).join('، '))}${td(N(list('contracts').filter(c => g.drop.some(d => d.id === c.unit)).length), 1)}</tr>`);
  modal(L('تنظيف الوحدات والعملاء المكررين', 'Clean duplicate units & customers'), `
    <p class="sub">${L('الوحدة اللي اتسجلت مرتين في نفس المشروع بنفس الرقم (زي «شقة 01» و«شقه_رقم_(01)») بتتدمج في سجل واحد: بيفضل السجل اللي فيه المساحة والدور، والعقود والحجوزات بتتنقل له، والنسخة التانية بتتمسح. <b>مفيش عقد ولا قسط ولا سند بيتمسح.</b>', 'Units entered twice are merged; contracts move to the kept unit. No contract, instalment or voucher is deleted.')}</p>
    <div class="kpis">${kpi(L('وحدات مكررة هتتشال', 'Duplicate units'), `<span class="num">${N(nU)}</span>`, `${N(p.moveK.length)} ${L('عقد هيتنقل', 'contracts move')}`)}${kpi(L('عقود وحدتها اتمسحت', 'Contracts with deleted unit'), `<span class="num">${N(p.orphans.length)}</span>`, `${N(fixO.length)} ${L('هتترجع لوحدتها', 're-linked')} · ${N(newO.length)} ${L('هتتعمل لها وحدة', 'new unit')}`)}${kpi(L('عملاء مكررين بنفس الاسم', 'Duplicate customers'), `<span class="num">${N(nC)}</span>`, `${N(p.cGroups.length)} ${L('اسم', 'names')}`)}</div>
    ${sample.length ? `<div class="card"><h2>${L('أمثلة', 'Examples')}</h2>${table([{ h: L('المشروع', 'Project') }, { h: L('هتفضل', 'Kept') }, { h: L('هتتشال', 'Removed') }, { h: L('عقود', 'Contracts'), n: 1 }], sample, '', 'stack')}${p.uGroups.length > 40 ? `<p class="note">+ ${N(p.uGroups.length - 40)}</p>` : ''}</div>` : ''}
    ${nC ? `<label class="f wide"><span><input type="checkbox" name="cust" checked> ${L('ادمج كمان العملاء اللي ليهم نفس الاسم بالظبط (الموبايل والرقم القومي بيتنقلوا للسجل اللي هيفضل)', 'Also merge customers with the exact same name')}</span></label>` : ''}
    <p class="note">${window.LOCAL ? L('هيتحفظ نسخة قبل التنظيف تقدر ترجع لها من «أدوات النسخة التجريبية ← الرجوع لما قبل آخر استيراد».', 'A restore point is saved first.') : L('نزّل نسخة احتياطية الأول من «سجل التدقيق» عشان لو حبيت ترجع.', 'Download a backup first.')}</p>`,
    `<button class="btn pri" data-ok>${L('نظّف المكرر', 'Clean now')}</button>`, f => f.querySelector('[data-ok]').onclick = async e => {
      const btn = e.target; btn.disabled = true; btn.textContent = L('جاري التنظيف…', 'Working…');
      const doCust = !!f.querySelector('[name=cust]')?.checked;
      if (window.LOCAL) { try { await LOCAL.snapshot('before-dedupe', ''); } catch (err) {} }
      const res = await runDedupe(dedupePlan(), doCust, pct => btn.textContent = `${pct}%`);
      dlg().close(); render();
      toast(L(`اتشالت ${res.units} وحدة مكررة · اتنقل ${res.moved} عقد · ${res.relinked} عقد رجع لوحدته · ${res.cust} عميل اتدمج${res.fail ? ' · ' + res.fail + ' ما اتحفظش' : ''}`, `Removed ${res.units} units, moved ${res.moved} contracts`), res.fail ? 'bad' : 'ok');
    });
};

async function runDedupe(p, doCust, prog) {
  const r = { units: 0, moved: 0, relinked: 0, cust: 0, fail: 0 }, jobs = [], seq = [];
  const strip = x => { const { id, by, at, ...d } = x; return d; };
  const put = async (c, id, d, act) => { for (let t = 0; t < 3; t++) { try { if (await save(c, id, d, act)) return true; } catch (e) {} await new Promise(z => setTimeout(z, 500 * (t + 1))); } r.fail++; return false; };
  S.__bulk = true;
  try {
    // 1) merge unit details into the kept unit
    for (const g of p.uGroups) {
      const k = { ...strip(g.keep) }; let ch = false;
      for (const d of g.drop) {
        for (const f of ['floor', 'dir', 'area', 'ppm', 'type', 'notes']) if ((k[f] == null || k[f] === '' || k[f] === 0) && d[f]) { k[f] = d[f]; ch = true; }
        if (k.status === 'available' && d.status && d.status !== 'available') { k.status = d.status; if (d.resBy) k.resBy = d.resBy; ch = true; }
      }
      if (list('contracts').some(c => c.status !== 'cancelled' && (c.unit === g.keep.id || g.drop.some(d => d.id === c.unit))) && k.status !== 'sold') { k.status = 'sold'; ch = true; }
      if (ch) jobs.push(() => put('units', g.keep.id, k, 'merge-unit'));
    }
    // 2) move contracts, leads, leases off the copies
    for (const c of p.moveK) jobs.push(async () => { if (await put('contracts', c.id, { ...strip(get('contracts', c.id) || c), unit: p.dropTo[c.unit] }, 'merge-unit')) r.moved++; });
    for (const col of ['customers', 'leases']) for (const x of list(col).filter(x => p.dropTo[x.unit])) jobs.push(() => put(col, x.id, { ...strip(x), unit: p.dropTo[x.unit] }, 'merge-unit'));
    // 3) contracts whose unit was deleted
    for (const o of p.orphans) {
      if (o.to) jobs.push(async () => { if (await put('contracts', o.c.id, { ...strip(get('contracts', o.c.id) || o.c), unit: o.to.id }, 'merge-unit')) r.relinked++; });
      else if (o.code && o.c.pid) seq.push(async () => {
        const k = duKey(o.c.pid, o.code), ex = list('units').find(u => duKey(u.pid, u.code) === k && !p.dropTo[u.id]);
        let nid = ex?.id;
        if (!nid) { nid = uid('u'); if (!(await put('units', nid, { pid: o.c.pid, code: o.code, type: 'res', status: o.c.status === 'cancelled' ? 'available' : 'sold' }, 'merge-unit'))) return; }
        if (await put('contracts', o.c.id, { ...strip(get('contracts', o.c.id) || o.c), unit: nid }, 'merge-unit')) r.relinked++;
      });
    }
    const pool = async (arr, n) => { let i = 0, done = 0; const tot = arr.length || 1; await Promise.all(Array.from({ length: n }, async () => { while (i < arr.length) { const j = arr[i++]; await j(); done++; if (done % 10 === 0) prog?.(Math.round(done / tot * 60)); } })); };
    // orphans that create units run one by one so two contracts on the same deleted unit share one new unit
    await pool(jobs, 6); for (const j of seq) await j();
    // 4) remove the copies only when nothing points to them any more
    const gone = p.uGroups.flatMap(g => g.drop).filter(d => !list('contracts').some(c => c.unit === d.id) && !list('leases').some(l => l.unit === d.id));
    let done = 0;
    await pool(gone.map(d => async () => { if (await remove('units', d.id)) r.units++; else r.fail++; prog?.(60 + Math.round(++done / (gone.length || 1) * 20)); }), 6);
    // 5) customers
    if (doCust) {
      for (const g of p.cGroups) {
        const k = { ...strip(get('customers', g.keep.id) || g.keep) }; let ch = false;
        for (const d of g.drop) for (const f of ['phone', 'nid', 'email', 'addr', 'source', 'notes']) if (!k[f] && d[f]) { k[f] = d[f]; ch = true; }
        if (ch) await put('customers', g.keep.id, k, 'merge-customer');
        for (const d of g.drop) {
          const js = [];
          for (const c of list('contracts').filter(c => c.cust === d.id)) js.push(() => put('contracts', c.id, { ...strip(c), cust: g.keep.id }, 'merge-customer'));
          for (const u of list('units').filter(u => u.resBy === d.id)) js.push(() => put('units', u.id, { ...strip(u), resBy: g.keep.id }, 'merge-customer'));
          for (const t of list('txns').filter(t => t.cust === d.id)) js.push(async () => { try { if (!(await save0('txns', t.id, { ...strip(t), cust: g.keep.id }, 'merge-customer'))) r.fail++; } catch (e) { r.fail++; } });
          await pool(js, 6);
          if (!list('contracts').some(c => c.cust === d.id) && !list('txns').some(t => t.cust === d.id)) { if (await remove('customers', d.id)) r.cust++; }
        }
        prog?.(80 + Math.round(p.cGroups.indexOf(g) / p.cGroups.length * 20));
      }
    }
  } finally { S.__bulk = false; schedule(); }
  return r;
}
