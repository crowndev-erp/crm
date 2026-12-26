'use strict';
/* ================= 1) a filter bar on every table of every screen  2) report builder ================= */
/* ---------- table filter: search + project + date range + totals of what is shown ---------- */
const TF = {};
const tfKey = (i, t) => (location.hash || '#dash') + '|' + i + (t ? '|' + [...t.querySelectorAll('th')].map(h => h.textContent.trim()).join('/').slice(0, 80) : '');
const tfDate = s => { const m = String(s).match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
const tfNum = s => { const x = String(s).replace(/[,\s]/g, '').replace(/^−/, '-'); return /^-?\d+(\.\d+)?$/.test(x) && !/^-?0\d/.test(x) ? +x : null; };
function tfApply() {
  const view = document.getElementById('view'); if (!view) return;
  const pids = list('projects').map(p => p.id).filter(Boolean).sort((a, b) => b.length - a.length);
  [...view.querySelectorAll('table')].forEach((t, i) => {
    if (t.closest('dialog') || t.dataset.tfOn || t.dataset.nf != null) return;
    const body = [...t.querySelectorAll('tr')].filter(tr => tr.closest('table') === t && tr.querySelector('td') && !tr.closest('tfoot'));
    if (body.length < 6) return;
    t.dataset.tfOn = 1;
    const txt = body.map(tr => tr.innerText), hasP = pids.length && body.some((tr, k) => pids.some(p => txt[k].includes(p))), hasD = body.some((tr, k) => tfDate(txt[k]));
    const st = TF[tfKey(i, t)] || {}, bar = document.createElement('div');
    bar.className = 'bar tfbar'; bar.style.cssText = 'flex-wrap:wrap;gap:6px;margin:4px 0 6px';
    bar.innerHTML = `<input class="search" data-tf="q" placeholder="${L('فلتر الجدول…', 'Filter this table…')}" value="${esc(st.q || '')}" style="max-width:240px">
      ${hasP ? `<select data-tf="p" style="max-width:180px"><option value="">${L('كل المشروعات', 'All projects')}</option>${pids.filter(p => txt.some(x => x.includes(p))).sort().map(p => `<option ${st.p === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>` : ''}
      ${hasD ? `<label class="f" style="max-width:150px">${L('من', 'From')}<input type="date" data-tf="f" value="${esc(st.f || '')}"></label><label class="f" style="max-width:150px">${L('إلى', 'To')}<input type="date" data-tf="to" value="${esc(st.to || '')}"></label>` : ''}
      <span class="note" data-tf="n"></span>`;
    const host = t.closest('.tw, .tbl, .scroll') || t; host.parentNode.insertBefore(bar, host);
    const run = () => {
      const s = TF[tfKey(i, t)] || {}, q = nS(s.q || ''); let n = 0;
      body.forEach((tr, k) => {
        const x = txt[k], d = tfDate(x);
        const ok = (!q || nS(x).includes(q)) && (!hasP || !s.p || new RegExp(`(^|[^A-Za-z0-9])${s.p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`).test(x)) && (!hasD || !s.f || (d && d >= s.f)) && (!hasD || !s.to || (d && d <= s.to));   // a filter from another table on the same screen never hides rows it can't see
        tr.style.display = ok ? '' : 'none'; if (ok) n++;
      });
      bar.querySelector('[data-tf=n]').textContent = n === body.length ? `${N(n)} ${L('صف', 'rows')}` : `${L('معروض', 'showing')} ${N(n)} ${L('من', 'of')} ${N(body.length)}`;
      t.querySelectorAll('tr[data-tfx]').forEach(r => r.remove());
      if (n !== body.length && n) {
        const vis = body.filter(tr => tr.style.display !== 'none'), cols = Math.max(...body.map(tr => tr.children.length)), sums = [];
        for (let c = 1; c < cols; c++) { const raw = vis.map(tr => (tr.children[c]?.innerText || '').trim()), v = raw.map(tfNum), ne = raw.filter(x => x && x !== '—' && x !== '-'); if (ne.length && v.filter(x => x != null).length === ne.length && !/^(#|م)$/.test(t.querySelector('th')?.parentNode?.children[c]?.innerText?.trim() || '')) sums[c] = v.reduce((a, b) => a + (b || 0), 0); }
        if (sums.some(x => x != null)) { const tr = document.createElement('tr'); tr.dataset.tfx = 1; tr.style.fontWeight = '700'; const cls = c => (vis.find(r => r.children.length === cols)?.children[c]?.className || '');   // same alignment as the column it totals
          tr.innerHTML = Array.from({ length: cols }, (_, c) => `<td class="${c === 0 ? '' : esc(cls(c))}">${c === 0 ? L('إجمالي المعروض', 'Shown total') : sums[c] != null ? `<span class="num">${N(Math.round(sums[c] * 100) / 100)}</span>` : ''}</td>`).join(''); (body[body.length - 1].parentNode).appendChild(tr); }
      }
    };
    bar.addEventListener('input', e => { const k = e.target.dataset.tf; if (!k) return; TF[tfKey(i, t)] = { ...(TF[tfKey(i, t)] || {}), [k]: e.target.value }; run(); });
    bar.addEventListener('change', e => { const k = e.target.dataset.tf; if (!k) return; TF[tfKey(i, t)] = { ...(TF[tfKey(i, t)] || {}), [k]: e.target.value }; run(); });
    run();
  });
}
function hideNoPerm() {
  const v = document.getElementById('view'); if (!v) return;
  if (typeof canImport === 'function' && !canImport()) v.querySelectorAll('[data-act]').forEach(b => { if (/imp|import|tpl$/i.test(b.dataset.act) && !/impRun|impBack/.test(b.dataset.act)) b.remove(); });
  if (typeof canExport === 'function' && !canExport()) v.querySelectorAll('[data-act]').forEach(b => { if (/^(export|exp[A-Z]|dl[A-Z]|.*Pdf$|.*Xlsx$|backup|dlBackup)/.test(b.dataset.act)) b.remove(); });
}
{ const base = window.render; window.render = function () { const r = base.apply(this, arguments); try { hideNoPerm(); tfApply(); } catch (e) { console.error(e); } return r; }; }

/* ---------- report builder ---------- */
const RB_SRC = {
  txns: { ar: 'السندات (قبض وصرف)', en: 'Vouchers', rows: () => list('txns'), date: 'date', f: [
    ['date', 'التاريخ', 'd', t => t.date], ['dir', 'قبض / صرف', 't', t => t.dir === 'in' ? 'قبض' : 'صرف'], ['cat', 'البند', 't', t => strip(cat(t.cat))], ['sub', 'البند الفرعي', 't', t => t.sub], ['pid', 'المشروع', 't', t => t.pid], ['party', 'الطرف', 't', t => t.party],
    ['acc', 'الخزينة / البنك', 't', t => get('accounts', t.acc)?.name], ['method', 'الطريقة', 't', t => METHODS[t.method]?.[0] || t.method], ['amount', 'المبلغ', 'n', t => +t.amount || 0], ['in', 'قبض', 'n', t => t.dir === 'in' ? +t.amount || 0 : 0], ['out', 'صرف', 'n', t => t.dir === 'out' ? +t.amount || 0 : 0],
    ['st', 'الحالة', 't', t => ({ approved: 'معتمد', draft: 'مسودة', pending_pm: 'عند مدير المشروع', rejected: 'مرفوض', cancelled: 'ملغي' })[t.st] || t.st || 'مسودة'], ['doc', 'رقم المستند', 't', t => t.sn || t.doc], ['mat', 'الخامة', 't', t => t.mat], ['qty', 'الكمية', 'n', t => +t.qty || 0], ['vendor', 'المورد / المقاول', 't', t => get('vendors', t.vendor)?.name], ['month', 'الشهر', 't', t => String(t.date || '').slice(0, 7)], ['year', 'السنة', 't', t => String(t.date || '').slice(0, 4)], ['note', 'ملاحظات', 't', t => t.note]] },
  inst: { ar: 'الأقساط', en: 'Instalments', rows: () => list('contracts').filter(c => c.status !== 'cancelled').flatMap(c => (c.inst || []).map((i, n) => ({ ...i, c, n }))), date: 'd', f: [
    ['d', 'تاريخ الاستحقاق', 'd', x => x.d], ['pid', 'المشروع', 't', x => x.c.pid], ['unit', 'الوحدة', 't', x => get('units', x.c.unit)?.code], ['cust', 'العميل', 't', x => get('customers', x.c.cust)?.name], ['k', 'النوع', 't', x => KINDS[x.k]?.[0] || x.k],
    ['a', 'المبلغ', 'n', x => +x.a || 0], ['st', 'الحالة', 't', x => INST_ST[instStatus(x)]?.[0] || ''], ['paid', 'المحصّل', 'n', x => x.s === 'paid' ? +x.a || 0 : 0], ['open', 'غير المحصّل', 'n', x => x.s === 'paid' ? 0 : +x.a || 0], ['pd', 'تاريخ التحصيل', 'd', x => x.pd], ['ins', 'أداة السداد', 't', x => INSTR[x.ins]?.[0] || ''], ['month', 'شهر الاستحقاق', 't', x => String(x.d || '').slice(0, 7)], ['year', 'سنة الاستحقاق', 't', x => String(x.d || '').slice(0, 4)]] },
  contracts: { ar: 'العقود', en: 'Contracts', rows: () => list('contracts'), date: 'date', f: [
    ['date', 'تاريخ العقد', 'd', c => c.date], ['pid', 'المشروع', 't', c => c.pid], ['unit', 'الوحدة', 't', c => get('units', c.unit)?.code], ['cust', 'العميل', 't', c => get('customers', c.cust)?.name], ['phone', 'الموبايل', 't', c => get('customers', c.cust)?.phone],
    ['total', 'قيمة العقد', 'n', c => contractStats(c).total], ['paid', 'المحصّل', 'n', c => contractStats(c).paid], ['rest', 'المتبقي', 'n', c => contractStats(c).rest], ['overdue', 'المتأخر', 'n', c => contractStats(c).overdue], ['status', 'الحالة', 't', c => c.status === 'cancelled' ? 'مفسوخ' : c.delivered ? 'تم التسليم' : 'ساري'], ['year', 'سنة العقد', 't', c => String(c.date || '').slice(0, 4)]] },
  units: { ar: 'الوحدات', en: 'Units', rows: () => list('units'), f: [
    ['pid', 'المشروع', 't', u => u.pid], ['code', 'الوحدة', 't', u => u.code], ['floor', 'الدور', 't', u => u.floor], ['area', 'المساحة', 'n', u => +u.area || 0], ['ppm', 'سعر المتر', 'n', u => +u.ppm || 0], ['price', 'السعر', 'n', u => (+u.area || 0) * (+u.ppm || 0)], ['status', 'الحالة', 't', u => ({ available: 'متاح', reserved: 'محجوز', sold: 'مباع' })[u.status] || u.status], ['cust', 'العميل', 't', u => get('customers', list('contracts').find(c => c.unit === u.id && c.status !== 'cancelled')?.cust)?.name]] },
  certs: { ar: 'المستخلصات وفواتير الموردين', en: 'Certificates', rows: () => list('certs'), date: 'date', f: [
    ['date', 'التاريخ', 'd', x => x.date], ['pid', 'المشروع', 't', x => x.pid], ['vendor', 'المقاول / المورد', 't', x => get('vendors', x.vendor)?.name], ['kind', 'النوع', 't', x => x.kind === 'po' ? 'فاتورة مورد' : 'مستخلص'], ['stage', 'المرحلة', 't', x => x.stage], ['cat', 'نوع الشغل', 't', x => x.cat], ['gross', 'القيمة', 'n', x => +x.gross || 0], ['ret', 'المحتجز', 'n', x => +x.retA || 0], ['net', 'الصافي', 'n', x => (+x.gross || 0) + (+x.vatA || 0) - (+x.retA || 0) - (+x.whtA || 0)], ['st', 'الحالة', 't', x => x.st === 'approved' ? 'معتمد' : x.st || 'مسودة'], ['doc', 'رقم', 't', x => x.doc]] },
  cheques: { ar: 'الشيكات', en: 'Cheques', rows: () => list('cheques'), date: 'due', f: [
    ['due', 'الاستحقاق', 'd', q => q.due], ['dir', 'وارد / صادر', 't', q => q.dir === 'in' ? 'وارد' : 'صادر'], ['no', 'رقم الشيك', 't', q => q.no], ['bank', 'البنك', 't', q => q.bank], ['party', 'الطرف', 't', q => q.party], ['pid', 'المشروع', 't', q => q.pid], ['amount', 'المبلغ', 'n', q => +q.amount || 0], ['status', 'الحالة', 't', q => CHQ_ST[q.status]?.[0] || q.status]] },
  stock: { ar: 'حركة المخازن', en: 'Store moves', rows: () => stockMoves(''), date: 'd', f: [
    ['d', 'التاريخ', 'd', x => x.d], ['pid', 'المشروع', 't', x => x.pid], ['mat', 'الخامة', 't', x => x.mat], ['uom', 'الوحدة', 't', x => x.uom], ['k', 'الحركة', 't', x => ({ buy: 'شراء', issue: 'صرف', xferIn: 'تحويل وارد', xferOut: 'تحويل صادر', retIn: 'رد وارد', retOut: 'رد صادر', adj: 'تسوية' })[x.k] || x.k], ['q', 'الكمية', 'n', x => +x.q || 0], ['v', 'القيمة', 'n', x => +x.v || 0], ['t', 'البيان', 't', x => x.t]] },
  employees: { ar: 'الموظفين والمرتبات', en: 'Employees', rows: () => list('employees'), f: [
    ['name', 'الاسم', 't', e => e.name], ['ecode', 'كود الموظف', 't', e => e.ecode || e.code], ['job', 'الوظيفة', 't', e => e.job], ['dept', 'القسم', 't', e => e.dept], ['vpid', 'مشروع المتغير', 't', e => e.vpid], ['basic', 'الأساسي', 'n', e => +e.basic || 0], ['varPay', 'المتغير', 'n', e => +e.varPay || 0], ['total', 'الإجمالي', 'n', e => (+e.basic || 0) + (+e.varPay || 0)], ['insWage', 'الأجر التأميني', 'n', e => +e.insWage || 0], ['active', 'الحالة', 't', e => e.active === false ? 'انتهت خدمته' : 'على رأس العمل']] } };
const strip = h => String(h ?? '').replace(/<[^>]+>/g, '');
const RB_OPS = [['eq', '='], ['ne', '≠'], ['has', 'فيه'], ['gt', '>'], ['lt', '<'], ['ge', '≥'], ['le', '≤'], ['empty', 'فاضي'], ['full', 'مش فاضي']];
const rbDef = () => Q.rb || (Q.rb = { src: 'txns', cols: ['date', 'cat', 'pid', 'party', 'in', 'out'], flt: [], grp: '', sort: '', desc: false, from: '', to: '', name: '' });
function rbRun(d) {
  const S0 = RB_SRC[d.src]; if (!S0) return { rows: [], cols: [] };
  const F = Object.fromEntries(S0.f.map(x => [x[0], x])), cols = d.cols.filter(k => F[k]);
  let rows = S0.rows();
  if (S0.date && (d.from || d.to)) rows = rows.filter(r => { const v = r[S0.date] || ''; return (!d.from || v >= d.from) && (!d.to || v <= d.to); });
  for (const f of d.flt) { const g = F[f.k]; if (!g) continue; const v = f.v, num = g[2] === 'n';
    rows = rows.filter(r => { const x = g[3](r), xs = nS(strip(x ?? '')), vs = nS(v ?? ''), xn = +x, vn = +v;
      switch (f.op) { case 'eq': return num ? xn === vn : xs === vs; case 'ne': return num ? xn !== vn : xs !== vs; case 'has': return xs.includes(vs); case 'gt': return num ? xn > vn : xs > vs; case 'lt': return num ? xn < vn : xs < vs; case 'ge': return num ? xn >= vn : xs >= vs; case 'le': return num ? xn <= vn : xs <= vs; case 'empty': return !xs; case 'full': return !!xs; } return true; }); }
  let out = rows.map(r => Object.fromEntries(cols.map(k => [k, F[k][3](r)])));
  if (d.grp && F[d.grp]) {
    const by0 = {}; rows.forEach((r, i) => { const k = strip(F[d.grp][3](r) ?? '') || '—'; (by0[k] = by0[k] || []).push(out[i]); });
    const gc = [d.grp, ...cols.filter(k => k !== d.grp && F[k][2] === 'n')];
    out = Object.entries(by0).map(([k, a]) => ({ [d.grp]: k, ...Object.fromEntries(gc.slice(1).map(c => [c, sum(a, x => +x[c] || 0)])), __n: a.length }));
    return { rows: rbSort(out, d, F), cols: gc, F, grouped: true };
  }
  return { rows: rbSort(out, d, F), cols, F };
}
const rbSort = (rows, d, F) => { if (!d.sort || !F[d.sort]) return rows; const n = F[d.sort][2] === 'n'; return [...rows].sort((a, b) => { const x = a[d.sort], y = b[d.sort]; const r = n ? (+x || 0) - (+y || 0) : String(x ?? '').localeCompare(String(y ?? ''), 'ar'); return d.desc ? -r : r; }); };
VIEWS.rb = {
  t: ['<b>مُنشئ التقارير</b>', '<b>Report builder</b>'],
  render() {
    const d = rbDef(), S0 = RB_SRC[d.src], saved = S.settings?.reports?.list || [];
    const R = rbRun(d), F = R.F || {};
    const fOpt = (sel, only) => S0.f.filter(x => !only || x[2] === only).map(x => `<option value="${x[0]}" ${sel === x[0] ? 'selected' : ''}>${esc(x[1])}</option>`).join('');
    const cell = (k, v) => { const t = F[k]?.[2]; return t === 'n' ? td(N(Math.round((+v || 0) * 100) / 100), 1) : t === 'd' ? td(D(v)) : td(esc(strip(v ?? ''))); };
    return `<div class="card"><h2>${L('التقارير المحفوظة', 'Saved reports')}</h2>${saved.length ? `<div class="bar" style="flex-wrap:wrap;gap:6px">${saved.map(r => `<span style="display:inline-flex;gap:2px"><button class="btn sm" data-act="rbOpen" data-id="${esc(r.id)}">${esc(r.name)}</button><button class="btn sm ghost" data-act="rbDel" data-id="${esc(r.id)}" title="${L('حذف', 'Delete')}">✕</button></span>`).join('')}</div>` : `<p class="note">${L('لسه مفيش. اعمل تقرير تحت ودوس «حفظ التقرير» عشان يفضل هنا ليك ولزمايلك.', 'None yet.')}</p>`}</div>
    <div class="card"><h2>${L('تعريف التقرير', 'Report definition')}</h2>
      <div class="bar" style="flex-wrap:wrap;gap:8px"><label class="f" style="max-width:240px">${L('مصدر البيانات', 'Data source')}<select data-chg="rbSrc">${Object.entries(RB_SRC).map(([k, v]) => `<option value="${k}" ${d.src === k ? 'selected' : ''}>${L(v.ar, v.en)}</option>`).join('')}</select></label>
        ${S0.date ? `<label class="f" style="max-width:160px">${L('من تاريخ', 'From')}<input type="date" value="${esc(d.from)}" data-chg="rbFrom"></label><label class="f" style="max-width:160px">${L('إلى', 'To')}<input type="date" value="${esc(d.to)}" data-chg="rbTo"></label>` : ''}
        <label class="f" style="max-width:220px">${L('تجميع حسب', 'Group by')}<select data-chg="rbGrp"><option value="">${L('— من غير تجميع —', '— none —')}</option>${fOpt(d.grp, 't')}</select></label>
        <label class="f" style="max-width:200px">${L('ترتيب حسب', 'Sort by')}<select data-chg="rbSort"><option value="">—</option>${fOpt(d.sort)}</select></label>
        <label class="f" style="max-width:130px">${L('الاتجاه', 'Order')}<select data-chg="rbDesc">${opt([['', L('تصاعدي', 'Ascending')], ['1', L('تنازلي', 'Descending')]], d.desc ? '1' : '')}</select></label></div>
      <div class="f wide"><span>${L('الأعمدة (اختار اللي عايزه يظهر)', 'Columns')}</span><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px">${S0.f.map(x => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-chg="rbCol" value="${x[0]}" ${d.cols.includes(x[0]) ? 'checked' : ''}> ${esc(x[1])}</label>`).join('')}</div></div>
      <div style="margin-top:10px"><b>${L('شروط', 'Conditions')}</b> ${d.flt.map((f, i) => `<div class="bar" style="gap:6px;margin:4px 0"><select data-chg="rbFk" data-i="${i}" style="max-width:200px">${fOpt(f.k)}</select><select data-chg="rbFo" data-i="${i}" style="max-width:110px">${RB_OPS.map(([k, t]) => `<option value="${k}" ${f.op === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${['empty', 'full'].includes(f.op) ? '' : `<input data-chg="rbFv" data-i="${i}" value="${esc(f.v || '')}" style="max-width:200px" list="rbl${i}"><datalist id="rbl${i}">${[...new Set(S0.rows().map(r => strip((S0.f.find(x => x[0] === f.k) || [])[3]?.(r) ?? '')).filter(Boolean))].slice(0, 200).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`}<button class="btn sm ghost" data-act="rbFdel" data-i="${i}">✕</button></div>`).join('')}
        <button class="btn sm" data-act="rbFadd">${L('+ شرط', '+ Condition')}</button></div>
      <div class="bar" style="margin-top:10px"><input data-chg="rbName" value="${esc(d.name || '')}" placeholder="${L('اسم التقرير', 'Report name')}" style="max-width:260px"><button class="btn pri" data-act="rbSave">${L('حفظ التقرير', 'Save report')}</button><button class="btn ghost" data-act="rbNew">${L('تقرير جديد', 'New report')}</button><span class="grow"></span><span class="note">${N(R.rows.length)} ${R.grouped ? L('مجموعة', 'groups') : L('صف', 'rows')} — ${L('صدّره من زرار «تصدير Excel» أو «طباعة PDF» فوق', 'export with the buttons above')}</span></div></div>
    <div class="card"><h2>${esc(d.name || L('نتيجة التقرير', 'Result'))}</h2>${R.rows.length ? table([...R.cols.map(k => ({ h: F[k]?.[1] || k, n: F[k]?.[2] === 'n' ? 1 : 0 })), ...(R.grouped ? [{ h: L('عدد', 'Count'), n: 1 }] : [])],
      R.rows.slice(0, 2000).map(r => `<tr>${R.cols.map(k => cell(k, r[k])).join('')}${R.grouped ? td(N(r.__n), 1) : ''}</tr>`),
      `${R.cols.map((k, i) => F[k]?.[2] === 'n' ? td(`<b>${N(Math.round(sum(R.rows, r => +r[k] || 0) * 100) / 100)}</b>`, 1) : td(i ? '' : `<b>${L('الإجمالي', 'Total')}</b>`)).join('')}${R.grouped ? td(`<b>${N(sum(R.rows, r => r.__n))}</b>`, 1) : ''}`, 'stack') + (R.rows.length > 2000 ? `<p class="note">${L('معروض أول 2000 صف — ضيّق بالشروط أو استخدم التجميع', 'First 2000 rows shown')}</p>` : '') : empty(L('مفيش نتايج بالشروط دي', 'No results'))}</div>`;
  }
};
const rbSet = (k, v) => { Q.rb = { ...rbDef(), [k]: v }; render(); };
ACT.rbSrc = el => { const s = RB_SRC[el.value]; Q.rb = { ...rbDef(), src: el.value, cols: s.f.slice(0, 6).map(x => x[0]), flt: [], grp: '', sort: '' }; render(); };
ACT.rbFrom = el => rbSet('from', el.value); ACT.rbTo = el => rbSet('to', el.value); ACT.rbGrp = el => rbSet('grp', el.value); ACT.rbSort = el => rbSet('sort', el.value); ACT.rbDesc = el => rbSet('desc', !!el.value); ACT.rbName = el => { rbDef().name = el.value; };
ACT.rbCol = el => { const d = rbDef(), S0 = RB_SRC[d.src], set = new Set(d.cols); el.checked ? set.add(el.value) : set.delete(el.value); rbSet('cols', S0.f.map(x => x[0]).filter(k => set.has(k))); };
ACT.rbFadd = () => { const d = rbDef(); rbSet('flt', [...d.flt, { k: RB_SRC[d.src].f[0][0], op: 'has', v: '' }]); };
ACT.rbFdel = el => { const d = rbDef(); rbSet('flt', d.flt.filter((_, i) => i !== +el.dataset.i)); };
['k', 'o', 'v'].forEach(x => ACT['rbF' + x] = el => { const d = rbDef(), f = d.flt.map(y => ({ ...y })); f[+el.dataset.i][x === 'o' ? 'op' : x] = el.value; rbSet('flt', f); });
ACT.rbNew = () => { delete Q.rb; render(); };
ACT.rbOpen = (el, e) => { e?.preventDefault?.(); const r = (S.settings?.reports?.list || []).find(x => x.id === el.dataset.id); if (r) { Q.rb = { ...JSON.parse(JSON.stringify(r.def)), name: r.name, rid: r.id }; render(); } };
ACT.rbSave = async () => {
  const d = rbDef(), name = (document.querySelector('[data-chg=rbName]')?.value || d.name || '').trim(); if (!name) return toast(L('اكتب اسم للتقرير', 'Enter a name'));
  const cur = S.settings?.reports || {}, ls = [...(cur.list || [])], id = d.rid && ls.some(x => x.id === d.rid) ? d.rid : uid('rp'), { name: _n, rid: _r, ...def } = d;
  const it = { id, name, def, by: ME.id || '', at: new Date().toISOString() }, i = ls.findIndex(x => x.id === id); i >= 0 ? ls[i] = it : ls.push(it);
  if (await save('settings', 'reports', { list: ls }, 'report-save')) { Q.rb = { ...d, name, rid: id }; toast(L('اتحفظ التقرير ✓', 'Saved ✓')); render(); }
};
ACT.rbDel = async (el, e) => { e?.preventDefault?.(); const ls = (S.settings?.reports?.list || []); const r = ls.find(x => x.id === el.dataset.id); if (!r || !(await askYesNo(L(`تحذف تقرير «${r.name}»؟`, 'Delete?')))) return; await save('settings', 'reports', { list: ls.filter(x => x.id !== r.id) }, 'report-delete'); };
