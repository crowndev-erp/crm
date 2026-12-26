'use strict';
/* ================= Edit a voucher that is not approved (new, rejected, or un-approved by the GM) + who created / edited it ================= */
const dtm = s => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? '' : `${D(s.slice(0, 10))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// «أنشأه فلان · تاريخ» and «آخر تعديل فلان · تاريخ» (and how many edits)
const whoStamp = r => {
  const c = r.cby || r.by, c0 = r.cat0 || '', H = r.hist || [];
  // every edit, newest first: who · when · edit type · old ← new
  const one = (h, k) => `<div style="margin-top:3px;white-space:normal"><span class="pill mut">${k}</span> <b>${esc(uname(h.by))}</b> · ${dtm(h.at)}${edType(h) ? ` <span class="pill warn">${esc(edType(h))}</span>` : ''}${h.what ? `<br><span class="note">${esc(String(h.what).replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').slice(0, 160))}</span>` : ''}</div>`;
  const edits = H.length ? `<br>${L('التعديلات', 'Edits')} (${N(H.length)}):` + H.map((h, i) => [h, i]).reverse().slice(0, 6).map(([h, i]) => one(h, L(`تعديل ${i + 1}`, `Edit ${i + 1}`))).join('') + (H.length > 6 ? `<span class="note">${L(`و ${H.length - 6} أقدم — في «عرض» السند`, `+${H.length - 6} older`)}</span>` : '') : '';
  return `<span class="sub" style="white-space:nowrap;line-height:1.5">${L('أنشأه', 'Created by')} <b>${esc(uname(c))}</b>${c0 ? ` · ${dtm(c0)}` : ''}${edits || (r.by && r.by !== c ? `<br>${L('آخر تعديل', 'Last edit')} <b>${esc(uname(r.by))}</b> · ${dtm(r.at)}` : '')}</span>`;
};
const canEditTx = t => !!t && CAN.write && !posted(t) && !['cancelled', 'approved'].includes(t.st) && !t.imp && !t.run && !t.rev && (isMgr() || (t.cby || t.by) === ME.id);
const ED_F = { date: ['التاريخ', 'Date'], amount: ['المبلغ', 'Amount'], acc: ['الخزينة / البنك', 'Account'], pid: ['المشروع', 'Project'], party: ['الطرف', 'Party'], method: ['الطريقة', 'Method'], doc: ['رقم المستند', 'Document no.'], sub: ['البند الفرعي', 'Sub-item'], qty: ['الكمية', 'Quantity'], rate: ['سعر الوحدة', 'Unit price'], stage: ['الدور / المرحلة', 'Stage'], note: ['البيان', 'Description'] };
// what kind of edit it was — chosen by whoever edits, shown beside «آخر تعديل»
const ED_T = { fix: ['تصحيح خطأ إدخال', 'Data-entry fix'], amt: ['تعديل المبلغ', 'Amount change'], acc: ['تغيير الخزينة / الطريقة', 'Account / method change'], pj: ['تغيير المشروع / البند', 'Project / item change'], date: ['تعديل التاريخ', 'Date change'], doc: ['استكمال بيانات / مستند', 'Details / document completed'], rej: ['تعديل بعد الرفض', 'Fix after rejection'], oth: ['أخرى', 'Other'] };
const edVal = (k, v) => v == null || v === '' ? '—' : k === 'amount' || k === 'qty' || k === 'rate' ? N(v) : k === 'acc' ? (get('accounts', v)?.name || v) : k === 'date' ? D(v) : k === 'method' ? L(...(METHODS[v] || [v, v])) : String(v).slice(0, 60);
const edType = h => h?.type && ED_T[h.type] ? L(...ED_T[h.type]) : '';
ACT.editTx = el => {
  const t = get('txns', el.dataset.id); if (!t) return;
  if (!canEditTx(t)) return toast(posted(t) ? L('السند معتمد — لازم المدير العام يلغي الاعتماد الأول', 'Approved — the GM must un-approve it first') : L('مش من صلاحيتك تعدّل السند ده', 'You cannot edit this voucher'));
  const cons = t.cat === 'construction', pair = t.pair && S.txns?.[t.pair];
  modal(`${L('تعديل السند', 'Edit voucher')} ${esc(t.sn || '')}`, `${t.unap?.length ? `<div class="alert">${L('اتلغى اعتماده', 'Un-approved')}: ${esc(t.unap.slice(-1)[0].why || '')} — ${esc(uname(t.unap.slice(-1)[0].by))}</div>` : ''}${t.st === 'rejected' && t.rej ? `<div class="alert">${L('سبب الرفض', 'Rejected')}: ${esc(t.rej.why || '')}</div>` : ''}<div class="fg">
    ${fld('date', L(...ED_F.date), t.date || TODAY, 'date')}${fld('amount', L(...ED_F.amount), t.amount, 'number')}
    ${fld('acc', L(...ED_F.acc), opt([['', '—']]) + accOpts(t.acc), 'select')}${pair ? '' : fld('pid', L(...ED_F.pid), opt([['', '—']]) + projOpts(t.pid), 'select')}
    ${typeof subOpts === 'function' && !pair ? fld('sub', L(...ED_F.sub), (o => t.sub && !o.includes(`value="${esc(t.sub)}"`) ? o + `<option value="${esc(t.sub)}" selected>${esc(t.sub)}</option>` : o)(subOpts(t.cat, t.dir, t.sub)), 'select') : ''}${fld('party', L(...ED_F.party), t.party || '')}
    ${fld('method', L(...ED_F.method), optMap(METHODS, t.method || 'cash'), 'select')}${fld('doc', L(...ED_F.doc), t.doc || '')}
    ${cons ? `${fld('qty', L(...ED_F.qty), t.qty || '', 'number')}${fld('rate', L(...ED_F.rate), t.rate || '', 'number')}${typeof FLOORS !== 'undefined' ? fld('stage', L(...ED_F.stage), opt([['', '— اختر —'], ...[...new Set([...FLOORS, ...(t.stage ? [t.stage] : [])])].map(x => [x, x])], t.stage || ''), 'select') : ''}` : ''}
    ${fld('note', L(...ED_F.note), t.note || '', 'textarea')}${fld('etype', L('نوع التعديل (إجباري)', 'Edit type (required)'), opt([['', L('— اختر —', '— choose —')], ...Object.entries(ED_T).map(([k, v]) => [k, L(...v)])], t.st === 'rejected' ? 'rej' : ''), 'select')}${fld('ewhy', L('توضيح (اختياري)', 'Detail (optional)'), '')}</div>
    <p class="note">${L('بعد الحفظ السند بيرجع «بانتظار المدير المالي» ويتعتمد من الأول. كل تعديل بيتسجل باسمك ووقته.', 'After saving it goes back for approval. Every edit is stamped with your name and time.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ التعديل', 'Save changes')}</button>`, f => {
      f.addEventListener('input', e => { if (cons && (e.target.name === 'qty' || e.target.name === 'rate')) { const o = readForm(f); if (o.qty > 0 && o.rate > 0) f.querySelector('[name=amount]').value = Math.round(o.qty * o.rate * 100) / 100; } });
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!(o.amount > 0)) return toast(L('اكتب المبلغ', 'Enter the amount')); if (!o.acc) return toast(L('اختار الخزينة', 'Choose the account'));
        const cur = get('txns', t.id); ['sub', 'stage', 'pid'].forEach(k => { if (k in o && !o[k] && cur[k]) o[k] = cur[k]; }); const chg = Object.keys(ED_F).filter(k => k in o && String(o[k] ?? '') !== String(cur[k] ?? ''));
        if (!chg.length) return toast(L('مفيش تغيير', 'Nothing changed'));
        if (!o.etype) return toast(L('اختار نوع التعديل', 'Choose the edit type'));
        const what = chg.map(k => `${L(...ED_F[k])}: ${edVal(k, cur[k])} ← ${edVal(k, o[k])}`).join(' · ') + (o.ewhy ? ` — ${o.ewhy}` : '');
        const { id, by: _b, at: _a, ap: _p, ...d } = cur, upd = Object.fromEntries(chg.map(k => [k, o[k]]));
        if (!(await save('txns', id, { ...d, ...upd, st: 'draft', hist: [...(d.hist || []), { by: ME.id || '', at: new Date().toISOString(), what, type: o.etype }] }, 'edit'))) return;
        if (pair && (upd.amount != null || upd.date)) { const { by: _x, at: _y, ap: _z, ...pd } = S.txns[t.pair]; await save0('txns', t.pair, { ...pd, ...(upd.amount != null ? { amount: upd.amount } : {}), ...(upd.date ? { date: upd.date } : {}), st: 'draft', hist: [...(pd.hist || []), { by: ME.id || '', at: new Date().toISOString(), what }] }, 'edit'); }
        dlg().close(); toast(L('اتحفظ التعديل ✓ — راجع للاعتماد', 'Saved ✓ — back for approval')); render();
      };
    });
};
// edit history shown under the voucher preview
function histHtml(r) {
  const H = [{ by: r.cby || r.by, at: r.cat0 || r.at, what: L('إنشاء', 'Created') }, ...(r.ap?.fin ? [{ by: r.ap.fin.by, at: r.ap.fin.at, what: L('اعتماد المدير المالي', 'Finance approval') }] : []), ...(r.ap?.pm ? [{ by: r.ap.pm.by, at: r.ap.pm.at, what: L('اعتماد مدير المشروع', 'PM approval') }] : []),
    ...(r.unap || []).map(u => ({ by: u.by, at: u.at, what: `${L('إلغاء اعتماد', 'Un-approved')}: ${u.why || ''}` })), ...(r.rej ? [{ by: r.rej.by, at: r.rej.at, what: `${L('رفض', 'Rejected')}: ${r.rej.why || ''}` }] : []), ...(r.hist || []).map(h => ({ ...h, what: `${L('تعديل', 'Edit')}${edType(h) ? ' (' + edType(h) + ')' : ''} — ${h.what}` }))].filter(h => h.at).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return `<div class="card" style="margin-top:10px"><h2>${L('سجل السند', 'Voucher history')}</h2>${table([{ h: L('الوقت', 'Time') }, { h: L('المستخدم', 'User') }, { h: L('الإجراء', 'Action') }], H.map(h => `<tr>${td(dtm(h.at))}${td(`<b>${esc(uname(h.by))}</b>`)}${td(esc(h.what))}</tr>`), '', 'stack')}</div>`;
}
{ const _v = ACT.viewTx; ACT.viewTx = async el => { await _v(el); const t = get('txns', el.dataset.id), b = dlg()?.querySelector('.vview'); if (t && b && !dlg().querySelector('.vhist')) { b.insertAdjacentHTML('afterend', `<div class="vhist">${histHtml(t)}</div>`); if (canEditTx(t)) b.insertAdjacentHTML('beforebegin', `<div class="bar"><span class="grow"></span><button class="btn pri" data-act="editTx" data-id="${esc(t.id)}">${L('تعديل السند', 'Edit voucher')}</button></div>`); } }; }
/* ================= Quick vouchers: land price and partner deposits / withdrawals ================= */
const landSubs = () => (SUBS.land || []).filter(s => s[2] === 'out').map(s => [s[0], s[0]]);
ACT.landTx = el => {
  const pid0 = el?.dataset?.p || Q.ppid || '';
  modal(L('سند صرف — ثمن الأرض', 'Payment — land price'), `<div class="fg">
    ${fld('pid', L('المشروع', 'Project'), opt([['', L('— اختر المشروع —', '— project —')]]) + projOpts(pid0), 'select')}${fld('sub', L('البند', 'Item'), opt(landSubs(), 'ثمن قطعة الأرض'), 'select')}
    ${fld('party', L('البائع / مالك الأرض', 'Seller / landowner'), get('projects', pid0)?.lo || '')}${fld('amount', L('المبلغ', 'Amount'), '', 'number')}
    ${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('acc', L('من خزينة / بنك', 'From account'), opt([['', '—']]) + accOpts(), 'select')}
    ${fld('method', L('الطريقة', 'Method'), optMap(METHODS, 'transfer'), 'select')}${fld('doc', L('رقم الشيك / المستند', 'Cheque / document no.'), '')}${snFld('out')}
    ${fld('note', L('البيان (قطعة رقم، مساحة، عقد…)', 'Description'), '', 'text', 'wide')}</div>
    <p class="note">${L('السند بيروح للاعتماد، وبعد اعتماده بيتحمّل على تكلفة أرض المشروع وبيظهر في عمود «الأرض» في الملخص المجمع.', 'Goes for approval, then counts as the project land cost.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      f.querySelector('[name=pid]').onchange = e => { const lo = get('projects', e.target.value)?.lo; if (lo && !f.querySelector('[name=party]').value) f.querySelector('[name=party]').value = lo; };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!o.pid || !(o.amount > 0) || !o.acc) return toast(L('المشروع والمبلغ والخزينة مطلوبين', 'Project, amount and account are required'));
        if (await save('txns', uid('t'), { dir: 'out', cat: 'land', sub: o.sub, pid: o.pid, party: o.party || '', amount: +o.amount, date: o.date, acc: o.acc, method: o.method, doc: o.doc || '', note: o.note || (o.cust ? get('customers', o.cust)?.name || '' : ''), fromColl: o.dir === 'out' && !!f.querySelector('[name=fromColl]')?.checked, cust: o.cust || '', st: 'draft' })) dlg().close();
      };
    });
};
ACT.partnerTx = el => {
  const pid0 = el?.dataset?.p || Q.ppid || '';
  if (!list('partners').length) return modal(L('مفيش شركاء متسجلين', 'No partners yet'), `<p>${L('ضيف الشريك الأول من «المالية والخزينة ← الشركاء والأرباح ← + شريك»، وحدد نسبته في كل مشروع من مصفوفة نسب الشراكة.', 'Add the partner first, then set his share per project.')}</p>`, `<button class="btn pri" data-act="editPartner">${L('+ شريك', '+ Partner')}</button>`);
  const pOpts = pid => { const sh = get('projects', pid)?.shares || []; const ids = sh.map(s => s.partner || s.id || s.p).filter(Boolean); const ps = list('partners'); return opt([['', L('— اختر الشريك —', '— partner —')], ...ps.filter(p => !ids.length || ids.includes(p.id)).map(p => [p.id, p.name]), ...(ids.length ? ps.filter(p => !ids.includes(p.id)).map(p => [p.id, `${p.name} — ${L('مش ليه نسبة في المشروع ده', 'no share here')}`]) : [])]); };
  modal(L('إيداع أو مسحوبات شريك', 'Partner deposit or withdrawal'), `<div class="fg">
    ${fld('dir', L('النوع', 'Type'), opt([['out', L('مسحوبات / مدفوعات للشريك', 'Withdrawal / paid to partner')], ['in', L('إيداع / مساهمة من الشريك', 'Deposit from partner')]]), 'select', 'wide')}
    ${fld('pid', L('المشروع', 'Project'), opt([['', L('— اختر المشروع —', '— project —')]]) + projOpts(pid0), 'select')}${fld('partner', L('الشريك', 'Partner'), pOpts(pid0), 'select')}
    ${fld('amount', L('المبلغ', 'Amount'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}
    ${fld('acc', L('الخزينة / البنك', 'Account'), opt([['', '—']]) + accOpts(), 'select')}${fld('method', L('الطريقة', 'Method'), optMap(METHODS, 'transfer'), 'select')}
    ${fld('doc', L('رقم الشيك / المستند', 'Cheque / document no.'), '')}${fld('note', L('البيان', 'Description'), '', 'text', 'wide')}
    <label class="f wide" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="fromColl"> ${L('من تحصيل عميل — الشريك استلم قسط / دفعة عميل بنفسه (بتظهر باللون الأخضر في تقرير «تحصيلات استلمها الشركاء»)', 'From a customer collection — the partner took the customer payment himself')}</label>
    ${fld('cust', L('العميل (لو من تحصيل)', 'Customer (if from a collection)'), opt([['', '—'], ...list('customers').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar')).map(c => [c.id, c.name])]), 'select', 'wide')}</div>
    <p class="note">${L('السند بيروح للاعتماد. بعد اعتماده بيظهر في «كشف حساب الشركاء» (الإيداعات والمسحوبات والرصيد) ومش بيتحسب مصروف على المشروع.', 'Goes for approval, then shows in the partner statement; not a project cost.')}</p>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      f.querySelector('[name=pid]').onchange = e => { f.querySelector('[name=partner]').innerHTML = pOpts(e.target.value); };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!o.pid || !o.partner || !(o.amount > 0) || !o.acc) return toast(L('المشروع والشريك والمبلغ والخزينة مطلوبين', 'Project, partner, amount and account are required'));
        const sub = o.dir === 'in' ? 'إيداع / مساهمة شريك' : 'مسحوبات شريك';
        if (await save('txns', uid('t'), { dir: o.dir, cat: 'partners', sub, pid: o.pid, partner: o.partner, party: get('partners', o.partner)?.name || '', amount: +o.amount, date: o.date, acc: o.acc, method: o.method, doc: o.doc || '', note: o.note || '', st: 'draft' })) dlg().close();
      };
    });
};
/* ================= Bulk entry: land price and partner deposits / withdrawals for many projects at once ================= */
const BLP_T = () => [...landSubs().map(([s]) => ['L|' + s, L('أرض', 'Land') + ' — ' + s]), ['P|out', L('مسحوبات / مدفوعات شريك', 'Partner withdrawal')], ['P|in', L('إيداع / مساهمة شريك', 'Partner deposit')]];
const blpGuessType = s => { const t = nS(s || ''); if (!t) return ''; if (/ايداع|مساهم|deposit/.test(t)) return 'P|in'; if (/مسحوب|مدفوع.*شريك|شريك|withdraw/.test(t)) return 'P|out'; const hit = landSubs().find(([x]) => t.includes(nS(x)) || nS(x).includes(t)); if (hit) return 'L|' + hit[0]; if (/اوفر/.test(t)) return 'L|أوفر (علاوة شراء)'; if (/قسط/.test(t)) return 'L|أقساط أرض'; if (/عمول/.test(t)) return 'L|عمولة شراء الأرض'; if (/ارض|ثمن/.test(t)) return 'L|ثمن قطعة الأرض'; return ''; };
const blpProj = s => { const t = String(s || '').trim(); if (!t) return ''; const ps = list('projects'); return (ps.find(p => p.id.toLowerCase() === t.toLowerCase()) || ps.find(p => nS(p.name || '') === nS(t)) || ps.find(p => nS(`${p.id} ${p.name || ''}`).includes(nS(t))))?.id || ''; };
const blpPartner = s => { const t = nS(s || ''); if (!t) return ''; const ps = list('partners'); return (ps.find(p => nS(p.name) === t) || ps.find(p => nS(p.name).includes(t) || t.includes(nS(p.name))))?.id || ''; };
const blpAcc = s => { const t = nS(s || ''); if (!t) return ''; const as = list('accounts'); return (as.find(a => a.id === s || nS(a.name) === t) || as.find(a => nS(a.name).includes(t)))?.id || ''; };
const blpDate = v => { const s = String(v || '').trim(); let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return ''; };
ACT.bulkLP = () => {
  if (!CAN.write) return toast(L('مش من صلاحيتك', 'Not allowed'));
  const types = BLP_T(), pOpt = v => opt([['', '—'], ...list('projects').sort((a, b) => a.id.localeCompare(b.id)).map(p => [p.id, `${p.id}${p.name ? ' — ' + p.name : ''}`])], v);
  const prOpt = v => opt([['', '—'], ...list('partners').map(p => [p.id, p.name])], v), aOpt = v => opt([['', L('— الافتراضي —', '— default —')], ...list('accounts').map(a => [a.id, a.name])], v);
  const row = (r = {}) => `<tr class="blr"><td><select name="t" style="min-width:210px">${opt([['', '—'], ...types], r.t || '')}</select></td><td><select name="p" style="min-width:170px">${pOpt(r.p)}</select></td><td><select name="w" style="min-width:150px">${prOpt(r.w)}</select></td><td><input name="a" type="number" step="0.01" value="${r.a ?? ''}" style="width:120px"></td><td><input name="d" type="date" value="${r.d || ''}"></td><td><select name="c" style="min-width:150px">${aOpt(r.c)}</select></td><td><input name="n" value="${esc(r.n || '')}" placeholder="${L('رقم المستند / البيان', 'Doc no. / note')}" style="min-width:200px"></td><td><button class="btn sm ghost" data-x>✕</button></td></tr>`;
  modal(L('إدخال جماعي — ثمن الأرض ومدفوعات الشركاء لكل المشروعات', 'Bulk entry — land price & partner payments'), `
    <p class="sub">${L('سطر لكل حركة، لأي عدد من المشروعات. تقدر تلصق جدول من Excel بالأعمدة دي بالترتيب: النوع · المشروع · الشريك · المبلغ · التاريخ · الخزينة · رقم المستند / البيان.', 'One line per movement, any number of projects. You can paste a table from Excel in this column order.')}</p>
    <div class="fg">${fld('dd', L('التاريخ الافتراضي', 'Default date'), TODAY, 'date')}${fld('dc', L('الخزينة / البنك الافتراضي', 'Default account'), opt([['', '—']]) + accOpts(), 'select')}${fld('dm', L('الطريقة', 'Method'), optMap(METHODS, 'transfer'), 'select')}
    ${CAN.owner ? fld('hist', L('الحالة', 'Status'), opt([['', L('مسودة — تروح للاعتماد', 'Draft — for approval')], ['1', L('معتمد (بيانات تاريخية قديمة)', 'Approved (historical)')]]), 'select') : ''}</div>
    <details style="margin:8px 0"><summary class="btn sm">${L('لصق من Excel', 'Paste from Excel')}</summary><textarea id="blpPaste" rows="5" style="width:100%;margin-top:6px" placeholder="${L('انسخ الصفوف من Excel والصقها هنا', 'Copy rows from Excel and paste here')}"></textarea><button class="btn sm pri" data-act="noop" id="blpGo" style="margin-top:6px">${L('حوّل للجدول', 'Fill the grid')}</button></details>
    <div class="tw"><table class="t"><thead><tr><th>${L('النوع', 'Type')}</th><th>${L('المشروع', 'Project')}</th><th>${L('الشريك', 'Partner')}</th><th>${L('المبلغ', 'Amount')}</th><th>${L('التاريخ', 'Date')}</th><th>${L('الخزينة', 'Account')}</th><th>${L('رقم المستند / البيان', 'Doc / note')}</th><th></th></tr></thead><tbody id="blpB">${Array.from({ length: 8 }, () => row()).join('')}</tbody></table></div>
    <div class="bar"><button class="btn sm" id="blpAdd">${L('+ 5 سطور', '+ 5 rows')}</button><span class="grow"></span><span class="note" id="blpSum"></span></div>`,
    `<button class="btn pri" data-ok>${L('حفظ كل السطور', 'Save all lines')}</button>`, f => {
      const B = f.querySelector('#blpB'), tot = () => { const rs = [...B.querySelectorAll('.blr')].map(tr => +tr.querySelector('[name=a]').value || 0).filter(Boolean); f.querySelector('#blpSum').textContent = rs.length ? `${N(rs.length)} ${L('سطر', 'lines')} · ${N(sum(rs, x => x))}` : ''; };
      dlg().classList.add('wide');
      f.addEventListener('click', e => { if (e.target.closest('[data-x]')) { e.preventDefault(); e.target.closest('tr').remove(); tot(); } });
      f.addEventListener('input', tot);
      f.querySelector('#blpAdd').onclick = e => { e.preventDefault(); B.insertAdjacentHTML('beforeend', Array.from({ length: 5 }, () => row()).join('')); };
      f.querySelector('#blpGo').onclick = e => {
        e.preventDefault(); const lines = f.querySelector('#blpPaste').value.split(/\r?\n/).map(l => l.split('\t')).filter(c => c.some(x => String(x).trim()));
        if (!lines.length) return; const bad = [];
        const rs = lines.filter(c => !/النوع|المشروع|type/i.test(c[0] || '') || blpGuessType(c[0])).map((c, i) => { const r = { t: blpGuessType(c[0]), p: blpProj(c[1]), w: blpPartner(c[2]), a: +String(c[3] || '').replace(/[^\d.\-]/g, '') || '', d: blpDate(c[4]), c: blpAcc(c[5]), n: (c.slice(6).join(' ') || '').trim() }; if (!r.t || !r.p || !r.a) bad.push(i + 1); return r; });
        B.innerHTML = rs.map(row).join(''); tot();
        toast(bad.length ? L(`اتنقل ${rs.length} سطر — راجع السطور ${bad.join('، ')} (نوع أو مشروع أو مبلغ ناقص)`, `Check lines ${bad.join(', ')}`) : L(`اتنقل ${rs.length} سطر ✓`, `${rs.length} lines ✓`));
      };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), rows = [...B.querySelectorAll('.blr')].map((tr, i) => ({ i: i + 1, t: tr.querySelector('[name=t]').value, p: tr.querySelector('[name=p]').value, w: tr.querySelector('[name=w]').value, a: +tr.querySelector('[name=a]').value || 0, d: tr.querySelector('[name=d]').value || o.dd, c: tr.querySelector('[name=c]').value || o.dc, n: tr.querySelector('[name=n]').value.trim() })).filter(r => r.t || r.p || r.a);
        if (!rows.length) return toast(L('مفيش سطور', 'No lines'));
        const bad = rows.filter(r => !r.t || !r.p || !(r.a > 0) || !r.c || (r.t.startsWith('P|') && !r.w));
        if (bad.length) return toast(L(`كمّل السطور ${bad.map(r => r.i).join('، ')}: النوع والمشروع والمبلغ والخزينة، والشريك لحركات الشركاء`, `Complete lines ${bad.map(r => r.i).join(', ')}`));
        const hist = o.hist === '1' && CAN.owner;
        if (!(await askYesNo(L(`حفظ ${rows.length} سند بإجمالي ${N(sum(rows, r => r.a))}${hist ? ' كمعتمد (تاريخي)' : ' كمسودة للاعتماد'}؟`, `Save ${rows.length} vouchers?`)))) return;
        let n = 0; S.__bulk = 1;
        try {
          for (const r of rows) {
            const [k, v] = r.t.split('|'), base = { pid: r.p, amount: r.a, date: r.d, acc: r.c, method: o.dm, st: 'draft', ...(r.n ? (/^\S+$/.test(r.n) && /\d/.test(r.n) ? { doc: r.n } : { note: r.n }) : {}) };
            const d = k === 'L' ? { ...base, dir: 'out', cat: 'land', sub: v, party: get('projects', r.p)?.lo || '' } : { ...base, dir: v, cat: 'partners', sub: v === 'in' ? 'إيداع / مساهمة شريك' : 'مسحوبات شريك', partner: r.w, party: get('partners', r.w)?.name || '' };
            const id = uid('t'), now = new Date().toISOString(); if (await save0('txns', id, { ...d, ...(hist ? { st: 'approved', ap: { fin: { by: ME.id || '', at: now, hist: 1 } } } : {}), noAtt: { by: ME.id || '', at: now }, bulk: 1 }, 'bulk-entry')) n++;
          }
        } finally { delete S.__bulk; }
        dlg().close(); toast(L(`اتسجل ${n} سند ✓${hist ? '' : ' — اعتمدهم مرة واحدة من شاشة الاعتمادات'}`, `${n} saved ✓`)); render();
      };
    });
};
/* ================= Merge two partner records (the same person written two ways) ================= */
ACT.mergePartners = () => {
  if (!CAN.owner) return toast(L('الدمج للمالك بس', 'Owner only'));
  const ps = list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar')), uses = id => list('txns').filter(t => t.partner === id).length + list('projects').filter(p => (p.shares || []).some(s => s.partner === id)).length;
  const o = v => opt([['', '—'], ...ps.map(p => [p.id, `${p.name} (${uses(p.id)})`])], v);
  modal(L('دمج شريكين', 'Merge two partners'), `<p class="sub">${L('لما نفس الشخص يكون متسجل باسمين (زي «جرجس أدوار» و«جرجس ادور»): اختار الاسم اللي هيفضل والاسم المكرر. كل حركاته ونسبه في المشروعات بتتنقل للاسم اللي هيفضل، والمكرر بيتمسح. الرقم بين القوسين = عدد الحركات والنسب.', 'Pick the record to keep and the duplicate; its movements and shares move over.')}</p>
    <div class="fg">${fld('keep', L('الاسم اللي هيفضل', 'Keep'), o(), 'select')}${fld('drop', L('الاسم المكرر (هيتمسح)', 'Duplicate (removed)'), o(), 'select')}</div>`,
    `<button class="btn pri" data-ok>${L('دمج', 'Merge')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const { keep, drop } = readForm(f); if (!keep || !drop || keep === drop) return toast(L('اختار اسمين مختلفين', 'Choose two different names'));
      if (!(await askYesNo(L(`نقل كل حركات «${get('partners', drop)?.name}» ونسبه لـ «${get('partners', keep)?.name}» ومسح المكرر؟`, 'Merge?')))) return;
      S.__bulk = 1;
      try {
        for (const t of list('txns').filter(t => t.partner === drop)) { const { id, by, at, ...d } = t; await save0('txns', id, { ...d, partner: keep, party: get('partners', keep)?.name || d.party }, 'merge-customer'); }
        for (const p of list('projects').filter(p => (p.shares || []).some(s => s.partner === drop))) {
          const { id, by, at, ...d } = p, m = {}; (d.shares || []).forEach(s => { const k = s.partner === drop ? keep : s.partner; m[k] = (m[k] || 0) + (+s.pct || 0); });
          await save('projects', id, { ...d, shares: Object.entries(m).map(([partner, pct]) => ({ partner, pct })) }, 'merge-partner');
        }
        await remove('partners', drop);
      } finally { delete S.__bulk; }
      dlg().close(); toast(L('اتدمجوا ✓', 'Merged ✓')); render();
    });
};
/* ================= Receipts for instalments that are marked paid but have no collection voucher (historical contract imports) ================= */
function salesGaps(pid) {
  const tx = list('txns').filter(t => t.cat === 'sales' && t.dir === 'in' && t.contract);
  const has = new Set(tx.map(t => t.contract)), byInst = new Set(tx.filter(t => t.inst != null).map(t => `${t.contract}|${t.inst}`));
  const out = [], skipped = [];
  list('contracts').filter(c => c.status !== 'cancelled' && (!pid || get('units', c.unit)?.pid === pid || c.pid === pid)).forEach(c => {
    const paid = (c.inst || []).map((i, n) => ({ i, n })).filter(x => x.i.s === 'paid' && +x.i.a > 0); if (!paid.length) return;
    if (has.has(c.id)) { const left = paid.filter(x => !byInst.has(`${c.id}|${x.n}`)); if (left.length && tx.some(t => t.contract === c.id && t.inst == null)) { skipped.push(c); return; } left.forEach(x => out.push({ c, ...x })); return; }
    paid.forEach(x => out.push({ c, ...x }));
  });
  return { out, skipped };
}
ACT.genSalesTx = el => {
  if (!CAN.owner) return toast(L('للمالك بس', 'Owner only'));
  const pid = el?.dataset?.p || '', { out, skipped } = salesGaps(pid);
  if (!out.length) return toast(skipped.length ? L(`مفيش أقساط محتاجة سندات (${skipped.length} عقد فيه تحصيلات مش مربوطة بقسط — راجعها بإيدك)`, 'Nothing to create') : L('كل الأقساط المحصّلة ليها سندات تحصيل ✓', 'Every paid instalment has a receipt ✓'));
  const byP = {}; out.forEach(x => { const p = get('units', x.c.unit)?.pid || x.c.pid || '—'; (byP[p] = byP[p] || { n: 0, a: 0, k: new Set() }); byP[p].n++; byP[p].a += +x.i.a; byP[p].k.add(x.c.id); });
  modal(L('إنشاء سندات التحصيل من الأقساط المحصّلة', 'Create receipts for paid instalments'), `<p class="sub">${L('الأقساط دي متعلّمة «مدفوعة» في جداول العقود (من ملف الاستيراد) لكن ملهاش سندات قبض، فمش ظاهرة في «تم التحصيل» ولا في الخزائن والتقارير. النظام هيعمل سند قبض لكل قسط بتاريخ سداده ومبلغه، مربوط بالعقد والقسط.', 'These instalments are marked paid but have no receipt voucher.')}</p>
    ${table([{ h: L('المشروع', 'Project') }, { h: L('عقود', 'Contracts'), n: 1 }, { h: L('أقساط', 'Instalments'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }], Object.entries(byP).sort().map(([p, v]) => `<tr>${td(esc(p))}${td(N(v.k.size), 1)}${td(N(v.n), 1)}${td(M(v.a), 1)}</tr>`), `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td('', 1)}${td(`<b>${N(out.length)}</b>`, 1)}${td(`<b>${M(sum(out, x => +x.i.a))}</b>`, 1)}</tr>`, 'stack')}
    ${skipped.length ? `<div class="alert">${L(`${skipped.length} عقد فيهم سندات تحصيل مش مربوطة بأقساط محددة — اتسابوا عشان ما يتكرروش. راجعهم من كشف حساب العميل.`, `${skipped.length} contracts skipped to avoid duplicates.`)}</div>` : ''}
    <div class="fg">${fld('acc', L('الخزينة / البنك اللي استلمت (للحركات القديمة)', 'Received into'), opt([['', '—']]) + accOpts(), 'select')}${fld('st', L('الحالة', 'Status'), opt([['1', L('معتمد (تحصيلات تاريخية حصلت خلاص)', 'Approved (historical)')], ['', L('مسودة للمراجعة', 'Draft for review')]], '1'), 'select')}</div>
    <p class="note">${L('العملية دفعة واحدة وبتتسجل في «الاستيرادات السابقة»، وتقدر تتراجع عنها من هناك.', 'Saved as one batch you can undo from past imports.')}</p><div class="track"><i id="gsPg" style="width:0%"></i></div>`,
    `<button class="btn pri" data-ok>${L(`إنشاء ${out.length} سند قبض`, `Create ${out.length} receipts`)}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.acc) return toast(L('اختار الخزينة أو البنك', 'Choose the account'));
      const b = f.querySelector('[data-ok]'); b.disabled = true; const pg = f.querySelector('#gsPg'), now = new Date().toISOString(), batch = 'gs' + Date.now().toString(36), ids = []; let n = 0; S.__bulk = 1;
      try {
        for (const x of out) {
          const c = x.c, i = x.i, u = get('units', c.unit), cu = get('customers', c.cust), id = uid('t');
          const d = { dir: 'in', cat: 'sales', sub: i.k === 'down' ? 'مقدم حجز' : i.k === 'delivery' ? 'دفعة استلام' : i.k === 'maintenance' ? 'وديعة صيانة' : 'قسط', amount: +i.a, date: i.pd || i.d || TODAY, acc: o.acc, pid: u?.pid || c.pid || '', party: cu?.name || '', method: i.chq ? 'cheque' : 'cash', contract: c.id, inst: x.n, unit: c.unit, note: `${L(...(KINDS[i.k] || ['قسط', 'Instalment']))} ${x.n + 1} · ${u?.code || ''} · ${c.doc || ''}`, st: o.st ? 'approved' : 'draft', ...(o.st ? { imp: batch, ap: { fin: { by: ME.id || '', at: now, hist: 1 } } } : {}) };
          if (await save0('txns', id, d, 'gen-receipts')) ids.push({ c: 'txns', id });
          if (++n % 20 === 0) pg.style.width = Math.round(n / out.length * 100) + '%';
        }
        await db.collection('imports').doc('i' + batch).set({ at: now, by: ME.id || '', type: 'txns', file: L('سندات تحصيل من الأقساط المحصّلة', 'Receipts from paid instalments'), sheet: '', count: ids.length, failed: out.length - ids.length, ids });
      } finally { delete S.__bulk; schedule(); }
      dlg().close(); toast(L(`اتعمل ${ids.length} سند قبض ✓`, `${ids.length} receipts created ✓`)); render();
    });
};
