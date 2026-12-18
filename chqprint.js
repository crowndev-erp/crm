'use strict';
/* ================= print straight from the system: vouchers and bank cheques =================
   • «طباعة» on a voucher opens the printer (A4) — no PDF download first.
   • Cheque printing on the bank's own cheque leaves (البنك الأهلي / CIB / any bank): date, payee, amount in words and in
     numbers are placed by millimetres. Each bank has a template (settings 'chqtpl') that the finance manager calibrates
     once: print a test on plain paper, lay it on a real cheque against a window, move the fields, save.
   • Every printed cheque is stamped on the cheque record (prints: [{at, by}]) so a second print is visible. */
// ---- print any html through a hidden frame (the page's own print dialog) ----
function printHtml(html, pageCss) {
  return new Promise(res => {
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(fr);
    const doc = fr.contentDocument;
    doc.open(); doc.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>${pageCss || '@page{size:A4;margin:0}'}html,body{margin:0;padding:0;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font-family:Plex,'IBM Plex Sans Arabic',system-ui,sans-serif}</style></head><body>${html}</body></html>`); doc.close();
    const go = async () => {
      try { await fr.contentDocument.fonts?.ready; await Promise.all([...fr.contentDocument.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); } catch (e) {}
      let ok = true; try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { ok = false; }
      setTimeout(() => { fr.remove(); res(ok); }, 1500);
    };
    setTimeout(go, 250);
  });
}
// ---- voucher: print A4 ----
ACT.printTxNow = async el => {
  const t = get('txns', el.dataset.id); if (!t) return;
  const ok = await printHtml(await voucherPage(t));
  if (!ok) { toast(L('الطباعة المباشرة مش متاحة هنا — هنزّله PDF', 'Direct print unavailable — saving PDF')); ACT.printTx(el); }
};
{ const base = ACT.viewTx; ACT.viewTx = async el => {
  await base(el);
  const bar = dlg()?.querySelector('[data-act=printTx]'); if (!bar || dlg().querySelector('[data-act=printTxNow]')) return;
  bar.insertAdjacentHTML('beforebegin', `<button class="btn pri" data-act="printTxNow" data-id="${esc(el.dataset.id)}">🖨 ${L('طباعة', 'Print')}</button>`);
  bar.classList.remove('pri');
}; }

/* ---------- cheques ---------- */
// positions in mm from the cheque's top-left corner; w = box width; fs = font size (pt)
const CHQ_TPL0 = {
  nbe: { name: 'البنك الأهلي المصري', W: 175, H: 80, f: { date: { x: 128, y: 11, w: 40, fs: 12 }, payee: { x: 24, y: 25, w: 132, fs: 12 }, words: { x: 24, y: 35, w: 132, fs: 11 }, num: { x: 128, y: 47, w: 40, fs: 13 } } },
  cib: { name: 'البنك التجاري الدولي CIB', W: 175, H: 80, f: { date: { x: 130, y: 10, w: 38, fs: 12 }, payee: { x: 22, y: 24, w: 135, fs: 12 }, words: { x: 22, y: 34, w: 135, fs: 11 }, num: { x: 130, y: 46, w: 38, fs: 13 } } },
};
const CHQ_F = { date: ['التاريخ', 'Date'], payee: ['ادفعوا لأمر', 'Pay to'], words: ['المبلغ بالحروف', 'Amount in words'], num: ['المبلغ بالأرقام', 'Amount in figures'] };
const chqTpls = () => { const s = S.settings?.chqtpl?.t || {}; const o = {}; for (const k of new Set([...Object.keys(CHQ_TPL0), ...Object.keys(s)])) o[k] = { ...(CHQ_TPL0[k] || CHQ_TPL0.nbe), ...(s[k] || {}), f: { ...(CHQ_TPL0[k] || CHQ_TPL0.nbe).f, ...((s[k] || {}).f || {}) } }; return o; };
const chqTplFor = accId => { const a = get('accounts', accId), n = normA(a?.name || ''); return /cib|التجاري الدولي/.test(n) ? 'cib' : /اهلي|ahly|nbe/.test(n) ? 'nbe' : (S.settings?.chqtpl?.acc?.[accId] || 'nbe'); };
const chqCan = () => typeof canFin === 'function' ? canFin() : !!CAN.write;
// the cheque face: only the 4 values, no lines — the bank's leaf already has them
function chqFace(tpl, v, test) {
  const P = (k, html, align) => { const p = tpl.f[k]; return `<div style="position:absolute;left:${p.x}mm;top:${p.y}mm;width:${p.w}mm;font-size:${p.fs}pt;line-height:1.35;text-align:${align || 'right'};font-weight:600;color:#000;${test ? 'outline:.2mm dashed #c00;' : ''}">${html}</div>`; };
  const d = String(v.date || '').split('-').reverse().join('/');
  return `<div style="position:relative;width:${tpl.W}mm;height:${tpl.H}mm;overflow:hidden;${test ? 'outline:.3mm solid #999;' : ''}">
    ${test ? `<div style="position:absolute;inset:2mm;font-size:8pt;color:#999">${esc(tpl.name)} · ${tpl.W}×${tpl.H} mm — ${L('ورقة تجربة: حطها على الشيك قدام النور', 'Test sheet')}</div>` : ''}
    ${P('date', `<span dir="ltr">${esc(d)}</span>`, 'center')}${P('payee', esc(v.payee || '') + (v.first ? ' <span style="font-size:.8em">— يصرف للمستفيد الأول</span>' : ''))}
    ${P('words', 'فقط ' + esc(arWords(v.amount).replace(/\s*فقط لا غير$/, ' لا غير')))}${P('num', `<span dir="ltr">#${esc(N(v.amount))}#</span>`, 'center')}</div>`;
}
const chqPage = (tpl, v, test) => ({ html: `<div style="padding:${+tpl.top || 0}mm 0 0 ${+tpl.left || 0}mm">${chqFace(tpl, v, test)}</div>`, css: tpl.a4 ? '@page{size:A4;margin:0}' : `@page{size:${tpl.W}mm ${tpl.H}mm;margin:0}` });
// print a cheque from the portfolio
ACT.chqPrint = el => {
  if (!chqCan()) return toast(L('طباعة الشيكات للمدير المالي بس', 'Finance only'));
  const q = get('cheques', el.dataset.id); if (!q) return;
  const T = chqTpls(), k0 = chqTplFor(q.acc), done = q.prints || [];
  modal(L('طباعة شيك', 'Print cheque') + ` ${esc(q.no || '')}`, `
    ${done.length ? `<div class="alert warn">${L(`الشيك ده اتطبع قبل كده ${done.length} مرة — آخر مرة ${D(String(done[done.length - 1].at).slice(0, 10))}. اتأكد إنك مش بتطبع ورقة شيك تانية لنفس المبلغ.`, `Printed ${done.length} time(s) before.`)}</div>` : ''}
    <div class="fg">${fld('tpl', L('شكل الشيك', 'Cheque layout'), opt(Object.entries(T).map(([k, t]) => [k, t.name]), k0), 'select')}${fld('date', L('تاريخ الشيك', 'Cheque date'), q.due || TODAY, 'date')}
    ${fld('payee', L('ادفعوا لأمر', 'Pay to'), q.party || '')}${fld('amount', L('المبلغ', 'Amount'), q.amount, 'number')}
    <label class="f"><span><input type="checkbox" name="first"> ${L('يصرف للمستفيد الأول', 'Payee only')}</span></label></div>
    <div id="chqPv" style="overflow:auto;background:#f4f4f4;padding:10px;border-radius:8px"></div>
    <p class="note">${L('حط ورقة الشيك في الطابعة بنفس الاتجاه اللي اتظبط عليه. أول مرة اطبع «تجربة» على ورقة عادية وظبط المقاسات من «إعدادات الشيكات».', 'Feed the cheque the same way as calibrated. First time: print a test on plain paper.')}</p>`,
    `<button class="btn pri" data-go>🖨 ${L('طباعة الشيك', 'Print cheque')}</button><button class="btn" data-test>${L('تجربة على ورقة عادية', 'Test on plain paper')}</button>`,
    f => {
      const val = () => { const o = readForm(f); return { tpl: T[o.tpl], v: { date: o.date, payee: o.payee, amount: +o.amount || 0, first: !!f.querySelector('[name=first]').checked } }; };
      const pv = () => { const { tpl, v } = val(); f.querySelector('#chqPv').innerHTML = `<div style="background:#fff;width:${tpl.W}mm;box-shadow:0 1px 4px #0002">${chqFace(tpl, v, true)}</div>`; };
      f.addEventListener('input', pv); f.addEventListener('change', pv); pv();
      f.querySelector('[data-test]').onclick = () => { const { tpl, v } = val(); const p = chqPage(tpl, v, true); printHtml(p.html, p.css); };
      f.querySelector('[data-go]').onclick = async () => {
        const { tpl, v } = val(); if (!(v.amount > 0) || !v.payee) return toast(L('اكتب المبلغ واسم المستفيد', 'Amount and payee required'));
        if (Math.abs(v.amount - (+q.amount || 0)) > 0.001 && !(await askYesNo(L(`المبلغ ${N(v.amount)} مختلف عن مبلغ الشيك المتسجل ${N(q.amount)}. تطبع برضه؟`, 'Amount differs. Print anyway?')))) return;
        const p = chqPage(tpl, v, false); await printHtml(p.html, p.css);
        const { id, by: _b, at: _a, ...d } = get('cheques', q.id) || q;
        await save('cheques', id, { ...d, prints: [...(d.prints || []), { at: new Date().toISOString(), by: ME.id || '', amount: v.amount, payee: v.payee, tpl: Object.keys(T).find(k => T[k] === tpl) }] }, 'cheque-print');
        dlg().close(); toast(L('اتبعت للطابعة ✓ — واتسجل إن الشيك اتطبع', 'Sent to printer ✓'));
      };
    });
};
// calibration: move each field by millimetres, print a test, save
ACT.chqTplEdit = () => {
  if (!chqCan()) return toast(L('للمدير المالي بس', 'Finance only'));
  const T = chqTpls(); let k = Object.keys(T)[0];
  const form = () => { const t = T[k]; return `<div class="fg">${fld('k', L('البنك', 'Bank'), opt(Object.entries(T).map(([a, b]) => [a, b.name]), k), 'select')}${fld('name', L('اسم الشكل', 'Name'), t.name)}
      ${fld('W', L('عرض الشيك (مم)', 'Width mm'), t.W, 'number')}${fld('H', L('ارتفاع الشيك (مم)', 'Height mm'), t.H, 'number')}
      ${fld('a4', L('الطابعة', 'Printer'), opt([['', L('بتاخد الشيك لوحده (مقاس الشيك)', 'Cheque-size paper')], ['1', L('الشيك بيتحط على ورقة A4 / في الدرج', 'On an A4 sheet')]], t.a4 ? '1' : ''), 'select')}
      ${fld('top', L('إزاحة لتحت (مم)', 'Shift down mm'), t.top || 0, 'number')}${fld('left', L('إزاحة لليمين (مم)', 'Shift right mm'), t.left || 0, 'number')}</div>
      <table class="tbl" style="margin-top:8px"><tr><th>${L('الخانة', 'Field')}</th><th>${L('من الشمال (مم)', 'From left')}</th><th>${L('من فوق (مم)', 'From top')}</th><th>${L('العرض (مم)', 'Width')}</th><th>${L('حجم الخط', 'Font pt')}</th></tr>
      ${Object.keys(CHQ_F).map(fk => `<tr><td>${L(...CHQ_F[fk])}</td>${['x', 'y', 'w', 'fs'].map(a => `<td><input type="number" step="0.5" name="${fk}_${a}" value="${t.f[fk][a]}" style="max-width:90px"></td>`).join('')}</tr>`).join('')}</table>
      <div id="chqPv" style="overflow:auto;background:#f4f4f4;padding:10px;border-radius:8px;margin-top:8px"></div>`; };
  modal(L('إعدادات الشيكات (المقاسات)', 'Cheque layouts'), `<div id="ctBody">${form()}</div><p class="note">${L('الطريقة: اطبع «تجربة» على ورقة عادية، حطها فوق ورقة شيك حقيقية قدام النور، وشوف كل خانة محتاجة تتحرك كام ملّي يمين/شمال/فوق/تحت، وعدّل وجرّب تاني لحد ما تركب بالظبط.', 'Print a test, lay it over a real cheque against the light, adjust, repeat.')}</p>`,
    `<button class="btn pri" data-sv>${L('حفظ', 'Save')}</button><button class="btn" data-test>${L('طباعة تجربة', 'Print test')}</button><button class="btn ghost" data-new>${L('+ بنك تاني', '+ Another bank')}</button>`,
    f => {
      const body = f.querySelector('#ctBody');
      const read = () => { const o = readForm(f), t = T[k]; t.name = o.name || t.name; t.W = +o.W || t.W; t.H = +o.H || t.H; t.a4 = o.a4 === '1'; t.top = +o.top || 0; t.left = +o.left || 0;
        Object.keys(CHQ_F).forEach(fk => ['x', 'y', 'w', 'fs'].forEach(a => { const v = +o[`${fk}_${a}`]; if (!isNaN(v)) t.f[fk] = { ...t.f[fk], [a]: v }; })); };
      const sample = { date: TODAY, payee: L('اسم المستفيد كامل', 'Payee name'), amount: 1250000 };
      const pv = () => { const t = T[k]; body.querySelector('#chqPv').innerHTML = `<div style="background:#fff;width:${t.W}mm;box-shadow:0 1px 4px #0002">${chqFace(t, sample, true)}</div>`; };
      const wire = () => { body.querySelector('[name=k]').onchange = e => { read(); k = e.target.value; body.innerHTML = form(); wire(); pv(); }; };
      f.addEventListener('input', e => { if (e.target.name !== 'k') { read(); pv(); } }); wire(); pv();
      f.querySelector('[data-test]').onclick = () => { read(); const p = chqPage(T[k], sample, true); printHtml(p.html, p.css); };
      f.querySelector('[data-new]').onclick = () => { read(); const n = 'b' + Date.now().toString(36); T[n] = JSON.parse(JSON.stringify(CHQ_TPL0.nbe)); T[n].name = L('بنك جديد', 'New bank'); k = n; body.innerHTML = form(); wire(); pv(); };
      f.querySelector('[data-sv]').onclick = async () => { read(); const { id: _i, by: _b, at: _a, ...keep } = S.settings?.chqtpl || {};
        if (await save('settings', 'chqtpl', { ...keep, t: T }, 'cheque-layout')) { dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓')); } };
    });
};
// buttons: on every issued out-cheque, and «إعدادات الشيكات» at the top of the cheques tab
const chqPrintBtn = q => q.dir === 'out' && ['issued', 'bounced', 'draft', 'portfolio'].includes(q.status || 'issued') && chqCan() ? ` <button class="btn sm" data-act="chqPrint" data-id="${esc(q.id)}">🖨 ${L('طباعة الشيك', 'Print')}${(q.prints || []).length ? ` <span class="pill warn">${N(q.prints.length)}</span>` : ''}</button>` : '';
{ const base = VIEWS.treasury.chq; VIEWS.treasury.chq = function () {
  const h = base.apply(this, arguments);
  return (chqCan() ? `<div class="bar" style="margin-bottom:6px"><span class="grow"></span><button class="btn sm" data-act="chqTplEdit">⚙ ${L('إعدادات طباعة الشيكات (الأهلي / CIB)', 'Cheque print layouts')}</button></div>` : '') + h;
}; }
