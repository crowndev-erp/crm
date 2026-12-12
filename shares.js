'use strict';
/* ================= EDIT PARTNER SHARES PER PROJECT (with history) ================= */
ACT.editShares = el => {
  const pid = el.dataset.id, p = get('projects', pid); if (!p) return toast(L('اختار المشروع', 'Pick a project'));
  if (!CAN.approve) return toast(L('تعديل نسب الشركاء للمدير المالي / المراجع فقط', 'Only the finance manager / reviewer can change shares'));
  const ps = list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const popt = v => `<option value="">${L('— اختر الشريك —', '— partner —')}</option>` + ps.map(x => `<option value="${esc(x.id)}" ${x.id === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const row = (s = {}) => `<div class="shr" style="display:flex;gap:8px;align-items:center;margin:6px 0"><select name="sp" style="flex:1">${popt(s.partner)}</select><input name="sv" type="number" step="0.01" min="0" max="100" value="${s.pct ?? ''}" style="width:110px" aria-label="%"><span>%</span><button type="button" class="btn sm" data-rm aria-label="${L('حذف', 'Remove')}">✕</button></div>`;
  const hist = (p.shareHist || []).slice().reverse();
  modal(`${L('تعديل نسب الشركاء', 'Edit partner shares')} — ${esc(p.id)}`, `<p class="sub">${esc(p.name || '')}</p>
    <div id="shrows">${(p.shares || []).map(row).join('') || row()}</div>
    <div class="bar"><button type="button" class="btn sm" data-add>${L('+ إضافة شريك', '+ Add partner')}</button><span class="grow"></span><b>${L('الإجمالي', 'Total')}: <span id="shtot" class="num"></span></b></div>
    <div class="fg">${fld('from', L('تسري من تاريخ', 'Effective from'), TODAY, 'date')}${fld('why', L('سبب التعديل (إلزامي)', 'Reason (required)'), '', 'text', 'wide')}</div>
    <p class="note">${L('المجموع لازم يكون 100%. النسب الجديدة بتتطبق على توزيع الأرباح والتقارير؛ والنسب القديمة بتتحفظ في السجل تحت.', 'Must total 100%. New shares apply to profit split and reports; old ones are kept in the history below.')}</p>
    ${hist.length ? `<details><summary>${L('سجل التعديلات السابقة', 'Previous changes')} (${hist.length})</summary>${table([{ h: L('من تاريخ', 'From') }, { h: L('النسب', 'Shares') }, { h: L('السبب', 'Reason') }], hist.map(h => `<tr>${td(D(h.from))}${td((h.shares || []).map(s => `${esc(get('partners', s.partner)?.name || s.partner)} ${P(s.pct)}`).join('، '))}${td(esc(h.why || ''))}</tr>`))}</details>` : ''}`,
    `<button class="btn pri" data-ok>${L('حفظ النسب', 'Save shares')}</button>`, f => {
      const box = f.querySelector('#shrows');
      const read = () => [...box.querySelectorAll('.shr')].map(r => ({ partner: r.querySelector('[name=sp]').value, pct: Math.round((+r.querySelector('[name=sv]').value || 0) * 100) / 100 })).filter(s => s.partner || s.pct);
      const tot = () => { const t = sum(read(), s => s.pct), el2 = f.querySelector('#shtot'); el2.textContent = P(t); el2.className = 'num ' + (Math.abs(t - 100) > .01 ? 'bad' : ''); };
      const bind = () => box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { b.closest('.shr').remove(); tot(); });
      f.querySelector('[data-add]').onclick = () => { box.insertAdjacentHTML('beforeend', row()); bind(); };
      box.addEventListener('input', tot); box.addEventListener('change', tot); bind(); tot();
      f.querySelector('[data-ok]').onclick = async () => {
        const sh = read(), o = readForm(f), ids = sh.map(s => s.partner);
        if (sh.some(s => !s.partner)) return toast(L('اختار الشريك في كل سطر', 'Choose a partner on every line'));
        if (sh.some(s => !(s.pct > 0))) return toast(L('كل نسبة لازم تكون أكبر من صفر', 'Each share must be above zero'));
        if (new Set(ids).size !== ids.length) return toast(L('الشريك متكرر', 'A partner is repeated'));
        if (Math.abs(sum(sh, s => s.pct) - 100) > .01) return toast(L('مجموع النسب لازم يساوي 100%', 'Shares must total 100%'));
        if (!String(o.why || '').trim()) return toast(L('اكتب سبب التعديل', 'Enter the reason'));
        const cur = get('projects', pid), { id: _i, by: _b, at: _a, ...d } = cur;
        const shareHist = [...(cur.shareHist || []), { from: cur.sharesFrom || '', to: o.from, shares: cur.shares || [], why: o.why, by: ME.id || '', at: new Date().toISOString() }];
        if (await save('projects', pid, { ...d, shares: sh, sharesFrom: o.from, shareHist }, 'edit-shares')) { dlg().close(); toast(L('تم تعديل نسب الشركاء', 'Partner shares updated')); }
      };
    });
};
ACT.shPick = el => { if (el.value) ACT.editShares({ dataset: { id: el.value } }); el.value = ''; };
