'use strict';
/* ================= PDF download (works where the browser's print dialog is blocked) ================= */
const LOGO_P = '<path d="M37.7.1h75.13c10.98,0,19.89,8.9,19.89,19.89h0s-88.13,0-88.13,0c-25.01,0-24.71,29.15,0,29.15h88.13c0,10.99-8.91,19.89-19.89,19.89H37.7C-12.71,69.020-12.42.1,37.7.1Z"/><path d="M244.96,46.57l23.04,22.45h0c-17.73,0-34.76-6.96-47.41-19.39l-2.420-2.37h-48.74v21.76h0c-13.21,0-23.93-10.71-23.93-23.930V.1h92.46c36.14,0,36.92,40.47,6.99,46.48ZM169.44,29.44h62.82c10.34,0,9.94-10.73,0-10.73h-62.82v10.73Z"/><path d="M381.79,68.92h-65.77c-50.41,0-50.12-68.92,0-68.92h65.77c50.71,0,50.12,68.92,0,68.92ZM374.9,49.04c24.42,0,24.42-29.15,0-29.15h-51.99c-25.01,0-24.71,29.15,0,29.15h51.99Z"/><path d="M561.91,1.85h0c13.21,0,23.93,10.71,23.93,23.93v10.34c0,17.33-12.7,34.56-37.81,34.56h-8.9c-14.57,0-24.81-5.71-31.02-13.98-6.11,8.27-16.44,13.98-30.92,13.98h-6.96c-25.21,0-37.81-17.23-37.71-34.56v-10.34c0-13.21,10.71-23.93,23.93-23.93h0v34.27c.1,7.38,6.3,14.67,18.71,14.67h2.73c12.21,0,18.31-7.29,18.31-14.67V1.85h24.03v34.27c0,7.38,6.3,14.67,18.71,14.67h4.66c12.21,0,18.31-7.29,18.31-14.67V1.85Z"/><path d="M704.05,69.02l-80.45-46.28v46.28h0c-13.21,0-23.93-10.71-23.93-23.93V.1h23.93l80.45,46.28V0h0c13.22,0,23.93,10.71,23.93,23.93v45.1h-23.93Z"/><path d="M73.76,128.81v-28.89h13.12c3.14,0,5.9.6,8.29,1.79,2.4,1.2,4.26,2.88,5.61,5.03,1.35,2.16,2.02,4.7,2.02,7.61s-.67,5.46-2.02,7.62c-1.35,2.16-3.22,3.84-5.61,5.03-2.39,1.19-5.16,1.790-8.29,1.79h-13.12ZM80.48,123.37h6.07c1.92,0,3.6-.36,5.01-1.09,1.42-.73,2.52-1.77,3.3-3.14.78-1.36,1.18-2.95,1.18-4.77s-.39-3.44-1.18-4.79c-.79-1.35-1.89-2.39-3.3-3.12s-3.09-1.09-5.01-1.09h-6.07v17.99Z"/><path d="M135.12,123.45h15.72v5.36h-22.37v-28.89h21.83v5.36h-15.18v18.16ZM134.62,111.52h13.91v5.24h-13.91v-5.24Z"/><path d="M185.05,128.81l-12.5-28.89h7.26l10.9,25.59h-4.25l11.06-25.59h6.64l-12.5,28.89h-6.61Z"/><path d="M233.83,123.45h15.72v5.36h-22.37v-28.89h21.83v5.36h-15.19v18.16ZM233.34,111.52h13.91v5.24h-13.91v-5.24Z"/><path d="M275.51,128.81v-28.89h6.73v23.44h14.4v5.45h-21.13Z"/><path d="M334.61,129.31c-2.28,0-4.39-.37-6.31-1.12-1.92-.74-3.6-1.79-5.03-3.14-1.43-1.35-2.54-2.93-3.32-4.75-.78-1.82-1.18-3.8-1.18-5.94s.39-4.16,1.18-5.96c.79-1.8,1.89-3.38,3.32-4.73,1.43-1.35,3.1-2.39,5.01-3.14,1.91-.74,4.01-1.12,6.29-1.12s4.38.37,6.29,1.09c1.91.73,3.58,1.77,5.01,3.12,1.43,1.35,2.54,2.93,3.32,4.75.79,1.82,1.18,3.81,1.18,5.98s-.39,4.13-1.18,5.96c-.78,1.83-1.89,3.42-3.32,4.77-1.43,1.35-3.1,2.39-5.01,3.11-1.91.73-4,1.1-6.25,1.1ZM334.57,123.66c1.29,0,2.48-.23,3.57-.68,1.09-.45,2.04-1.1,2.87-1.94.82-.84,1.46-1.82,1.92-2.93.45-1.11.68-2.36.68-3.73s-.23-2.62-.68-3.73c-.45-1.11-1.09-2.09-1.92-2.93-.83-.84-1.78-1.49-2.87-1.94-1.09-.45-2.27-.68-3.57-.68s-2.49.23-3.59.68c-1.1.45-2.06,1.1-2.87,1.94-.81.84-1.45,1.82-1.9,2.93-.45,1.12-.68,2.36-.68,3.73s.23,2.62.68,3.73c.45,1.12,1.09,2.09,1.9,2.93.81.84,1.77,1.49,2.87,1.94,1.1.45,2.3.68,3.59.68Z"/><path d="M376.04,128.81v-28.89h12.5c2.59,0,4.81.42,6.69,1.26,1.87.84,3.32,2.04,4.33,3.61,1.02,1.57,1.53,3.43,1.53,5.57s-.51,4.04-1.53,5.59c-1.02,1.55-2.46,2.76-4.33,3.61-1.87.85-4.1,1.28-6.69,1.28h-8.83l3.05-3.01v10.97h-6.73ZM382.77,118.58l-3.05-3.17h8.46c2.04,0,3.58-.44,4.62-1.32s1.57-2.12,1.57-3.71-.52-2.82-1.57-3.69c-1.04-.87-2.59-1.3-4.62-1.3h-8.46l3.05-3.18v16.38Z"/><path d="M426.47,128.81v-28.89h5.53l12.3,20.38h-2.93l12.05-20.38h5.57v28.89h-6.23l-.08-19.27h1.24l-9.74,16.18h-2.97l-9.86-16.18h1.36v19.27h-6.23Z"/><path d="M493.16,123.45h15.72v5.36h-22.37v-28.89h21.83v5.36h-15.18v18.16ZM492.66,111.52h13.91v5.24h-13.91v-5.24Z"/><path d="M534.84,128.81v-28.89h5.53l17.04,20.8h-2.68v-20.8h6.6v28.89h-5.53l-17.05-20.8h2.68v20.8h-6.6Z"/><path d="M594.8,128.81v-23.44h-9.24v-5.45h25.17v5.45h-9.25v23.44h-6.68Z"/><path d="M644.28,129.31c-2.31,0-4.53-.31-6.67-.93-2.13-.62-3.84-1.42-5.14-2.42l2.27-5.03c1.21.88,2.67,1.6,4.38,2.17,1.71.56,3.42.85,5.16.85,1.32,0,2.39-.14,3.2-.42.81-.27,1.41-.64,1.79-1.09.39-.45.58-.98.58-1.59,0-.77-.3-1.38-.91-1.84s-1.41-.82-2.41-1.12c-1-.29-2.1-.56-3.28-.82-1.18-.26-2.37-.58-3.57-.95-1.2-.37-2.3-.86-3.3-1.49-1-.62-1.8-1.43-2.39-2.43-.59-1-.89-2.26-.89-3.78,0-1.65.44-3.16,1.32-4.52.88-1.36,2.22-2.45,4.03-3.26,1.8-.81,4.07-1.22,6.79-1.22,1.81,0,3.61.22,5.38.66,1.77.44,3.32,1.07,4.64,1.9l-2.1,5.03c-1.29-.74-2.63-1.3-4-1.67-1.37-.37-2.69-.56-3.96-.56s-2.38.15-3.18.44c-.8.29-1.38.68-1.75,1.18-.37.49-.56,1.05-.56,1.65,0,.77.3,1.39.91,1.86.6.47,1.4.83,2.39,1.09.99.26,2.09.52,3.3.78,1.21.26,2.41.59,3.59.97,1.18.39,2.27.87,3.26,1.46.99.59,1.8,1.39,2.42,2.4.62,1,.93,2.25.93,3.73,0,1.62-.45,3.11-1.34,4.45-.89,1.35-2.25,2.44-4.07,3.26-1.82.82-4.08,1.24-6.81,1.24Z"/>';

// Crown logo as an image (html2canvas draws <img> SVGs reliably)
const logoSrc = (fill = '#720F39') => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 727.98 129.31" width="728" height="129"><g fill="${fill}">${LOGO_P}</g></svg>`);
const logoImg = (w, fill) => `<img src="${logoSrc(fill)}" style="width:${w}px;height:${Math.round(w / 5.63)}px;display:block" alt="Crown Developments">`;
let pdfLibs = null;
function loadPdfLibs() {
  if (window.html2canvas && window.jspdf) return Promise.resolve();
  const add = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error(src)); document.head.appendChild(s); });
  return pdfLibs = pdfLibs || Promise.all([add('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'), add('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')]).catch(e => { pdfLibs = null; throw e; });
}
// draws html off-screen at A4 width (794px). page:true → exactly one A4 page (794×1123)
async function renderCanvas(html, page, wide) {
  const PW = wide ? 1123 : 794;   // wide = A4 landscape (tables with many columns)
  await loadPdfLibs();
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${PW}px;${page ? 'height:1123px;overflow:hidden;padding:0' : 'padding:28px'};background:#fff;color:#111;direction:rtl;font-family:Plex,"IBM Plex Sans Arabic",system-ui,sans-serif;box-sizing:border-box`;
  host.innerHTML = html; document.body.appendChild(host);
  try {
    await document.fonts?.ready;
    await Promise.all([...host.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
    return await html2canvas(host, { scale: page ? 2.5 : 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: PW + 56, width: PW, height: page ? 1123 : undefined });
  } finally { host.remove(); }
}
async function dlSave(filename, blob) {
  const dl = await claude.use('downloads'); if (!dl) { toast(L('التنزيل غير متاح هنا', 'Downloads unavailable')); return false; }
  await dl.save({ filename, data: blob }); return true;
}
async function savePdf(html, filename, page, wide) {
  toast(L('جاري تجهيز ملف PDF…', 'Preparing PDF…'));
  let cv; try { cv = await renderCanvas(html, page, wide); } catch (e) { console.error(e); toast(L('تعذر إنشاء PDF — جرّب تاني', 'Could not create the PDF — try again')); return false; }
  try {
    const { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: wide ? 'landscape' : 'portrait' });
    const W = wide ? 297 : 210, H = wide ? 210 : 297, pxPerMm = cv.width / W, pageH = Math.floor(H * pxPerMm);
    if (page) pdf.addImage(cv.toDataURL('image/jpeg', .95), 'JPEG', 0, 0, W, H);
    else for (let y = 0, i = 0; y < cv.height; y += pageH, i++) {
      const c = document.createElement('canvas'); c.width = cv.width; c.height = Math.min(pageH, cv.height - y);
      c.getContext('2d').drawImage(cv, 0, y, cv.width, c.height, 0, 0, cv.width, c.height);
      if (i) pdf.addPage();
      pdf.addImage(c.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, W, c.height / pxPerMm);
    }
    if (await dlSave(filename, pdf.output('blob'))) toast(L('اتنزل ملف PDF ✓', 'PDF downloaded ✓'));
    return true;
  } catch (e) { console.error(e); toast(L('تعذر إنشاء PDF', 'Could not create the PDF')); return false; }
}
// same A4 page saved as a PNG picture (to send on WhatsApp etc.)
async function saveImg(html, filename) {
  toast(L('جاري تجهيز الصورة…', 'Preparing image…'));
  try {
    const cv = await renderCanvas(html, true), blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (await dlSave(filename, blob)) toast(L('اتنزلت الصورة ✓', 'Image downloaded ✓'));
    return true;
  } catch (e) { console.error(e); toast(L('تعذر إنشاء الصورة', 'Could not create the image')); return false; }
}
const slipCss = () => (document.getElementById('slipCss')?.textContent || '').split('\n').filter(l => !l.includes('@media print') && !l.startsWith('#slipBox')).join('\n').replace(/\.printing-slip #slipBox /g, '');
/* screen print → PDF of the current screen (tables, cards), with a header */
ACT.print = async () => {
  if (typeof canExport === 'function' && !canExport()) return toast(L('تصدير الملفات مش من صلاحيتك — اطلبها من المدير', 'Exporting files is not in your permissions'));
  const t = document.getElementById('ttl')?.innerText || 'Crown ERP', sel = [...document.querySelectorAll('#view .bar select')].map(s => s.selectedOptions[0]?.text).filter(Boolean).slice(0, 3).join(' · ');
  const v = document.getElementById('view').cloneNode(true);
  v.querySelectorAll('details').forEach(d => d.open = true);
  v.querySelectorAll('.bar, .tabs, button, .btn, input[type=checkbox], select, .search, dialog, .twtop').forEach(e => e.remove());
  // audit columns («سجّله / اعتمده») don't fit A4 — drop them from the printout (they stay on screen)
  v.querySelectorAll('table').forEach(tb => { const hs = [...tb.querySelectorAll('thead th')]; const ix = hs.map((h, i) => /سجّله|اعتمده|أنشأها|آخر تعديل|Entered|approved by|Created/.test(h.textContent) ? i : -1).filter(i => i >= 0);
    if (ix.length && hs.length > 4) tb.querySelectorAll('tr').forEach(tr => { const cs = [...tr.children]; ix.slice().reverse().forEach(i => cs[i]?.remove()); }); });
  const css = `<style>*{box-sizing:border-box}.tw{overflow:visible!important;border:0}table{width:100%;max-width:100%;border-collapse:collapse;font-size:10.5px}th,td{border-bottom:1px solid #ddd;padding:4px 5px;text-align:start;vertical-align:top;white-space:normal!important;word-break:break-word}td .note{font-size:9.5px}.pill{white-space:normal}td.n,th.n,.num{white-space:nowrap!important;word-break:normal!important}th{word-break:normal!important}th{background:#f3f3f3;font-weight:600}.num{font-variant-numeric:tabular-nums}.card{margin:0 0 14px;page-break-inside:avoid}h2{font-size:15px;margin:10px 0 6px}.kpis{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.kpi{border:1px solid #ddd;border-radius:8px;padding:8px 10px;min-width:150px}.pill{border:1px solid #ccc;border-radius:99px;padding:0 6px;font-size:10.5px}.sub,.note{color:#666;font-size:11px}.bad{color:#b42318}a{color:inherit;text-decoration:none}svg{max-height:120px}</style>`;
  const head = `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #720F39;padding-bottom:8px;margin-bottom:12px"><div>${logoImg(190)}<div style="font-size:15px;margin-top:8px;font-weight:600">${esc(t)}</div></div><div style="text-align:left;font-size:11px;color:#555">${esc(sel)}<br>${L('تاريخ الطباعة', 'Printed')}: ${D(TODAY)} ${new Date().toTimeString().slice(0, 5)}<br>${esc(ME.name || '')}</div></div>`;
  const wide = [...v.querySelectorAll('table')].some(tb => (tb.querySelector('tr')?.children.length || 0) > 10);   // payroll & other wide sheets → landscape
  await savePdf(css + (wide ? '<style>table{font-size:8.4px!important;table-layout:fixed!important;width:100%!important;min-width:0!important}th,td{padding:3px 2px!important;overflow-wrap:anywhere}td .note{font-size:7.5px!important}[style*="min-width"]{min-width:0!important}th:first-child,td:first-child{width:11%}table th,table th.n{white-space:normal!important;word-break:normal!important;overflow-wrap:break-word!important;line-height:1.25!important;vertical-align:bottom!important}</style>' : '') + head + v.innerHTML, `crown-${(location.hash.slice(1) || 'dash').replace(/\W+/g, '-')}-${TODAY}.pdf`, false, wide);
};
