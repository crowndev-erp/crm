'use strict';
/* ================= partner statement: everything one partner received / paid in, and what is still due to him, per project =================
   opened by clicking a partner's name on «الشركاء والأرباح» (matrix or project statement) */
function pstData(pid0) {
  const projs = list('projects').filter(p => (p.shares || []).some(s => s.partner === pid0) || PTX().some(t => t.pid === p.id && t.cat === 'partners' && t.partner === pid0));
  const per = projs.map(p => { const r = partnerRows(p.id).find(x => x.partner === pid0) || { pct: 0, dep: 0, wd: 0, share: 0, bal: 0 }; return { pid: p.id, name: p.name || p.id, ...r }; })
    .sort((a, b) => a.pid.localeCompare(b.pid));
  const mv = PTX().filter(t => t.cat === 'partners' && t.partner === pid0).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { per, mv };
}
ACT.partnerStmt = el => {
  const id = el.dataset.p, who = get('partners', id)?.name || id, { per, mv } = pstData(id);
  const tot = k => sum(per, r => r[k]);
  const accN = t => get('accounts', t.acc)?.name || t.acc || '';
  const body = `<p class="sub">${L('النصيب = نسبته × صافي التدفق التشغيلي للمشروع لحد النهارده (بعد عمولة الشركة ومصروفات الإدارة وحصة مالك الأرض). المتبقي له = نصيبه + اللي دفعه − اللي استلمه. رقم بالسالب = هو اللي عليه.', 'Share = % × project operating net to date. Due = share + paid in − received. Negative = he owes.')}</p>
    <div class="kpis" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:10px 0">
      <div class="card" style="margin:0"><div class="sub">${L('نصيبه من المشروعات', 'His share')}</div><b class="num">${N(tot('share'))}</b></div>
      <div class="card" style="margin:0"><div class="sub">${L('استلم (مسحوبات)', 'Received')}</div><b class="num">${N(tot('wd'))}</b></div>
      <div class="card" style="margin:0"><div class="sub">${L('دفع (إيداعات)', 'Paid in')}</div><b class="num">${N(tot('dep'))}</b></div>
      <div class="card" style="margin:0"><div class="sub">${L('المتبقي له', 'Still due to him')}</div><b class="num ${tot('bal') < 0 ? 'bad' : ''}">${N(tot('bal'))}</b></div></div>
    <h3>${L('حسب المشروع', 'By project')}</h3>
    ${table([{ h: L('المشروع', 'Project') }, { h: '%', n: 1 }, { h: L('نصيبه', 'Share'), n: 1 }, { h: L('استلم', 'Received'), n: 1 }, { h: L('دفع', 'Paid in'), n: 1 }, { h: L('المتبقي له', 'Due'), n: 1 }],
      per.map(r => `<tr>${td(`<b>${esc(r.pid)}</b> <span class="mut">${esc(r.name !== r.pid ? r.name : '')}</span>`)}${td(`<span class="num">${P(r.pct)}</span>`, 1)}${td(M(r.share), 1)}${td(M(r.wd), 1)}${td(M(r.dep), 1)}${td(`<span class="num ${r.bal < 0 ? 'bad' : ''}">${N(r.bal)}</span>`, 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td(M(tot('share')), 1)}${td(M(tot('wd')), 1)}${td(M(tot('dep')), 1)}${td(`<b class="num">${N(tot('bal'))}</b>`, 1)}`, 'stack')}
    <h3 style="margin-top:14px">${L('كل الحركات', 'All movements')} <small>${N(mv.length)}</small></h3>
    ${mv.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('المشروع', 'Project') }, { h: L('النوع', 'Type') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الخزينة / البنك', 'Account') }, { h: L('مستند', 'Doc') }, { h: L('البيان', 'Note') }],
      mv.map(t => `<tr>${td(D(t.date))}${td(esc(t.pid || ''))}${td(t.dir === 'out' ? `<span class="pill">${L('استلم', 'Received')}</span>` : `<span class="pill ok">${L('دفع', 'Paid in')}</span>`)}${td(M(egp(t)), 1)}${td(esc(accN(t)))}${td(esc(t.doc || ''))}${td(esc([t.sub, t.note].filter(Boolean).join(' — ')))}</tr>`), '', 'stack')
      : `<p class="mut">${L('مفيش حركات مسحوبات أو إيداعات مسجلة للشريك ده.', 'No movements recorded for this partner.')}</p>`}`;
  modal(L('كشف حساب الشريك: ', 'Partner statement: ') + esc(who), body, `<button class="btn" type="button" data-xl>${L('تنزيل Excel', 'Download Excel')}</button>`, f => {
    dlg().classList.add('wide'); f.querySelector('[data-xl]').onclick = () => {
      try {
        const wb = XLSX.utils.book_new();
        const a1 = [['المشروع', 'النسبة %', 'نصيبه', 'استلم', 'دفع', 'المتبقي له'], ...per.map(r => [r.pid, r.pct, Math.round(r.share), Math.round(r.wd), Math.round(r.dep), Math.round(r.bal)]), ['الإجمالي', '', Math.round(tot('share')), Math.round(tot('wd')), Math.round(tot('dep')), Math.round(tot('bal'))]];
        const a2 = [['التاريخ', 'المشروع', 'النوع', 'المبلغ', 'الخزينة / البنك', 'مستند', 'البيان'], ...mv.map(t => [t.date || '', t.pid || '', t.dir === 'out' ? 'استلم' : 'دفع', Math.round(egp(t)), accN(t), t.doc || '', [t.sub, t.note].filter(Boolean).join(' — ')])];
        const s1 = XLSX.utils.aoa_to_sheet(a1), s2 = XLSX.utils.aoa_to_sheet(a2); s1['!rtl'] = s2['!rtl'] = true;
        wb.Workbook = { Views: [{ RTL: true }] };
        XLSX.utils.book_append_sheet(wb, s1, 'حسب المشروع'); XLSX.utils.book_append_sheet(wb, s2, 'الحركات');
        XLSX.writeFile(wb, `كشف شريك - ${who}.xlsx`);
      } catch (e) { toast(L('تعذر التنزيل', 'Download failed')); }
    };
  });
};
