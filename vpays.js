'use strict';
/* ================= Certificates paid from boxes this user can't open =================
   An accountant only loads the vouchers of his own cash boxes, so a certificate paid from another box looked
   «not paid» to him and could be paid twice. The server function vendor_pays returns the payments to vendors
   whose certificates he can see (read-only), certAlloc counts them, and the certificate card shows them —
   clicking one opens its details. The server also refuses any certificate payment that would pay a vendor
   more than his approved certificates (trigger cert_no_overpay). */
let VP = {}, VP_AT = 0, VP_P = null, VP_ERR = '';
const vpNeed = () => !!(window.DOMAIN && window.SB && window.ACCESS && ACCESS.on?.() && !ACCESS.fullFin());
function vpExtra(vendor) { if (vpNeed()) vpLoad(); return VP[vendor] || []; }
function vpLoad(force) {
  if (VP_P) return VP_P;
  if (!force && Date.now() - VP_AT < 60000) return Promise.resolve();
  const vs = [...new Set(list('certs').map(c => c.vendor).filter(Boolean))].slice(0, 1000); if (!vs.length) return Promise.resolve();
  VP_AT = Date.now();
  return VP_P = (async () => {
    try {
      const { data, error } = await SB.rpc('vendor_pays', { vs }); if (error) { console.warn('vendor_pays', error.message); VP_ERR = error.message; toast(L('مدفوعات المستخلصات من الخزن التانية مش بتتحمّل — ', 'Vendor payments not loaded — ') + (/vendor_pays|function|does not exist|schema cache/i.test(error.message) ? L('ملف SQL بتاع vendor-pays لسه ما اتشغلش في Supabase', 'run the vendor-pays SQL in Supabase') : error.message), 'bad'); return; } VP_ERR = '';
      const m = {}; (data || []).forEach(r => { const d = r.data || {}; if (!d.vendor) return; (m[d.vendor] = m[d.vendor] || []).push({ ...d, id: r.id, src: r.col, chq: d.no, date: d.date || d.due, hid: 1 }); });
      const changed = JSON.stringify(m) !== JSON.stringify(VP); VP = m; if (changed) render();
    } catch (e) { console.warn(e); } finally { VP_P = null; }
  })();
}
// read-only details of a payment made from a box this user can't open
ACT.vpView = el => {
  const t = (VP[el.dataset.v] || []).find(x => x.id === el.dataset.id); if (!t) return;
  const r = (k, v) => v || v === 0 ? `<tr>${td(k)}${td(`<b>${esc(String(v).replace(/<[^>]+>/g, ''))}</b>`)}</tr>` : '';
  const stt = t.src === 'cheques' ? L('شيك صادر لم يُصرف', 'Cheque not cashed') : posted(t) ? L('اتصرف (معتمد)', 'Paid (approved)') : L('بانتظار الاعتماد', 'Pending approval');
  modal(L('بيان الصرف', 'Payment details'), `<table class="tbl">${r(L('الحالة', 'Status'), stt)}${r(L('التاريخ', 'Date'), D(t.date || t.due))}${r(L('المبلغ', 'Amount'), N(t.amount))}${r(L('المقاول / المورد', 'Vendor'), get('vendors', t.vendor)?.name || t.party)}${r(L('المشروع', 'Project'), t.pid)}${r(L('الدور / المرحلة', 'Floor'), t.stage)}${r(L('بند الأعمال', 'Work item'), t.sub)}${r(L('من خزينة / بنك', 'From'), t.accName)}${r(L('الطريقة', 'Method'), METHODS[t.method] ? L(...METHODS[t.method]) : t.src === 'cheques' ? L('شيك', 'Cheque') : '')}${r(L('رقم الشيك', 'Cheque no.'), t.no || t.chq)}${r(L('استحقاق الشيك', 'Cheque due'), t.due ? D(t.due) : '')}${r(L('رقم السند', 'Voucher no.'), t.sn)}${r(L('رقم المستخلص / الفاتورة', 'Doc no.'), t.doc)}${r(L('البيان', 'Description'), t.note)}</table>
    <p class="note">${L('السند ده من خزنة مش مفتوحة لك — بتشوفه للمراجعة بس ومتقدرش تعدّله.', 'From a box you can’t open — view only.')}</p>`, '');
};
// before paying a certificate, always use the latest payments from the server
{ const base = ACT.payCert; ACT.payCert = async el => { if (vpNeed()) { await vpLoad(true); await new Promise(r => setTimeout(r, 0)); } return base(el); }; }
{ const _s = save; save = async function (c, id, data, action) { const ok = await _s.apply(this, arguments); if (ok && (c === 'txns' || c === 'cheques') && data?.vendor && vpNeed()) VP_AT = 0; return ok; }; }
// status line on the certificates screen (for accountants): how many payments came from other boxes
let VP_N = 0;
{ const r0 = render; render = function () { const out = r0.apply(this, arguments); try {
  if (vpNeed() && /certs|vendors/.test(location.hash)) { const v = document.getElementById('view'); if (v && !v.querySelector('.vpbadge')) {
    const n = Object.values(VP).reduce((a, x) => a + x.length, 0);
    v.insertAdjacentHTML('afterbegin', `<p class="note vpbadge" style="margin:0 0 6px">${VP_ERR ? `<span class="bad">${L('مدفوعات الخزن التانية ما اتحمّلتش: ', 'Other-box payments not loaded: ')}${esc(VP_ERR)}</span>` : VP_AT ? `✓ ${L(`اتحمّل ${n} سند صرف للمقاولين من كل الخزن (${Object.keys(VP).length} مقاول)`, `${n} vendor payments loaded`)}` : L('جاري تحميل مدفوعات الخزن التانية…', 'Loading…')}</p>`); } }
} catch (e) {} return out; }; }
