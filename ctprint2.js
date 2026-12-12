'use strict';
/* ================= contract template screen + per-contract editor with fixed text and open fields =================
   template: settings.ctpl  {…, clauses:[{id, h, t, al:'right'|'center', b:bool}], hist:[{by, at, id, h, before, after}]}
   contract: contracts.print {clauses?, vals:{field: value}, st, ap, edits:[{by, at, id, before, after, why}], printed} */
{ const base = ctVals; ctVals = function (c) { const V = base(c), o = c?.print?.vals || {}; for (const k of Object.keys(o)) if (o[k] !== '' && o[k] != null && k !== 'schedule') V[k] = o[k]; return V; }; }
const ctSysVals = c => { const keep = c.print; try { return ctVals({ ...c, print: { ...(keep || {}), vals: {} } }); } finally { } };
{ const base = ctState; ctState = function (c) { const s = base(c); const o = c?.print?.vals || {}, sys = ctSysVals(c), vm = Object.keys(o).filter(k => o[k] !== '' && String(o[k]) !== String(sys[k] ?? '')); if (vm.length && s.st !== 'approved' && s.st !== 'changed') { s.mod = [...s.mod, ...vm.map(k => 'v:' + k)]; } return s; }; }
ctBlocks = function (c) {
  const T = CTPL(), V = ctVals(c), P = c.print || {}, cls = P.clauses || T.clauses, out = [`<h2 style="text-align:center;font-size:${T.size + 4}px;margin:0 0 4px;font-weight:700">${esc(T.title)}</h2><p style="text-align:center;margin:0 0 12px">${L('رقم', 'No.')} ${esc(V.docNo)}</p>`];
  const para = (t, al) => `<p style="margin:0;white-space:pre-wrap;text-align:${al === 'center' ? 'center' : 'justify'}">${ctFill(esc(t), V, true)}</p>`;
  for (const x of cls) {
    const parts = String(x.t).split('{{schedule}}'), al = x.al || 'right';
    out.push(`<div style="margin:0 0 ${parts.length > 1 ? 4 : 10}px"><p style="margin:0 0 3px;font-weight:${x.b === false ? 400 : 700};text-align:${al === 'center' ? 'center' : 'right'}">${esc(x.h)}</p>${parts[0].trim() ? para(parts[0], al) : ''}</div>`);
    if (parts.length > 1) {
      out.push(ctRow(['م', 'البيان', 'تاريخ الاستحقاق', 'المبلغ'], true));
      V.schedule.forEach((i, n) => out.push(ctRow([n + 1, esc(KINDS[i.k]?.[0] || ''), dAr(i.d), N(i.a)])));
      out.push(ctRow(['', '<b>الإجمالي</b>', '', `<b>${N(sum(V.schedule, i => +i.a))}</b>`]));
      const rest = parts.slice(1).join('').trim(); out.push(`<div style="margin:6px 0 10px">${rest ? para(rest, al) : ''}</div>`);
    }
  }
  return out;
};
const ctUsed = cls => [...new Set(cls.flatMap(x => [...String(x.t).matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1])))].filter(k => k !== 'schedule');
const ctHl = (t, V) => esc(t).replace(/\{\{(\w+)\}\}/g, (m, k) => k === 'schedule' ? `<span style="background:#FFF4D6;border-radius:4px;padding:0 4px">[${L('جدول الأقساط', 'schedule')}]</span>` : `<span style="background:#FFF4D6;border-radius:4px;padding:0 4px" title="${esc((CT_VARS.find(v => v[0] === k) || [])[1] || k)}">${esc(String(V[k] ?? m))}</span>`);
/* ---------- per-contract editor: fixed text read-only, open fields editable, «edit text» with before / after ---------- */
ACT.ctPrint = el => {
  const c = get('contracts', el.dataset.id); if (!c) return;
  const T = CTPL(), P = c.print || {}, cls = (P.clauses || T.clauses).map(x => ({ ...x })), vals = { ...(P.vals || {}) }, edits = [...(P.edits || [])];
  const sys = ctSysVals(c), V = () => ({ ...sys, ...Object.fromEntries(Object.entries(vals).filter(([, v]) => v !== '' && v != null)) });
  const st = ctState(c), used = ctUsed(cls);
  const banner = st.st === 'changed' ? `<div class="alert bad"><b>⚠ ${L('بيانات العقد اتغيرت بعد الاعتماد', 'Changed after approval')}</b> — ${L('لازم اعتماد تاني قبل الطباعة.', 'Re-approve before printing.')}</div>`
    : st.mod.length && st.st !== 'approved' ? `<div class="alert warn"><b>⚠ ${L('العقد ده فيه تعديلات عن النموذج أو عن بيانات النظام', 'This contract differs from the template or system data')}</b> — ${L('لازم يتعتمد من المالك أو المدير قبل الطباعة.', 'Needs approval before printing.')}</div>`
    : st.st === 'approved' ? `<div class="alert g">${L('معتمد للطباعة', 'Approved for printing')} — ${esc(uname(P.ap?.by) || '')}</div>` : '';
  modal(`${L('عقد البيع', 'Sale contract')} — ${esc(sys.customer)} · ${esc(sys.unit)}`, `${banner}
    <div class="card"><h2>${L('البيانات المتغيرة في العقد', 'Open fields')}</h2><p class="note">${L('جاية من بيانات العميل والوحدة والأقساط. لو غيّرت أي خانة عن بيانات النظام العقد هيحتاج اعتماد.', 'Filled from the system; changing one needs approval.')}</p>
      <div class="fg">${used.map(k => `<label class="f">${esc((CT_VARS.find(v => v[0] === k) || [])[1] || k)}<input data-v="${k}" value="${esc(vals[k] ?? '')}" placeholder="${esc(String(sys[k] ?? ''))}"></label>`).join('')}</div></div>
    <div id="ctCl">${cls.map((x, n) => `<div class="card" data-cl="${esc(x.id)}" style="padding:10px 12px"><div class="bar" style="margin:0 0 6px"><b style="flex:1;text-align:${x.al === 'center' ? 'center' : 'start'}">${n + 1}. ${esc(x.h)}</b>${edits.some(e => e.id === x.id) ? `<span class="pill warn">${L('نص متعدّل', 'Text edited')}</span>` : ''}<button class="btn sm ghost" type="button" data-ed>${L('تعديل النص', 'Edit text')}</button></div><div class="ctv" style="white-space:pre-wrap;line-height:1.9">${ctHl(x.t, V())}</div></div>`).join('')}</div>
    ${edits.length ? `<details class="card"><summary><b>${L('سجل تعديلات النص', 'Text edit log')}</b> (${N(edits.length)})</summary>${table([{ h: L('البند', 'Clause') }, { h: L('قبل', 'Before') }, { h: L('بعد', 'After') }, { h: L('السبب', 'Reason') }, { h: L('بواسطة', 'By') }], edits.map(e => `<tr>${td(esc(cls.find(x => x.id === e.id)?.h || e.id))}${td(`<span style="color:#B42318;text-decoration:line-through;white-space:pre-wrap">${esc(e.before)}</span>`)}${td(`<span style="color:#027A48;white-space:pre-wrap">${esc(e.after)}</span>`)}${td(esc(e.why || ''))}${td(esc(uname(e.by)) + '<br>' + dtm(e.at))}</tr>`), '', 'stack')}</details>` : ''}`,
    `<button class="btn" data-pv>${L('معاينة', 'Preview')}</button><button class="btn" data-sv ${CAN.write ? '' : 'disabled'}>${L('حفظ', 'Save')}</button>${canCtApprove() ? `<button class="btn" data-ap>${L('اعتماد للطباعة', 'Approve for printing')}</button>` : ''}<button class="btn pri" data-pr>${L('طباعة PDF على ورق الشركة', 'Print PDF on letterhead')}</button>`, f => {
      const refresh = () => f.querySelectorAll('[data-cl]').forEach(d => { const x = cls.find(y => y.id === d.dataset.cl); const v = d.querySelector('.ctv'); if (v && !v.querySelector('textarea')) v.innerHTML = ctHl(x.t, V()); });
      f.querySelectorAll('[data-v]').forEach(i => i.oninput = () => { vals[i.dataset.v] = i.value; refresh(); });
      f.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => {
        const d = b.closest('[data-cl]'), x = cls.find(y => y.id === d.dataset.cl), v = d.querySelector('.ctv');
        if (v.querySelector('textarea')) return;
        v.innerHTML = `<textarea rows="${Math.min(12, String(x.t).split('\n').length + 2)}" style="width:100%;font-family:inherit">${esc(x.t)}</textarea><input placeholder="${L('سبب التعديل (إلزامي)', 'Reason (required)')}" style="width:100%;margin:6px 0"><div class="bar"><button class="btn sm pri" type="button" data-ok2>${L('تمام', 'Done')}</button><button class="btn sm ghost" type="button" data-no2>${L('إلغاء', 'Cancel')}</button></div>`;
        v.querySelector('[data-no2]').onclick = () => { v.innerHTML = ctHl(x.t, V()); };
        v.querySelector('[data-ok2]').onclick = () => { const nt = v.querySelector('textarea').value, why = v.querySelector('input').value.trim(); if (nt.trim() === String(x.t).trim()) { v.innerHTML = ctHl(x.t, V()); return; } if (!why) return toast(L('اكتب سبب التعديل', 'Enter the reason')); edits.push({ id: x.id, before: x.t, after: nt, why, by: ME.id || '', at: new Date().toISOString() }); x.t = nt; v.innerHTML = ctHl(x.t, V()); d.querySelector('.bar').insertAdjacentHTML('beforeend', `<span class="pill warn">${L('نص متعدّل', 'Text edited')}</span>`); };
      });
      const persist = async extra => {
        const cur = get('contracts', c.id), old = cur.print || {}, { id: _i, by: _b, at: _a, ...d } = cur;
        const changed = JSON.stringify(old.clauses || T.clauses) !== JSON.stringify(cls) || JSON.stringify(old.vals || {}) !== JSON.stringify(vals);
        const tmp = { ...cur, print: { ...old, clauses: cls, vals } }, s = ctState({ ...tmp, print: { ...tmp.print, st: 'draft' } });
        const pr = { ...old, clauses: cls, vals, edits, mod: s.mod, st: extra?.st || (changed ? (s.mod.length ? 'pending' : 'draft') : old.st || 'draft'), ...(extra || {}) };
        return save('contracts', c.id, { ...d, print: pr }, extra?.st === 'approved' ? 'contract-print-approve' : 'contract-print-edit');
      };
      f.querySelector('[data-sv]').onclick = async () => { if (await persist()) { toast(L('اتحفظ ✓', 'Saved ✓')); ACT.ctPrint(el); } };
      const ap = f.querySelector('[data-ap]'); if (ap) ap.onclick = async () => { await persist(); const cur = get('contracts', c.id); if (await persist({ st: 'approved', ap: { by: ME.id || '', at: new Date().toISOString(), hash: ctHash(ctText(cur)) } })) { toast(L('اتعتمد للطباعة ✓', 'Approved ✓')); ACT.ctPrint(el); } };
      f.querySelector('[data-pv]').onclick = () => { const w = f.querySelector('#ctPv') || (f.querySelector('#ctCl').insertAdjacentHTML('beforebegin', '<div id="ctPv" class="card" style="background:#fff;color:#000"></div>'), f.querySelector('#ctPv')); w.innerHTML = ctPage({ ...c, print: { ...(c.print || {}), clauses: cls, vals } }, true); w.scrollIntoView({ behavior: 'smooth' }); };
      f.querySelector('[data-pr]').onclick = async () => {
        const cur = get('contracts', c.id), saved = JSON.stringify(cur.print?.clauses || T.clauses) === JSON.stringify(cls) && JSON.stringify(cur.print?.vals || {}) === JSON.stringify(vals);
        if (!saved) return toast(L('احفظ التعديلات الأول', 'Save first'));
        const s = ctState({ ...cur, print: cur.print || { clauses: cls, st: 'draft' } });
        if (s.st === 'changed') return toast(L('بيانات العقد اتغيرت بعد الاعتماد — لازم اعتماد تاني', 'Re-approve first'), 'bad');
        if (s.mod.length && s.st !== 'approved') return toast(L('العقد فيه تعديلات — لازم يتعتمد الأول', 'Approve before printing'), 'bad');
        if (!cur.print) await persist();
        await ctPdf(get('contracts', c.id));
        const x = get('contracts', c.id); const { id: _i, by: _b, at: _a, ...d } = x; await save0('contracts', c.id, { ...d, print: { ...x.print, printed: [...(x.print?.printed || []), { by: ME.id || '', at: new Date().toISOString() }].slice(-30) } }, 'contract-printed');
      };
    });
};
/* ---------- the template screen ---------- */
VIEWS.ctpl = {
  t: ['<b>نموذج عقد البيع</b>', '<b>Sale contract template</b>'],
  render() {
    const T = CTPL(), can = canCtApprove(), ex = list('contracts').find(c => c.status !== 'cancelled' && c.inst?.length), V = ex ? ctVals(ex) : {};
    Q.ctE = Q.ctE || null;
    return `<div class="card"><p class="sub">${L('ده العقد الثابت اللي كل عقود البيع بتطلع منه. الخانات الصفرا هي البيانات المتغيرة اللي بتتملي من النظام (معروضة هنا ببيانات عقد للمثال). أي تعديل في النص بيتسجل «قبل وبعد» في سجل التعديلات.', 'The fixed contract all sale contracts come from. Yellow = open fields.')}</p>
      <div class="bar" style="flex-wrap:wrap"><span class="note">${L('العنوان', 'Title')}: <b>${esc(T.title)}</b> · ${L('الهامش العلوي', 'Top margin')} ${N(T.top)} ${L('مم', 'mm')} · ${L('الخط', 'Font')} ${N(T.size)}</span><span class="grow"></span>${can ? `<button class="btn" data-act="ctTpl">${L('الإعدادات والهوامش', 'Settings & margins')}</button><button class="btn" data-act="ctClAdd">${L('+ بند', '+ Clause')}</button>` : ''}${ex ? `<button class="btn" data-act="ctTplPv">${L('معاينة PDF بعقد مثال', 'Preview PDF with a sample')}</button>` : ''}</div></div>
      ${T.clauses.map((x, n) => `<div class="card"><div class="bar"><h2 style="margin:0;flex:1;text-align:${x.al === 'center' ? 'center' : 'start'}">${n + 1}. ${esc(x.h)}</h2>${can ? `<button class="btn sm ghost" data-act="ctClUp" data-id="${esc(x.id)}" ${n ? '' : 'disabled'}>↑</button><button class="btn sm" data-act="ctClEd" data-id="${esc(x.id)}">${L('تعديل', 'Edit')}</button><button class="btn sm ghost" data-act="ctClDel" data-id="${esc(x.id)}">${L('حذف', 'Delete')}</button>` : ''}</div><div style="white-space:pre-wrap;line-height:1.9;text-align:${x.al === 'center' ? 'center' : 'start'}">${ctHl(x.t, V)}</div></div>`).join('')}
      ${(T.hist || []).length ? `<div class="card"><h2>${L('سجل تعديلات النموذج', 'Template change log')}</h2>${table([{ h: L('الوقت', 'Time') }, { h: L('البند', 'Clause') }, { h: L('قبل', 'Before') }, { h: L('بعد', 'After') }, { h: L('بواسطة', 'By') }], [...T.hist].reverse().slice(0, 50).map(e => `<tr>${td(dtm(e.at))}${td(esc(e.h || ''))}${td(`<span style="color:#B42318;white-space:pre-wrap">${esc(e.before || '—')}</span>`)}${td(`<span style="color:#027A48;white-space:pre-wrap">${esc(e.after || L('(اتحذف)', '(deleted)'))}</span>`)}${td(esc(uname(e.by)))}</tr>`), '', 'stack')}</div>` : ''}`;
  }
};
const ctTplSave = async (clauses, histAdd) => { const cur = S.settings?.ctpl || {}, { id: _i, by: _b, at: _a, ...k } = cur, base = cur.clauses ? k : { ...CT0, ...k }; return save('settings', 'ctpl', { ...base, clauses, hist: [...(cur.hist || []), ...histAdd].slice(-200) }, 'contract-template'); };
ACT.ctClEd = el => {
  const T = CTPL(), x = T.clauses.find(c => c.id === el.dataset.id) || { id: uid('k'), h: '', t: '', al: 'right', b: true }, isNew = !T.clauses.some(c => c.id === x.id);
  modal(isNew ? L('بند جديد', 'New clause') : L('تعديل بند', 'Edit clause'), `<div class="fg">${fld('h', L('عنوان البند', 'Heading'), x.h, 'text', 'wide')}${fld('al', L('محاذاة', 'Alignment'), opt([['right', L('يمين', 'Right')], ['center', L('في المنتصف', 'Centre')]], x.al || 'right'), 'select')}${fld('b', L('العنوان', 'Heading style'), opt([['1', L('عريض', 'Bold')], ['', L('عادي', 'Normal')]], x.b === false ? '' : '1'), 'select')}</div>
    <div class="bar"><select id="ctIns" style="max-width:260px"><option value="">${L('+ إدراج خانة متغيرة…', '+ Insert an open field…')}</option>${CT_VARS.map(([k, a]) => `<option value="${k}">${esc(a)}</option>`).join('')}</select></div>
    <textarea name="t" rows="10" style="width:100%;font-family:inherit">${esc(x.t)}</textarea><p class="note">${L('الخانات المتغيرة بتتكتب بين {{ }} — استخدم القايمة عشان تدرجها مكان المؤشر.', 'Open fields are written between {{ }}.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      const ta = f.querySelector('[name=t]'); f.querySelector('#ctIns').onchange = e => { const k = e.target.value; if (!k) return; const s = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, s) + `{{${k}}}` + ta.value.slice(ta.selectionEnd ?? s); ta.focus(); e.target.value = ''; };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), it = { id: x.id, h: o.h || '', t: ta.value, al: o.al || 'right', b: !!o.b }, cls = isNew ? [...T.clauses, it] : T.clauses.map(c => c.id === x.id ? it : c);
        if (await ctTplSave(cls, [{ by: ME.id || '', at: new Date().toISOString(), id: x.id, h: it.h, before: isNew ? '' : `${x.h}\n${x.t}`, after: `${it.h}\n${it.t}` }])) { dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓')); }
      };
    });
};
ACT.ctClAdd = () => ACT.ctClEd({ dataset: {} });
ACT.ctClDel = async el => { const T = CTPL(), x = T.clauses.find(c => c.id === el.dataset.id); if (!x || !(await askYesNo(L(`تحذف «${x.h}» من النموذج؟`, 'Delete this clause?')))) return; await ctTplSave(T.clauses.filter(c => c.id !== x.id), [{ by: ME.id || '', at: new Date().toISOString(), id: x.id, h: x.h, before: `${x.h}\n${x.t}`, after: '' }]); };
ACT.ctClUp = async el => { const T = CTPL(), i = T.clauses.findIndex(c => c.id === el.dataset.id); if (i < 1) return; const cls = [...T.clauses];[cls[i - 1], cls[i]] = [cls[i], cls[i - 1]]; await ctTplSave(cls, []); };
ACT.ctTplPv = async () => { const ex = list('contracts').find(c => c.status !== 'cancelled' && c.inst?.length); if (ex) await ctPdf({ ...ex, print: { clauses: CTPL().clauses } }); };
