'use strict';
/* ================= review fixes: chart of accounts edits · clear attachments · top scrollbar · column sort · drill-down ================= */
/* ---------- chart of accounts: add sub-accounts, delete unused custom ones ---------- */
const COA_STD = new Set(COA.map(r => r[0]));
function coaSync() {
  const cfg = S.settings?.coa || {}, add = cfg.add || [];
  for (let i = COA.length - 1; i >= 0; i--) if (!COA_STD.has(COA[i][0])) COA.splice(i, 1);
  for (const a of [...add].sort((x, y) => x[0].localeCompare(y[0]))) {
    let at = COA.length; for (let i = 0; i < COA.length; i++) if (COA[i][0].startsWith(a[4] || '~') || COA[i][0] === a[4]) at = i + 1;
    COA.splice(at, 0, [a[0], a[1], a[2], a[3] || a[2], true]);
    if (a[5] && SUBS[a[5]] && a[6] && !SUBS[a[5]].some(s => s[0] === a[6])) SUBS[a[5]].push([a[6], a[0]]);
  }
}
const coaUsed = code => typeof journal === 'function' && journal().some(e => e.l.some(x => x[0] === code));
{ const base = VIEWS.coa.tree; VIEWS.coa.tree = function () {
  coaSync();
  const can = (ACCESS.base || CAN).owner || CAN.approve;
  return `<p class="sub">${L('وفق معيار المحاسبة المصري (48). تقدر تضيف حساب فرعي تحت أي حساب، وتربطه ببند فرعي عشان السندات تروح عليه. الحسابات الأساسية مش بتتمسح عشان القوائم المالية، والحساب المضاف بيتمسح بس لو مفيش عليه قيود.', 'Add sub-accounts under any account; custom unused accounts can be deleted.')}</p>
    ${table([{ h: L('الكود', 'Code') }, { h: L('الحساب', 'Account') }, { h: '' }], COA.map(r => `<tr>${td(`<span class="num">${r[0]}</span>`)}<td class="l${r[1]}">${L(r[2], r[3])}${r[4] ? ` <span class="pill">${L('مضاف', 'custom')}</span>` : ''}</td>${td(can ? `<button class="btn sm ghost" data-act="coaAdd" data-p="${r[0]}">${L('+ فرعي', '+ Sub')}</button>${r[4] ? ` <button class="btn sm ghost" data-act="coaDel" data-c="${r[0]}">${L('حذف', 'Delete')}</button>` : ''}` : '')}</tr>`), '', 'tree')}`;
}; }
ACT.coaAdd = el => {
  coaSync(); const p = COA.find(r => r[0] === el.dataset.p); if (!p) return;
  const kids = COA.filter(r => r[0].startsWith(p[0]) && r[0].length > p[0].length && r[1] === p[1] + 1).map(r => r[0]);
  const step = p[0].length >= 4 ? 2 : p[0].length >= 2 ? 2 : 1, next = kids.length ? String(Math.max(...kids.map(k => +k.slice(p[0].length))) + 1).padStart(step, '0') : '01'.slice(-step);
  modal(L('حساب فرعي جديد تحت', 'New sub-account under') + ` ${p[0]} — ${L(p[2], p[3])}`, `<div class="fg">
    ${fld('code', L('الكود', 'Code'), p[0] + next)}${fld('ar', L('اسم الحساب', 'Account name'), '', 'text', 'req')}${fld('en', L('الاسم بالإنجليزي (اختياري)', 'English name (optional)'), '')}
    ${fld('cat', L('اربطه ببند في السندات (اختياري)', 'Link to a voucher item (optional)'), opt([['', '—'], ...Object.entries(CATS).map(([k, v]) => [k, L(v[0], v[1])])]), 'select')}${fld('sub', L('اسم البند الفرعي', 'Sub-item name'), '')}</div>
    <p class="note">${L('لو ربطته ببند فرعي، أي سند بالبند ده هيتقيّد على الحساب الجديد.', 'Vouchers with that sub-item will post to this account.')}</p>`,
    `<button class="btn pri" data-ok>${L('إضافة', 'Add')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), code = String(o.code || '').trim(); if (!/^\d+$/.test(code) || !code.startsWith(p[0]) || code === p[0]) return toast(L('الكود لازم يبدأ بكود الحساب الأب ويكون أرقام بس', 'Code must start with the parent code'));
      if (COA.some(r => r[0] === code)) return toast(L('الكود ده موجود', 'Code exists')); if (!o.ar) return toast(L('اكتب اسم الحساب', 'Enter a name'));
      const cfg = S.settings?.coa || {}, { id: _i, by: _b, at: _a, ...k } = cfg;
      if (await save('settings', 'coa', { ...k, add: [...(cfg.add || []), [code, p[1] + 1, o.ar, o.en || '', p[0], o.cat || '', o.sub || '']] }, 'coa-add')) { dlg().close(); coaSync(); toast(L('اتضاف الحساب ✓', 'Added ✓')); render(); }
    });
};
ACT.coaDel = async el => {
  const c = el.dataset.c; if (COA_STD.has(c)) return toast(L('الحسابات الأساسية مش بتتمسح', 'Standard accounts cannot be deleted'));
  if (coaUsed(c)) return toast(L('الحساب عليه قيود — مينفعش يتمسح', 'The account has entries'), 'bad');
  if (COA.some(r => r[0] !== c && r[0].startsWith(c))) return toast(L('امسح الحسابات الفرعية اللي تحته الأول', 'Delete its sub-accounts first'));
  if (!(await askYesNo(L(`تحذف الحساب ${c}؟`, `Delete account ${c}?`)))) return;
  const cfg = S.settings?.coa || {}, { id: _i, by: _b, at: _a, ...k } = cfg, gone = (cfg.add || []).find(a => a[0] === c);
  if (gone?.[5] && SUBS[gone[5]]) { const j = SUBS[gone[5]].findIndex(s => s[1] === c); if (j >= 0) SUBS[gone[5]].splice(j, 1); }
  if (await save('settings', 'coa', { ...k, add: (cfg.add || []).filter(a => a[0] !== c) }, 'coa-delete')) { coaSync(); toast(L('اتمسح', 'Deleted')); render(); }
};
/* ---------- trial balance → entries of that account · accounts → their vouchers ---------- */
{ const base = VIEWS.coa.rows; VIEWS.coa.rows = function () { const r = base.call(this); return Q.jeA ? r.filter(e => e.l.some(x => x[0] === Q.jeA)) : r; }; }
{ const base = VIEWS.coa.je; VIEWS.coa.je = function () { return (Q.jeA ? `<div class="alert">${L('قيود حساب', 'Entries of account')} <b class="num">${esc(Q.jeA)}</b> — ${esc(coaName(Q.jeA))} <button class="btn sm ghost" data-act="jeAclr">${L('كل الحسابات', 'All accounts')}</button></div>` : '') + base.call(this); }; }
ACT.jeAclr = () => { Q.jeA = ''; render(); };
ACT.drillAcc = el => { Q.jeA = el.dataset.c; location.hash = '#reports/je'; };
ACT.drillTx = el => { Q.tf = { ...(Q.tf || {}), acc: el.dataset.a }; location.hash = '#finance/tx'; };
/* ---------- attachments: re-encode big / odd images so they upload and show clearly; full-screen viewer ---------- */
{ const base = attUpload; attUpload = async function (files) {
  const out = [];
  for (const f of files) {
    if (!/^image\//.test(f.type) || /svg|gif/.test(f.type)) { out.push(f); continue; }
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); });
      const big = Math.max(img.naturalWidth, img.naturalHeight), k = Math.min(1, 3000 / big);
      if (k === 1 && f.size < 4 * 1024 * 1024 && /jpe?g|png|webp/.test(f.type)) { out.push(f); continue; }
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9));
      out.push(b ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f);
    } catch (e) {
      toast(L(`الصورة «${f.name}» بصيغة المتصفح مش بيقراها (غالباً HEIC من الآيفون). هتترفع زي ما هي، بس الأفضل تخلي الكاميرا تصوّر JPG (الإعدادات ← الكاميرا ← التنسيقات ← الأكثر توافقاً).`, `${f.name}: format not readable (HEIC?). Uploading as is.`));
      out.push(f);
    }
  }
  return base(out);
}; }
document.addEventListener('click', async e => {
  const v = e.target.closest('.attv'); if (!v) return;
  const src = v.querySelector('img')?.src || v.querySelector('iframe')?.src; if (!src) return;
  const pdf = !!v.querySelector('iframe'), ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(20,10,15,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px';
  let rot = 0, z = 1;
  ov.innerHTML = `<div style="display:flex;gap:8px"><button class="btn sm" data-z="1">＋</button><button class="btn sm" data-z="-1">－</button>${pdf ? '' : `<button class="btn sm" data-r>${L('تدوير', 'Rotate')}</button>`}<a class="btn sm" href="${src}" target="_blank" rel="noopener" download>${L('تنزيل', 'Download')}</a><button class="btn sm pri" data-x>${L('إغلاق', 'Close')}</button></div>
    <div style="flex:1;width:100%;overflow:auto;display:flex;align-items:center;justify-content:center">${pdf ? `<iframe src="${src}" style="width:min(1000px,96vw);height:86vh;border:0;background:#fff"></iframe>` : `<img src="${src}" style="max-width:96vw;max-height:84vh;background:#fff;transition:transform .15s">`}</div>`;
  const im = ov.querySelector('img'), ap = () => im && (im.style.transform = `rotate(${rot}deg) scale(${z})`);
  ov.addEventListener('click', x => { if (x.target.dataset.x !== undefined || x.target === ov) ov.remove(); if (x.target.dataset.r !== undefined) { rot = (rot + 90) % 360; ap(); } if (x.target.dataset.z) { z = Math.max(.5, Math.min(4, z + (+x.target.dataset.z) * .25)); ap(); } });
  (document.querySelector('dialog[open]') || document.body).appendChild(ov);
});
/* ---------- tables: scrollbar on top too · sort by clicking a header · drill-down links ---------- */
function tblEnhance() {
  const view = document.getElementById('view'); if (!view) return;
  view.querySelectorAll('table').forEach(t => {
    if (t.dataset.enh || t.closest('dialog')) return; t.dataset.enh = 1;
    // top scrollbar mirrored with the table's own horizontal scroll
    const box = t.parentElement; if (box && box.scrollWidth > box.clientWidth + 4 && !box.previousElementSibling?.classList?.contains('topscroll')) {
      const top = document.createElement('div'); top.className = 'topscroll'; top.style.cssText = 'overflow-x:auto;overflow-y:hidden;height:14px;margin:0 0 2px';
      top.innerHTML = `<div style="height:1px;width:${box.scrollWidth}px"></div>`; box.parentNode.insertBefore(top, box);
      let lock = false; top.addEventListener('scroll', () => { if (lock) return; lock = true; box.scrollLeft = top.scrollLeft; lock = false; }); box.addEventListener('scroll', () => { if (lock) return; lock = true; top.scrollLeft = box.scrollLeft; lock = false; });
    }
    // header sort (not for the chart-of-accounts tree)
    if (t.classList.contains('tree')) return;
    const head = t.querySelector('thead tr') || t.querySelector('tr'); if (!head || !head.querySelector('th')) return;
    [...head.children].forEach((th, ci) => {
      if (!th.innerText.trim()) return; th.style.cursor = 'pointer'; th.title = L('اضغط للترتيب', 'Click to sort');
      th.addEventListener('click', () => {
        const body = [...t.querySelectorAll('tbody tr')].filter(tr => tr.closest('table') === t && !tr.dataset.tfx); if (body.length < 2) return;
        const dir = th.dataset.sd === 'asc' ? 'desc' : 'asc'; head.querySelectorAll('th').forEach(x => { delete x.dataset.sd; x.textContent = x.textContent.replace(/ [▲▼]$/, ''); }); th.dataset.sd = dir; th.textContent += dir === 'asc' ? ' ▲' : ' ▼';
        const key = tr => { const x = (tr.children[ci]?.innerText || '').trim(), d = x.match(/(\d{2})\/(\d{2})\/(\d{4})/); if (d) return `${d[3]}${d[2]}${d[1]}`; const n = x.replace(/[,\s]/g, ''); return /^-?\d+(\.\d+)?/.test(n) ? parseFloat(n) : x; };
        body.sort((a, b) => { const x = key(a), y = key(b), r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar', { numeric: true }); return dir === 'asc' ? r : -r; });
        const tb = body[0].parentNode; body.forEach(tr => tb.appendChild(tr)); t.querySelectorAll('tr[data-tfx]').forEach(r => tb.appendChild(r));
      });
    });
  });
  // drill-down: trial balance account → its entries; treasury account → its vouchers
  const h = location.hash;
  if (/^#reports\/tb/.test(h)) view.querySelectorAll('table tr').forEach(tr => { const c = tr.children[0]?.innerText?.trim(); if (/^\d{1,8}$/.test(c || '') && !tr.dataset.dr) { tr.dataset.dr = 1; tr.style.cursor = 'pointer'; tr.title = L('اضغط لعرض القيود', 'Click for entries'); tr.addEventListener('click', () => ACT.drillAcc({ dataset: { c } })); } });
}
{ const base = window.render; window.render = function () { try { coaSync(); } catch (e) {} const r = base.apply(this, arguments); try { tblEnhance(); } catch (e) { console.error(e); } return r; }; }
// vouchers filtered by account (drill-down from the treasury accounts list)
{ const base = VIEWS.treasury.tx; VIEWS.treasury.tx = function () { const f = Q.tf || {}; if (!f.acc) return base.call(this); const keep = S.txns; try { S.txns = Object.fromEntries(Object.entries(S.txns || {}).filter(([, t]) => t.acc === f.acc)); return `<div class="alert">${L('سندات حساب', 'Vouchers of')} <b>${esc(get('accounts', f.acc)?.name || f.acc)}</b> <button class="btn sm ghost" data-act="tfAccClr">${L('كل الحسابات', 'All accounts')}</button></div>` + base.call(this); } finally { S.txns = keep; } }; }
ACT.tfAccClr = () => { Q.tf = { ...(Q.tf || {}), acc: '' }; render(); };
{ const base = VIEWS.treasury.acc; VIEWS.treasury.acc = function () { return base.call(this).replace(/<tr>(<td[^>]*>\s*<b>([^<]+)<\/b>)/g, (m, cell, name) => { const a = list('accounts').find(x => x.name === name); return a ? `<tr style="cursor:pointer" data-act="drillTx" data-a="${esc(a.id)}" title="${L('اضغط لعرض السندات', 'Click for vouchers')}">${cell}` : m; }); }; }
