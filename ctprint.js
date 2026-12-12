'use strict';
/* ================= sale contract for printing on the company's letterhead =================
   settings.ctpl  {title, clauses:[{id, h, t}], top, bottom, side, size, co, rep, repTitle, maint}  — the approved template
   contracts.print {clauses:[{id, h, t}], mod:[ids changed vs template], st: 'draft'|'pending'|'approved', ap:{by,at,hash}, printed:[{by,at}], hist:[{by,at,ids}]}
   placeholders: {{…}} filled from the customer, unit, project and schedule at print time. */
const CT_VARS = [
  ['date', 'تاريخ العقد'], ['day', 'يوم التحرير'], ['co', 'اسم الشركة'], ['rep', 'ممثل الشركة'], ['repTitle', 'صفة ممثل الشركة'],
  ['customer', 'اسم العميل'], ['nid', 'الرقم القومي للعميل'], ['address', 'عنوان العميل'], ['phone', 'موبايل العميل'],
  ['project', 'اسم المشروع'], ['location', 'موقع المشروع'], ['unit', 'رقم الوحدة'], ['type', 'نوع الوحدة'], ['floor', 'الدور'], ['area', 'المساحة م²'],
  ['price', 'إجمالي الثمن (رقم)'], ['priceWords', 'إجمالي الثمن (حروف)'], ['down', 'المقدم (رقم)'], ['downWords', 'المقدم (حروف)'], ['rest', 'الباقي بعد المقدم'], ['count', 'عدد الأقساط'],
  ['first', 'تاريخ أول قسط'], ['last', 'تاريخ آخر قسط'], ['maint', 'وديعة الصيانة'], ['schedule', 'جدول الأقساط'], ['delivery', 'موعد التسليم'], ['docNo', 'رقم العقد']];
const CT0 = {
  title: 'عقد بيع وحدة', top: 45, bottom: 25, side: 20, size: 13, co: 'شركة كراون للتطوير العقاري', rep: '', repTitle: 'بصفته الممثل القانوني للشركة',
  clauses: [
    { id: 'c0', h: 'الأطراف', t: 'إنه في يوم {{day}} الموافق {{date}} تحرر هذا العقد بين كل من:\nأولاً: {{co}} ويمثلها السيد/ {{rep}} {{repTitle}} — «طرف أول بائع».\nثانياً: السيد/ {{customer}} — رقم قومي {{nid}} — المقيم في {{address}} — موبايل {{phone}} — «طرف ثان مشترٍ».\nوقد أقر الطرفان بأهليتهما للتعاقد واتفقا على ما يلي:' },
    { id: 'c1', h: 'البند الأول — التمهيد', t: 'يمتلك الطرف الأول مشروع {{project}} الكائن في {{location}}، وقد رغب الطرف الثاني في شراء الوحدة المبينة بهذا العقد بعد المعاينة النافية للجهالة، ويعتبر هذا التمهيد جزءاً لا يتجزأ من العقد.' },
    { id: 'c2', h: 'البند الثاني — المبيع', t: 'باع الطرف الأول للطرف الثاني القابل لذلك الوحدة رقم ({{unit}}) — {{type}} — بالدور {{floor}} بمساحة إجمالية تقريبية {{area}} م² بمشروع {{project}}.' },
    { id: 'c3', h: 'البند الثالث — الثمن وطريقة السداد', t: 'تم هذا البيع نظير ثمن إجمالي قدره {{price}} جنيه ({{priceWords}})، سدد منه الطرف الثاني مقدماً قدره {{down}} جنيه ({{downWords}})، والباقي {{rest}} جنيه يسدد على {{count}} قسطاً تبدأ في {{first}} وتنتهي في {{last}} طبقاً للجدول التالي:\n{{schedule}}' },
    { id: 'c4', h: 'البند الرابع — التأخير في السداد', t: 'في حالة تأخر الطرف الثاني عن سداد أي قسط في موعده يحق للطرف الأول احتساب غرامة تأخير طبقاً لسياسة الشركة، وفي حالة التأخر عن سداد قسطين متتاليين يحق للطرف الأول فسخ العقد بعد إنذار الطرف الثاني.' },
    { id: 'c5', h: 'البند الخامس — التسليم', t: 'يلتزم الطرف الأول بتسليم الوحدة في موعد غايته {{delivery}}، ويشترط للتسليم سداد جميع الأقساط المستحقة حتى تاريخه ووديعة الصيانة.' },
    { id: 'c6', h: 'البند السادس — وديعة الصيانة', t: 'يلتزم الطرف الثاني بسداد وديعة صيانة قدرها {{maint}} جنيه قبل الاستلام، تخصص لأعمال الصيانة الدورية للأجزاء المشتركة بالمشروع.' },
    { id: 'c7', h: 'البند السابع — التصرف في الوحدة', t: 'لا يحق للطرف الثاني التنازل عن هذا العقد أو التصرف في الوحدة للغير قبل سداد كامل الثمن إلا بموافقة كتابية من الطرف الأول.' },
    { id: 'c8', h: 'البند الثامن — الاختصاص', t: 'تختص المحاكم المصرية بنظر أي نزاع ينشأ عن تنفيذ هذا العقد أو تفسيره.' },
    { id: 'c9', h: 'البند التاسع — النسخ', t: 'تحرر هذا العقد من نسختين بيد كل طرف نسخة للعمل بموجبها عند اللزوم.\n\nالطرف الأول (البائع)\t\t\t\tالطرف الثاني (المشتري)\nالاسم: ............................\t\t\tالاسم: ............................\nالتوقيع: ............................\t\t\tالتوقيع: ............................' }] };
const CTPL = () => { const s = S.settings?.ctpl; return s && s.clauses ? { ...CT0, ...s } : CT0; };
/* ---------- numbers to Arabic words (whole pounds) ---------- */
function tafqeet(n) {
  n = Math.round(+n || 0); if (!n) return 'صفر';
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'], hund = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  const three = x => { const h = Math.floor(x / 100), r = x % 100, p = []; if (h) p.push(hund[h]); if (r) { if (r < 20) p.push(ones[r]); else { const o = r % 10; p.push(o ? `${ones[o]} و${tens[Math.floor(r / 10)]}` : tens[Math.floor(r / 10)]); } } return p.join(' و'); };
  const scale = (x, one, two, few, many) => x === 1 ? one : x === 2 ? two : x <= 10 ? `${three(x)} ${few}` : `${three(x)} ${many}`;
  const parts = [], b = Math.floor(n / 1e9), m = Math.floor(n / 1e6) % 1000, k = Math.floor(n / 1e3) % 1000, r = n % 1000;
  if (b) parts.push(scale(b, 'مليار', 'ملياران', 'مليارات', 'مليار'));
  if (m) parts.push(scale(m, 'مليون', 'مليونان', 'ملايين', 'مليون'));
  if (k) parts.push(scale(k, 'ألف', 'ألفان', 'آلاف', 'ألف'));
  if (r) parts.push(three(r));
  return parts.join(' و') + ' جنيهاً مصرياً لا غير';
}
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const dAr = d => d ? String(d).split('-').reverse().join('/') : '..../..../........';
function ctVals(c) {
  const T = CTPL(), u = get('units', c.unit) || {}, cu = get('customers', c.cust) || {}, p = get('projects', c.pid) || {};
  const ins = (c.inst || []).filter(i => i.k !== 'maintenance' && i.k !== 'penalty'), down = sum(ins.filter(i => i.k === 'down'), i => +i.a), rest = ins.filter(i => i.k !== 'down');
  const total = +c.price || sum(ins, i => +i.a), maint = sum((c.inst || []).filter(i => i.k === 'maintenance'), i => +i.a) || +c.maint || 0, dl = (c.inst || []).find(i => i.k === 'delivery')?.d || c.delivery || p.delivery || '';
  const dash = '............';
  return { date: dAr(c.date), day: c.date ? DAYS_AR[parseD(c.date).getDay()] : dash, co: T.co || dash, rep: T.rep || dash, repTitle: T.repTitle || '', customer: cu.name || dash, nid: cu.nid || dash, address: cu.addr || cu.address || dash, phone: cu.phone || dash,
    project: p.name || c.pid || dash, location: p.loc || p.region || p.address || dash, unit: u.code || dash, type: u.utype || (u.type === 'com' ? 'وحدة تجارية' : u.type === 'adm' ? 'وحدة إدارية' : 'وحدة سكنية'), floor: u.floor || dash, area: u.area ? N(u.area) : dash,
    price: N(total), priceWords: tafqeet(total), down: N(down), downWords: tafqeet(down), rest: N(total - down), count: N(rest.length), first: dAr(rest[0]?.d), last: dAr(rest[rest.length - 1]?.d), maint: maint ? N(maint) : dash, delivery: dl ? dAr(dl) : dash, docNo: c.doc || c.id,
    schedule: ins };
}
function ctFill(t, V, html) {
  return String(t || '').replace(/\{\{(\w+)\}\}/g, (m, k) => {
    if (k === 'schedule') return html ? `</p><table style="width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:inherit">${'<tr><th style="border:1px solid #000;padding:3px 6px">م</th><th style="border:1px solid #000;padding:3px 6px">البيان</th><th style="border:1px solid #000;padding:3px 6px">تاريخ الاستحقاق</th><th style="border:1px solid #000;padding:3px 6px">المبلغ</th></tr>'}${V.schedule.map((i, n) => `<tr><td style="border:1px solid #000;padding:2px 6px;text-align:center">${n + 1}</td><td style="border:1px solid #000;padding:2px 6px">${esc(KINDS[i.k]?.[0] || '')}</td><td style="border:1px solid #000;padding:2px 6px;text-align:center">${dAr(i.d)}</td><td style="border:1px solid #000;padding:2px 6px;text-align:left">${N(i.a)}</td></tr>`).join('')}</table><p style="margin:0">` : V.schedule.map((i, n) => `${n + 1}- ${KINDS[i.k]?.[0] || ''} ${dAr(i.d)} : ${N(i.a)}`).join('\n');
    return V[k] != null ? (html ? esc(V[k]) : V[k]) : m;
  });
}
const ctHash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const ctText = c => { const P = c.print || {}, V = ctVals(c); return (P.clauses || CTPL().clauses).map(x => x.h + '\n' + ctFill(x.t, V)).join('\n\n'); };
const ctMod = clauses => { const T = CTPL().clauses; return clauses.filter(x => { const o = T.find(t => t.id === x.id); return !o || o.t.trim() !== String(x.t).trim() || o.h.trim() !== String(x.h).trim(); }).map(x => x.id).concat(T.filter(t => !clauses.some(x => x.id === t.id)).map(t => t.id + '-')); };
function ctState(c) {
  const P = c.print; if (!P) return { st: 'none', mod: [] };
  const mod = ctMod(P.clauses || []), changed = P.st === 'approved' && P.ap?.hash && P.ap.hash !== ctHash(ctText(c));
  return { st: changed ? 'changed' : P.st || 'draft', mod };
}
const canCtApprove = () => (ACCESS.base || CAN).owner || CAN.approve;
/* ---------- editor ---------- */
/* ---------- plain page: black text, no logo, no colours — the letterhead supplies the design ---------- */
const CT_W = ['8%', '32%', '28%', '32%'], ctCell = (x, al, th) => `<${th ? 'th' : 'td'} style="border:1px solid #000;padding:2px 6px;text-align:${al}">${x}</${th ? 'th' : 'td'}>`;
const ctRow = (cells, th) => `<table style="width:100%;border-collapse:collapse;table-layout:fixed;margin:0">${'<colgroup>' + CT_W.map(w => `<col style="width:${w}">`).join('') + '</colgroup>'}<tr>${cells.map((x, i) => ctCell(x, i === 3 ? 'left' : 'center', th)).join('')}</tr></table>`;
function ctBlocks(c) {
  const T = CTPL(), V = ctVals(c), P = c.print || {}, cls = P.clauses || T.clauses, out = [`<h2 style="text-align:center;font-size:${T.size + 4}px;margin:0 0 4px;font-weight:700">${esc(T.title)}</h2><p style="text-align:center;margin:0 0 12px">${L('رقم', 'No.')} ${esc(V.docNo)}</p>`];
  const para = t => `<p style="margin:0;white-space:pre-wrap;text-align:justify">${ctFill(esc(t), V, true)}</p>`;
  for (const x of cls) {
    const parts = String(x.t).split('{{schedule}}');
    out.push(`<div style="margin:0 0 ${parts.length > 1 ? 4 : 10}px"><p style="margin:0 0 3px;font-weight:700">${esc(x.h)}</p>${parts[0].trim() ? para(parts[0]) : ''}</div>`);
    if (parts.length > 1) {
      out.push(ctRow(['م', 'البيان', 'تاريخ الاستحقاق', 'المبلغ'], true));
      V.schedule.forEach((i, n) => out.push(ctRow([n + 1, esc(KINDS[i.k]?.[0] || ''), dAr(i.d), N(i.a)])));
      out.push(ctRow(['', '<b>الإجمالي</b>', '', `<b>${N(sum(V.schedule, i => +i.a))}</b>`]));
      const rest = parts.slice(1).join('').trim(); out.push(`<div style="margin:6px 0 10px">${rest ? para(rest) : ''}</div>`);
    }
  }
  return out;
}
const ctPage = (c, screen) => { const T = CTPL(); return `<div style="direction:rtl;color:#000;background:#fff;font-family:'Times New Roman','IBM Plex Sans Arabic',serif;font-size:${T.size}px;line-height:1.8;${screen ? 'padding:16px' : ''}">${ctBlocks(c).join('')}</div>`; };
async function ctPdf(c) {
  const T = CTPL(), mm = 794 / 210, top = Math.round(T.top * mm), bot = Math.round(T.bottom * mm), side = Math.round(T.side * mm), avail = 1123 - top - bot;
  await loadPdfLibs();
  const meas = document.createElement('div'); meas.style.cssText = `position:fixed;left:-10000px;top:0;width:${794 - 2 * side}px;direction:rtl;color:#000;font-family:'Times New Roman','IBM Plex Sans Arabic',serif;font-size:${T.size}px;line-height:1.8`;
  document.body.appendChild(meas);
  const pages = [[]]; let h = 0;
  try {
    for (const b of ctBlocks(c)) { meas.innerHTML = b; await document.fonts?.ready; const bh = meas.offsetHeight + 2; if (h + bh > avail && pages[pages.length - 1].length) { pages.push([]); h = 0; } pages[pages.length - 1].push(b); h += bh; }
  } finally { meas.remove(); }
  toast(L('جاري تجهيز ملف PDF…', 'Preparing PDF…'));
  try {
    const { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    for (let i = 0; i < pages.length; i++) {
      const html = `<div style="position:absolute;top:${top}px;right:${side}px;left:${side}px;direction:rtl;color:#000;font-family:'Times New Roman','IBM Plex Sans Arabic',serif;font-size:${T.size}px;line-height:1.8">${pages[i].join('')}</div><div style="position:absolute;bottom:${Math.round(bot / 2)}px;left:0;right:0;text-align:center;font-size:11px;color:#000">${i + 1} / ${pages.length}</div>`;
      const cv = await renderCanvas(`<div style="position:relative;width:794px;height:1123px;background:#fff">${html}</div>`, true);
      if (i) pdf.addPage(); pdf.addImage(cv.toDataURL('image/jpeg', .95), 'JPEG', 0, 0, 210, 297);
    }
    if (await dlSave(`Contract-${(c.doc || c.id).replace(/[^\w.-]+/g, '-')}.pdf`, pdf.output('blob'))) toast(L('اتنزل العقد ✓ — اطبعه على ورق الشركة بحجم 100%', 'Downloaded ✓ — print at 100%'));
  } catch (e) { console.error(e); toast(L('تعذر إنشاء PDF', 'Could not create the PDF')); }
}
/* ---------- template settings (owner / admin) ---------- */
ACT.ctTpl = () => {
  if (!canCtApprove()) return toast(L('تعديل النموذج للمالك أو المدير بس', 'Owner / admin only'));
  const T = CTPL();
  modal(L('نموذج عقد البيع المعتمد', 'Approved sale contract template'), `<p class="sub">${L('ده النموذج اللي كل العقود بتبدأ منه. تعديله مش بيغيّر العقود اللي اتحفظت قبل كده. الهوامش بالمليمتر — زوّد الهامش العلوي على قد ترويسة ورق الشركة.', 'The template every contract starts from. Margins in mm.')}</p>
    <div class="fg">${fld('title', L('عنوان العقد', 'Title'), T.title)}${fld('co', L('اسم الشركة في العقد', 'Company name'), T.co)}${fld('rep', L('ممثل الشركة', 'Representative'), T.rep)}${fld('repTitle', L('صفته', 'Capacity'), T.repTitle)}
      ${fld('top', L('الهامش العلوي (مم)', 'Top margin (mm)'), T.top, 'number')}${fld('bottom', L('الهامش السفلي (مم)', 'Bottom margin (mm)'), T.bottom, 'number')}${fld('side', L('الهامش الجانبي (مم)', 'Side margin (mm)'), T.side, 'number')}${fld('size', L('حجم الخط', 'Font size'), T.size, 'number')}</div>
    <div id="tpCl">${T.clauses.map((x, n) => `<div class="card" data-cl="${esc(x.id)}" style="padding:10px 12px"><div class="bar" style="margin:0 0 6px"><b>${n + 1}.</b><input name="h" value="${esc(x.h)}" style="flex:1"><button class="btn sm ghost" type="button" data-rm>${L('حذف', 'Remove')}</button></div><textarea name="t" rows="4" style="width:100%;font-family:inherit">${esc(x.t)}</textarea></div>`).join('')}</div>
    <button class="btn ghost" type="button" id="tpAdd">${L('+ بند', '+ Clause')}</button> <button class="btn ghost" type="button" id="tpReset">${L('رجّع النموذج الافتراضي', 'Reset to default')}</button>`,
    `<button class="btn pri" data-ok>${L('حفظ النموذج', 'Save template')}</button>`, f => {
      const box = f.querySelector('#tpCl'), wire = () => box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => b.closest('[data-cl]').remove()); wire();
      f.querySelector('#tpAdd').onclick = () => { box.insertAdjacentHTML('beforeend', `<div class="card" data-cl="${uid('k')}" style="padding:10px 12px"><div class="bar" style="margin:0 0 6px"><input name="h" value="" placeholder="${L('عنوان البند', 'Heading')}" style="flex:1"><button class="btn sm ghost" type="button" data-rm>${L('حذف', 'Remove')}</button></div><textarea name="t" rows="4" style="width:100%"></textarea></div>`); wire(); };
      f.querySelector('#tpReset').onclick = async () => { if (await askYesNo(L('ترجع للنموذج الافتراضي؟', 'Reset?'))) { const { id: _i, by: _b, at: _a, ...k } = S.settings?.ctpl || {}; await save('settings', 'ctpl', { ...k, ...CT0 }, 'contract-template'); dlg().close(); } };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), clauses = [...box.querySelectorAll('[data-cl]')].map(d => ({ ...(CTPL().clauses.find(c => c.id === d.dataset.cl) || {}), id: d.dataset.cl, h: d.querySelector('[name=h]').value, t: d.querySelector('[name=t]').value })).filter(x => x.h || x.t);
        if (await save('settings', 'ctpl', { hist: S.settings?.ctpl?.hist || [], title: o.title, co: o.co, rep: o.rep, repTitle: o.repTitle, top: +o.top || 0, bottom: +o.bottom || 0, side: +o.side || 0, size: +o.size || 13, clauses }, 'contract-template')) { dlg().close(); toast(L('اتحفظ النموذج ✓', 'Template saved ✓')); }
      };
    });
};
/* ---------- hooks: button in the contract window + status in the contracts list ---------- */
{ const base = openContract; openContract = function (id) { base(id); const c = get('contracts', id), foot = dlg()?.querySelector('.df'); if (!c || !foot) return; const s = ctState(c); foot.insertAdjacentHTML('afterbegin', `<button class="btn" type="button" data-act="ctPrint" data-id="${esc(id)}">${L('عقد البيع للطباعة', 'Sale contract to print')}${s.st === 'pending' || s.st === 'changed' ? ' ⚠' : s.st === 'approved' ? ' ✓' : ''}</button>`); }; }
const ctPill = c => { const s = ctState(c); return s.st === 'none' ? '' : s.st === 'approved' ? `<span class="pill ok">${L('العقد معتمد للطباعة', 'Print approved')}</span>` : s.st === 'changed' ? `<span class="pill bad">${L('اتغير بعد الاعتماد', 'Changed after approval')}</span>` : s.mod.length ? `<span class="pill warn">${L('عقد متعدّل — مستني اعتماد', 'Edited — awaiting approval')}</span>` : ''; };
