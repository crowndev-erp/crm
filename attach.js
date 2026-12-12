'use strict';
/* ================= Attachments (PDF / images) on vouchers, certificates, contracts and project legal papers ================= */
// stored on each record as att: [{ id, n: file name, t: type, s: size, at, by, k: kind }] — older records kept a single id string
const attList = r => { const a = r?.att; if (!a) return []; return (Array.isArray(a) ? a : [a]).map(x => typeof x === 'string' ? { id: x, n: L('مرفق', 'Attachment') } : x).filter(x => x && x.id); };
const attUrl = id => (window.LOCAL ? '' : '/_blob/' + encodeURIComponent(id));
const ATT_REQ = () => ({ txIn: true, txOut: true, certs: true, contracts: true, ...(get('settings', 'attach') || {}) });
const attRequired = (c, d) => { const r = ATT_REQ(); return c === 'txns' ? (d.dir === 'in' ? r.txIn : r.txOut) && d.cat !== 'xfer' : c === 'certs' ? r.certs : c === 'contracts' ? r.contracts : false; };
const attHint = c => attRequired(c, { dir: 'out' }) || (c === 'txns' && attRequired(c, { dir: 'in' })) ? L(' — مطلوب', ' — required') : L(' — اختياري', ' — optional');
// the file picker that goes into every voucher / certificate / contract form
const attFld = (c = 'txns') => `<label class="f wide attf">${L('المرفقات: صورة أو PDF (فاتورة، إيصال، شيك، تحويل…)', 'Attachments: image or PDF')}<span class="note">${L('تقدر تختار أكتر من ملف', 'You can pick several files')}${attHint(c)}</span><input type="file" name="attf" multiple accept="image/*,application/pdf"></label>`;
async function attUpload(files) {
  const assets = await claude.use('assets');
  if (!assets) { toast(L('رفع الملفات مش متاح لصلاحيتك', 'Uploads are not available for your access')); return null; }
  const out = [];
  for (const f of files) {
    if (f.size > 20 * 1024 * 1024) { toast(L(`الملف ${f.name} أكبر من 20 ميجا`, `${f.name} is over 20 MB`)); return null; }
    try { const r = await assets.upload(f); out.push({ id: r.id, n: f.name, t: f.type || r.contentType || '', s: f.size, at: new Date().toISOString(), by: ME.id || '' }); }
    catch (e) { console.error(e); toast(L(`تعذر رفع ${f.name}`, `Could not upload ${f.name}`)); return null; }
  }
  return out;
}
// called by save() for a new voucher / certificate / contract created from a form
async function attFromForm(c, id, data, action) {
  if (!['txns', 'certs', 'contracts'].includes(c) || S[c]?.[id] || action || data.imp) return data;
  const inp = document.querySelector('dialog[open] input[name="attf"]');
  const { attf: _x, file: _y, ...d } = data;
  if (!inp) return d;
  const files = [...(inp.files || [])];
  if (!files.length) {
    if (!d.pair && attRequired(c, d) && !attList(d).length) {
      // the form stays open: attach a file, or confirm saving without one (recorded on the document)
      const go = await askYesNo(`<b>${L('مفيش مرفقات للمستند ده.', 'This document has no attachment.')}</b><br>${L('متأكد إنك عايز تحفظه من غير صورة أو PDF؟', 'Save it without an image or PDF?')}`, L('احفظ من غير مرفقات', 'Save without attachment'), L('ارجع أرفق ملف', 'Go back and attach'));
      if (!go) { inp.focus(); inp.closest('label')?.classList.add('need'); return null; }
      return { ...d, noAtt: { by: ME.id || '', at: new Date().toISOString() } };
    }
    return d;
  }
  const up = await attUpload(files); if (!up) return null;
  try { inp.value = ''; } catch (e) {}
  return { ...d, att: [...attList(d), ...up] };
}
/* ---------- viewer ---------- */
const attKindIco = a => /pdf/i.test(a.t || a.n || '') ? 'PDF' : L('صورة', 'Image');
async function attSrc(a) { if (window.LOCAL || window.DOMAIN) { const assets = await claude.use('assets'); return assets?.url ? await assets.url(a.id) : ''; } return attUrl(a.id); }
ACT.viewAtt = async el => {
  const c = el.dataset.c, r = get(c, el.dataset.id); if (!r) return;
  const list0 = attList(r), canAdd = CAN.write;
  const title = c === 'projects' ? L('الأوراق القانونية — ', 'Legal papers — ') + esc(r.name || r.id) : L('المرفقات', 'Attachments') + ' — ' + esc(r.sn || r.doc || r.name || '');
  modal(title, `<div class="attgrid">${list0.length ? list0.map((a, i) => `<div class="attc" data-i="${i}"><div class="attv"><span class="note">…</span></div><div class="attn"><b>${esc(a.n || '')}</b><span class="note">${attKindIco(a)}${a.at ? ' · ' + D(a.at.slice(0, 10)) : ''}${a.by ? ' · ' + uname(a.by) : ''}</span></div><a class="btn sm" data-open target="_blank" rel="noopener">${L('فتح', 'Open')}</a></div>`).join('') : empty(L('لا توجد مرفقات بعد', 'No attachments yet'))}</div>
    ${canAdd ? `<div class="fg" style="margin-top:12px">${c === 'projects' ? fld('kind', L('نوع الورقة', 'Paper type'), opt([['', '—'], ['ترخيص بناء', L('ترخيص بناء', 'Building permit')], ['عقد أرض', L('عقد شراء الأرض', 'Land contract')], ['توكيل', L('توكيل', 'Power of attorney')], ['رسومات معتمدة', L('رسومات معتمدة', 'Approved drawings')], ['عقد شراكة', L('عقد شراكة', 'Partnership contract')], ['أخرى', L('أخرى', 'Other')]]), 'select') : ''}<label class="f wide">${L('إضافة ملفات', 'Add files')}<input type="file" name="more" multiple accept="image/*,application/pdf"></label></div>` : ''}`,
    canAdd ? `<button class="btn pri" data-ok>${L('رفع', 'Upload')}</button>` : '', async (f, d) => {
      d.classList.add('wide');
      for (const box of f.querySelectorAll('.attc')) {
        const a = list0[+box.dataset.i], src = await attSrc(a), v = box.querySelector('.attv'), o = box.querySelector('[data-open]');
        if (!src) { v.innerHTML = `<span class="note">${L('الملف مش متاح هنا', 'File not available here')}</span>`; continue; }
        o.href = src;
        if (/pdf/i.test(a.t || a.n || '')) { v.innerHTML = '<iframe title="pdf"></iframe>'; v.querySelector('iframe').src = src; }
        else { v.innerHTML = '<img alt="">'; v.querySelector('img').src = src; }
      }
      const ok = f.querySelector('[data-ok]'); if (ok) ok.onclick = async () => {
        const files = [...(f.querySelector('[name=more]').files || [])]; if (!files.length) return toast(L('اختار ملف الأول', 'Choose a file first'));
        const up = await attUpload(files); if (!up) return;
        const kind = f.querySelector('[name=kind]')?.value || '';
        const cur = get(c, r.id), { id: _i, by: _b, at: _a, ...dd } = cur;
        if (await save(c, r.id, { ...dd, att: [...attList(cur), ...up.map(x => ({ ...x, ...(kind ? { k: kind } : {}) }))] }, 'attach')) { toast(L(`اترفع ${up.length} ملف ✓`, `${up.length} file(s) uploaded ✓`)); ACT.viewAtt(el); }
      };
    });
};
const attBtn = (c, r, label) => { const n = attList(r).length; return `<button class="btn sm${n ? '' : ' ghost'}" data-act="viewAtt" data-c="${c}" data-id="${esc(r.id)}">📎 ${label || L('المرفقات', 'Attachments')}${n ? ` (${N(n)})` : ''}</button>`; };

/* ---------- document vault: every attachment in one searchable place ---------- */
function vaultRows() {
  const rows = [];
  const push = (c, r, kind, who, ref, pid) => attList(r).forEach(a => rows.push({ c, r, a, kind, who, ref, pid, d: (a.at || r.date || '').slice(0, 10) }));
  list('txns').forEach(t => push('txns', t, t.dir === 'in' ? L('سند قبض', 'Receipt') : L('سند صرف', 'Payment'), t.party || '', t.sn || t.doc || '', t.pid));
  list('certs').forEach(x => push('certs', x, x.kind === 'po' ? L('أمر شراء', 'PO') : L('مستخلص', 'Certificate'), get('vendors', x.vendor)?.name || '', x.doc || '', x.pid));
  list('contracts').forEach(k => push('contracts', k, L('عقد', 'Contract'), get('customers', k.cust)?.name || '', `${k.doc || ''} ${get('units', k.unit)?.code || ''}`, k.pid));
  list('projects').forEach(p => attList(p).forEach(a => rows.push({ c: 'projects', r: p, a, kind: a.k || L('ورقة قانونية', 'Legal paper'), who: '', ref: p.name || p.id, pid: p.id, d: (a.at || '').slice(0, 10) })));
  return rows.sort((x, y) => (y.d || '').localeCompare(x.d || ''));
}
VIEWS.vault = {
  t: ['أرشيف <b>المرفقات</b>', '<b>Document</b> vault'],
  render() {
    const q = nS(Q.vq || ''), k = Q.vk || '', all = vaultRows();
    const rows = all.filter(x => (!k || x.c === k) && (!q || nS(`${x.who} ${x.ref} ${x.pid || ''} ${x.a.n || ''} ${x.kind}`).includes(q)));
    const r = ATT_REQ(), fin = typeof canFin === 'function' ? canFin() : CAN.approve;
    const chk = (key, lbl) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-chg="attReq" value="${key}" ${r[key] ? 'checked' : ''} ${fin ? '' : 'disabled'}> ${lbl}</label>`;
    return `<div class="bar" style="flex-wrap:wrap"><input class="search" placeholder="${L('ابحث باسم العميل أو المورد أو رقم الوحدة أو رقم السند…', 'Search customer, vendor, unit or voucher no.')}" data-inp="vq" value="${esc(Q.vq || '')}">
      <select style="max-width:200px" data-chg="vk">${opt([['', L('كل الأنواع', 'All types')], ['txns', L('سندات القبض والصرف', 'Vouchers')], ['certs', L('مستخلصات وأوامر شراء', 'Certificates & POs')], ['contracts', L('عقود الوحدات', 'Unit contracts')], ['projects', L('أوراق المشروعات القانونية', 'Project legal papers')]], k)}</select><span class="note">${N(rows.length)} ${L('ملف', 'files')}</span></div>
      ${rows.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('النوع', 'Type') }, { h: L('العميل / المورد', 'Customer / vendor') }, { h: L('المرجع', 'Reference') }, { h: L('المشروع', 'Project') }, { h: L('الملف', 'File') }, { h: '' }],
        rows.slice(0, 500).map(x => `<tr>${td(x.d ? D(x.d) : '')}${td(esc(x.kind))}${td(esc(x.who))}${td(`<span class="num">${esc(x.ref)}</span>`)}${td(esc(x.pid || ''))}${td(`${attKindIco(x.a)} · ${esc(x.a.n || '')}`)}${td(`<button class="btn sm" data-act="viewAtt" data-c="${x.c}" data-id="${esc(x.r.id)}">${L('عرض', 'View')}</button>`)}</tr>`), '', 'stack') : empty(L('مفيش مرفقات بالبحث ده', 'No attachments match'))}
      <div class="card" style="margin-top:14px"><h2>${L('المرفقات المطلوبة قبل الحفظ', 'Attachments required before saving')}</h2><div style="display:flex;flex-wrap:wrap;gap:8px 22px">${chk('txOut', L('سندات الصرف', 'Payments'))}${chk('txIn', L('سندات القبض', 'Receipts'))}${chk('certs', L('المستخلصات وأوامر الشراء', 'Certificates & POs'))}${chk('contracts', L('عقود الوحدات', 'Unit contracts'))}</div>
      <p class="note">${fin ? L('المعلّم عليه مايتحفظش من غير صورة أو PDF. تحويلات الخزائن مستثناة.', 'Ticked items cannot be saved without an image or PDF. Treasury transfers are exempt.') : L('التعديل للمدير المالي', 'Finance manager only')}</p></div>`;
  }
};
ACT.vk = el => { Q.vk = el.value; render(); };
ACT.attReq = async el => { const cur = ATT_REQ(); const { id: _i, by: _b, at: _a, ...d } = cur; d[el.value] = el.checked; if (await save('settings', 'attach', d, 'attach-settings')) toast(L('اتحفظ ✓', 'Saved ✓')); };
