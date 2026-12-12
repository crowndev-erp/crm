'use strict';
/* ================= Merge two vendors / contractors (same person entered twice, e.g. a spelling difference) =================
   Every certificate, voucher, cheque, payment, PO and stock move of the duplicate moves to the kept vendor (name too),
   then the duplicate is deleted. Owner only; logged in the audit trail. */
if (!LOCK_OK.includes('merge-vendor')) LOCK_OK.push('merge-vendor');
const VM_SKIP = ['audit', 'settings', 'members', 'visitors', 'seclog', 'msgs', 'imports', 'vendors'];
const vmRefs = vid => { const out = []; COLS.filter(c => !VM_SKIP.includes(c)).forEach(c => Object.entries(S[c] || {}).forEach(([id, r]) => { if (r && r.vendor === vid) out.push([c, id]); })); return out; };
ACT.vendMerge = () => {
  if (!CAN.owner) return toast(L('الدمج للمالك بس', 'Owner only'));
  const V = list('vendors').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')), op = V.map(v => [v.id, `${v.name}${v.pid ? ' — ' + v.pid : ''}`]);
  modal(L('دمج مورد / مقاول متسجل مرتين', 'Merge duplicate vendor'), `<div class="fg">${fld('drop', L('المورد المكرر (هيتشال)', 'Duplicate (removed)'), opt([['', '—'], ...op]), 'select', 'wide')}${fld('keep', L('يتدمج في (الاسم اللي هيفضل)', 'Merge into (kept)'), opt([['', '—'], ...op]), 'select', 'wide')}</div><div id="vmP"></div>`,
    `<button class="btn pri" data-ok>${L('دمج', 'Merge')}</button>`, f => {
      const prev = () => { const o = readForm(f), el = f.querySelector('#vmP'); if (!o.drop || !o.keep || o.drop === o.keep) return (el.innerHTML = ''); const d = get('vendors', o.drop), k = get('vendors', o.keep), refs = vmRefs(o.drop); const by = {}; refs.forEach(([c]) => (by[c] = (by[c] || 0) + 1));
        const sd = vendorStats(d), sk = vendorStats(k);
        el.innerHTML = `<p class="sub">${L('هيتنقل لـ', 'Moving to')} <b>${esc(k.name)}</b>: ${Object.entries(by).map(([c, n]) => `${N(n)} ${esc({ certs: L('مستخلص', 'certificates'), txns: L('سند', 'vouchers'), cheques: L('شيك', 'cheques'), vpay: L('دفعة', 'payments'), purch: L('أمر شراء', 'POs'), stock: L('حركة مخزن', 'stock moves') }[c] || c)}`).join(' · ') || L('مفيش حركات', 'no records')}</p>
          ${table([{ h: '' }, { h: L('قيمة الأعمال', 'Work value'), n: 1 }, { h: L('المدفوع', 'Paid'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }], [[d.name, sd], [k.name, sk]].map(([n, s]) => `<tr>${td(esc(n))}${td(N(s.gross), 1)}${td(N(s.paid), 1)}${td(N(s.net), 1)}</tr>`), `<tr>${td(`<b>${L('بعد الدمج', 'After')}</b>`)}${td(`<b>${N(sd.gross + sk.gross)}</b>`, 1)}${td(`<b>${N(sd.paid + sk.paid)}</b>`, 1)}${td(`<b>${N(sd.net + sk.net)}</b>`, 1)}</tr>`, 'stack')}`; };
      f.addEventListener('change', prev);
      f.querySelector('[data-ok]').onclick = async e => {
        const o = readForm(f); if (!o.drop || !o.keep || o.drop === o.keep) return toast(L('اختار مورّدين مختلفين', 'Choose two different vendors'));
        const d = get('vendors', o.drop), k = get('vendors', o.keep);
        if (!(await askYesNo(L(`دمج «${esc(d.name)}» في «${esc(k.name)}»؟ كل حركاته هتتنقل والاسم المكرر هيتشال.`, `Merge «${d.name}» into «${k.name}»?`), L('ادمج', 'Merge'), L('لأ', 'No')))) return;
        e.target.disabled = true; S.__bulk = 1; S.__noGuard = 1; let n = 0, bad = 0;
        try {
          for (const [c, id] of vmRefs(o.drop)) { const { id: _i, by: _b, at: _a, ...r } = get(c, id) || S[c][id]; const nr = { ...r, vendor: o.keep, ...(r.party === d.name ? { party: k.name } : {}), ...(r.name === d.name && c !== 'vendors' ? { name: k.name } : {}) }; (await save(c, id, nr, 'merge-vendor')) ? n++ : bad++; }
          const { id: _i, by: _b, at: _a, ...kk } = k;
          const merged = { ...kk, og: (+kk.og || 0) + (+d.og || 0), op: (+kk.op || 0) + (+d.op || 0), alias: [...new Set([...(kk.alias || []), d.name, ...(d.alias || [])])] };
          await save('vendors', o.keep, merged, 'merge-vendor');
          if (!bad) await remove('vendors', o.drop);
        } finally { delete S.__bulk; delete S.__noGuard; }
        dlg().close(); toast(bad ? L(`اتنقل ${n} وفيه ${bad} ماتنقلوش — المكرر ماتشالش`, `${bad} not moved`) : L(`اتدمج ✓ — اتنقل ${n} سجل`, `Merged ✓ — ${n} records`), bad ? 'bad' : ''); render();
      };
    });
};
if (VIEWS.construction?.vendors) { const _v2 = VIEWS.construction.vendors.bind(VIEWS.construction); VIEWS.construction.vendors = function () { return (CAN.owner ? `<div class="bar" style="justify-content:flex-end"><button class="btn ghost" data-act="vendMerge">${L('دمج مورد متسجل مرتين', 'Merge duplicate vendor')}</button></div>` : '') + _v2(); }; }
