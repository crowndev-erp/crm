'use strict';
/* ================= Quick search: jump to any customer, unit, contract, voucher, vendor, project or screen ================= */
(function () {
  const box = document.createElement('div'); box.className = 'qs';
  box.innerHTML = `<input type="search" id="qsIn" autocomplete="off" placeholder="${L('بحث سريع… (Ctrl+K)', 'Quick search… (Ctrl+K)')}" aria-label="${L('بحث سريع', 'Quick search')}"><div class="qsr" id="qsR" hidden></div>`;
  const nav = document.getElementById('nav'); if (!nav) return; nav.before(box);
  const inp = box.querySelector('input'), out = box.querySelector('#qsR');
  const hit = (s, q) => nS(String(s || '')).includes(q);
  function results(q0) {
    const q = nS(q0); if (q.length < 2) return [];
    const r = [];
    (window.SCREEN?.SCR || []).forEach(sc => sc.s.forEach(x => { if ((!window.ACCESS || ACCESS.see(x[3])) && (hit(x[1], q) || hit(sc.ar, q))) r.push({ g: L('شاشة', 'Screen'), t: `${sc.ar} ← ${x[1]}`, go: () => { location.hash = sc.k === 'dash' ? 'dash' : `${sc.k}/${x[0]}`; } }); }));
    list('customers').filter(c => hit(c.name, q) || hit(c.phone, q)).slice(0, 8).forEach(c => {
      const k = list('contracts').find(x => x.cust === c.id);
      r.push({ g: L('عميل', 'Customer'), t: `${c.name}${c.phone ? ' · ' + c.phone : ''}`, s: k ? `${k.pid} ${get('units', k.unit)?.code || ''}` : L('عميل محتمل', 'Lead'), go: () => k ? openContract(k.id) : (location.hash = 'sales/crm') });
    });
    list('units').filter(u => hit(u.code, q)).slice(0, 6).forEach(u => {
      const k = list('contracts').find(x => x.unit === u.id && x.status !== 'cancelled');
      r.push({ g: L('وحدة', 'Unit'), t: u.code, s: `${u.pid} · ${lab(UNIT_ST, u.status)}${k ? ' · ' + (get('customers', k.cust)?.name || '') : ''}`, go: () => k ? openContract(k.id) : (Q.upid = u.pid, location.hash = 'sales/units') });
    });
    list('contracts').filter(k => hit(k.doc, q)).slice(0, 5).forEach(k => r.push({ g: L('عقد', 'Contract'), t: `${k.doc} · ${get('customers', k.cust)?.name || ''}`, s: k.pid, go: () => openContract(k.id) }));
    list('txns').filter(t => hit(t.sn, q) || hit(t.doc, q) || (q.length > 3 && hit(t.party, q))).slice(0, 8).forEach(t => r.push({ g: t.dir === 'in' ? L('سند قبض', 'Receipt') : L('سند صرف', 'Payment'), t: `${t.sn || t.doc || ''} · ${N(t.amount)}`, s: `${String(t.date || '').split('-').reverse().join('/')} · ${t.party || ''}`, go: () => ACT.viewTx({ dataset: { id: t.id } }) }));
    list('vendors').filter(v => hit(v.name, q)).slice(0, 5).forEach(v => r.push({ g: L('مورد / مقاول', 'Vendor'), t: v.name, s: L('كشف حساب تفصيلي', 'Detailed statement'), go: () => ACT.vendorStmt({ dataset: { id: v.id } }) }));
    list('projects').filter(p => hit(p.id, q) || hit(p.name, q)).slice(0, 5).forEach(p => r.push({ g: L('مشروع', 'Project'), t: `${p.id} · ${p.name || ''}`, s: p.region || '', go: () => ACT.openProject({ dataset: { id: p.id } }) }));
    return r.slice(0, 30);
  }
  let cur = [], sel = 0;
  const draw = () => {
    out.hidden = !cur.length && !inp.value.trim();
    out.innerHTML = cur.length ? cur.map((x, i) => `<button type="button" class="qsi ${i === sel ? 'on' : ''}" data-i="${i}"><span class="pill">${esc(x.g)}</span> <b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</button>`).join('') : `<div class="note" style="padding:8px">${inp.value.trim().length < 2 ? L('اكتب حرفين على الأقل', 'Type at least two letters') : L('مفيش نتايج', 'No results')}</div>`;
  };
  const pick = i => { const x = cur[i]; if (!x) return; inp.value = ''; cur = []; out.hidden = true; inp.blur(); try { dlg().open && dlg().close(); } catch (e) {} x.go(); };
  let t; inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { cur = results(inp.value); sel = 0; draw(); }, 120); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(cur.length - 1, sel + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { pick(sel); e.preventDefault(); }
    else if (e.key === 'Escape') { inp.value = ''; cur = []; out.hidden = true; inp.blur(); }
  });
  out.addEventListener('mousedown', e => { const b = e.target.closest('[data-i]'); if (b) { e.preventDefault(); pick(+b.dataset.i); } });
  inp.addEventListener('blur', () => setTimeout(() => { out.hidden = true; }, 150));
  inp.addEventListener('focus', () => { if (cur.length) out.hidden = false; });
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inp.focus(); inp.select(); } });
})();
