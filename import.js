'use strict';
/* ================= EXCEL IMPORT =================
   Reads .xlsx / .xls / .csv in the browser (SheetJS), guesses which column is which,
   lets the user fix the mapping, previews, then writes records with links to
   projects, units, customers, partners, vendors and accounts (created when missing).
   Every import is a batch that can be undone while its records are still drafts. */
const IMP = { wb: null, file: '', sheet: '', rows: [], headRow: 0, noHead: false, fill: true, map: {}, type: Q.impType || 'txns', acc: '', approved: true, busy: false, prog: 0, total: 0 };
const normA = s => String(s ?? '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[_\-\/\\.:()]+/g, ' ').replace(/\s+/g, ' ').trim();
const AR_DIG = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
function pNum(v) {
  if (v == null || v === '') return null; if (typeof v === 'number') return v;
  let s = AR_DIG(v).replace(/[,٬\s]|ج\.?م|egp|جنيه/gi, ''); let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); } if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
  const n = parseFloat(s.replace(/٫/g, '.')); return isNaN(n) ? null : neg ? -Math.abs(n) : n;
}
function pDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  if (v instanceof Date) return iso(v);
  const s = AR_DIG(v).trim(); let m;
  if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/))) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  if ((m = s.match(/^(\d{4})[-\/.](\d{1,2})$/))) return `${m[1]}-${pad(m[2])}-01`;
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{4})$/))) return `${m[2]}-${pad(m[1])}-01`;
  return null;
}
const has = (s, ...keys) => { const n = normA(s); return keys.some(k => n.includes(normA(k))); };
const E = {
  unitSt: s => has(s, 'مباع', 'sold', 'متعاقد') ? 'sold' : has(s, 'محجوز', 'reserved', 'eoi') ? 'reserved' : has(s, 'مؤجر', 'ماجر', 'مأجر', 'leased', 'ايجار') ? 'leased' : 'available',
  kind: s => has(s, 'مقدم', 'down') ? 'down' : has(s, 'ربع', 'quarter') ? 'quarterly' : has(s, 'شهر', 'month') ? 'monthly' : has(s, 'سنو', 'annual') ? 'annual' : has(s, 'استلام', 'delivery', 'handover') ? 'delivery' : has(s, 'صيانه', 'maint') ? 'maintenance' : 'payment',
  paid: s => !has(s, 'لم', 'غير', 'not', 'unpaid', 'no') && has(s, 'تم', 'محصل', 'مسدد', 'paid', 'collected', 'yes', 'نعم', '✓'),
  liab: s => has(s, 'قرض', 'قروض', 'بنك', 'loan', 'تسهيل') ? 'loan' : has(s, 'ارض', 'land') ? 'land' : has(s, 'ايجار', 'rent') ? 'rent' : has(s, 'شريك', 'شركاء', 'partner') ? 'partner' : has(s, 'تمويلي', 'lease') ? 'lease' : 'operational',
  vend: s => has(s, 'مورد', 'supplier') ? 'supplier' : has(s, 'مقاول', 'contractor') ? 'contractor' : s ? 'other' : 'contractor',
  lease: s => has(s, 'نسبه', 'share', 'percent') ? 'share' : has(s, 'اكبر', 'greater') ? 'greater' : has(s, 'انتفاع', 'usufruct') ? 'usufruct' : has(s, 'كشك', 'اعلان', 'kiosk') ? 'kiosk' : 'fixed',
  acc: s => has(s, 'خزين', 'cash', 'نقد') ? 'cash' : has(s, 'عهد', 'custody') ? 'custody' : has(s, 'ضمان', 'escrow') ? 'escrow' : 'bank',
  method: s => has(s, 'شيك', 'cheque', 'check') ? 'cheque' : has(s, 'تحويل', 'بنك', 'transfer', 'bank') ? 'transfer' : 'cash',
  stage: s => has(s, 'متعاقد', 'عميل', 'client') ? 'client' : has(s, 'جديه', 'eoi', 'حجز') ? 'eoi' : has(s, 'لم يكمل', 'lost') ? 'lost' : 'lead',
  cat(s) {
    if (has(s, 'تحويل بين الخزائن', 'تحويل داخلي', 'xfer', 'treasury transfer')) return 'xfer';
    if (has(s, 'عمول', 'commission')) return 'commission';
    if (has(s, 'مصروفات مبيعات', 'دعايه', 'اعلان', 'تسويق', 'marketing')) return 'salesExp';
    if (has(s, 'ارض', 'land')) return 'land';
    if (has(s, 'شريك', 'شركاء', 'partner')) return 'partners';
    if (has(s, 'مبيعات', 'تحصيل', 'sales', 'قسط عميل', 'اقساط')) return 'sales';
    if (has(s, 'ضريب', 'tax', 'vat')) return 'tax';
    if (has(s, 'قرض', 'قروض', 'loan', 'فوائد')) return 'loan';
    if (has(s, 'ايجار مول', 'cam', 'مستاجر', 'tenant')) return 'rent';
    if (has(s, 'تسويه بين', 'interco')) return 'interco';
    if (has(s, 'وديعه', 'تامين', 'deposit')) return 'deposit';
    if (has(s, 'مرتب', 'رواتب', 'تليفون', 'ادار', 'admin', 'كهرباء المقر', 'ايجار')) return 'admin';
    if (has(s, 'انشائ', 'مقاول', 'خرسان', 'حديد', 'مواد', 'حفر', 'عزل', 'بناء', 'construction', ...CONS_SUBS, 'مصروفات')) return 'construction';
    return 'other';
  }
};
const F = (k, ar, en, syn, t = 'text', req) => ({ k, ar, en, syn, t, req });
const P_ = F('pid', 'المشروع', 'Project', ['المشروع', 'مشروع', 'كود المشروع', 'project', 'عماره', 'المول'], 'text');
const TYPES = {
  txns: { ar: 'سندات قبض وصرف (حركة خزينة)', en: 'Receipts & payments', fields: [F('date', 'التاريخ', 'Date', ['التاريخ', 'تاريخ', 'date', 'الشهر', 'month'], 'date'), P_, F('cat', 'البند الرئيسي', 'Main item', ['نوع المتعامل2', 'البند', 'البند الرئيسي', 'نوع الحركه', 'التصنيف', 'category', 'item', 'نوع المتعامل'], 'text'),
      F('sub', 'البند الفرعي / الطرف', 'Sub-item / party', ['الوحده نوع الحركه', 'البند الفرعي', 'تحليلي', 'sub', 'التفاصيل', 'الوحده'], 'text'), F('party', 'اسم المتعامل', 'Party', ['اسم المتعامل', 'الطرف', 'party', 'المورد', 'العميل', 'البيان', 'المستفيد'], 'text'),
      F('in', 'تم التحصيل (داخل)', 'Received (in)', ['تم التحصيل', 'التحصيل', 'قبض', 'وارد', 'مدين', 'in', 'received', 'debit'], 'num'), F('out', 'تم الصرف (خارج)', 'Paid (out)', ['تم الصرف', 'الصرف', 'صرف', 'منصرف', 'دائن', 'out', 'paid', 'credit'], 'num'),
      F('amount', 'المبلغ (سالب = صرف)', 'Amount (negative = out)', ['المبلغ', 'القيمه', 'amount', 'value', 'مديونيه', 'grand total'], 'num'), F('acc', 'الحساب / الخزينة', 'Account', ['الحساب', 'البنك', 'الخزينه', 'account', 'bank'], 'text'),
      F('method', 'الطريقة', 'Method', ['طريقه', 'الطريقه', 'method', 'وسيله الدفع'], 'text'), F('doc', 'رقم المستند', 'Document no.', ['رقم المستند', 'المستند', 'رقم الايصال', 'رقم الفاتوره', 'doc', 'ref'], 'text'), F('chq', 'رقم الشيك', 'Cheque no.', ['رقم الشيك', 'الشيك', 'cheque no', 'cheque'], 'text'), F('note', 'ملاحظات', 'Notes', ['ملاحظات', 'notes', 'remarks'], 'text')] },
  schedule: { ar: 'عقود العملاء وجداول الأقساط', en: 'Customer contracts & schedules', fields: [P_, F('unit', 'الوحدة', 'Unit', ['الوحده', 'كود الوحده', 'رقم الوحده', 'شقه', 'unit'], 'text', 1), F('cust', 'العميل', 'Customer', ['العميل', 'اسم العميل', 'customer', 'client', 'المشتري'], 'text', 1),
      F('d', 'تاريخ الاستحقاق', 'Due date', ['تاريخ الاستحقاق', 'الاستحقاق', 'التاريخ', 'due', 'date'], 'date', 1), F('a', 'المبلغ', 'Amount', ['المبلغ', 'القيمه', 'قيمه القسط', 'amount'], 'num', 1), F('k', 'نوع الدفعة', 'Type', ['النوع', 'نوع الدفعه', 'البيان', 'type', 'kind'], 'text'),
      F('s', 'الحالة', 'Status', ['الحاله', 'الموقف', 'status', 'التحصيل'], 'text'), F('pm', 'طريقة السداد', 'Method', ['طريقه السداد', 'بنك نقدي', 'method'], 'text'), F('ins', 'نوع السند', 'Instrument', ['السند', 'نوع السند', 'instrument'], 'text'), F('cdate', 'تاريخ العقد', 'Contract date', ['تاريخ العقد', 'contract date'], 'date'), F('doc', 'رقم العقد', 'Contract no.', ['رقم العقد', 'contract'], 'text')] },
  units: { ar: 'الوحدات', en: 'Units', fields: [P_, F('code', 'كود الوحدة', 'Unit code', ['كود الوحده', 'الوحده', 'رقم الوحده', 'unit', 'code'], 'text', 1), F('floor', 'الدور', 'Floor', ['الدور', 'floor'], 'text'), F('dir', 'الاتجاه', 'Facing', ['الاتجاه', 'الواجهه', 'direction', 'facing'], 'text'),
      F('type', 'النوع', 'Type', ['النوع', 'type', 'نوع الوحده'], 'text'), F('area', 'المساحة', 'Area', ['المساحه', 'مساحه', 'area', 'م2'], 'num'), F('ppm', 'سعر المتر', 'Price / m²', ['سعر المتر', 'المتر', 'price per', 'ppm'], 'num'), F('price', 'السعر الإجمالي', 'Total price', ['السعر', 'الاجمالي', 'price', 'total'], 'num'), F('status', 'الحالة', 'Status', ['الحاله', 'status', 'الموقف'], 'text')] },
  customers: { ar: 'العملاء والعملاء المحتملين', en: 'Customers & leads', fields: [F('name', 'الاسم', 'Name', ['الاسم', 'اسم العميل', 'العميل', 'name'], 'text', 1), F('phone', 'الهاتف', 'Phone', ['الهاتف', 'الموبايل', 'تليفون', 'phone', 'mobile'], 'text'), F('nid', 'الرقم القومي', 'National ID', ['الرقم القومي', 'national id', 'id'], 'text'),
      F('source', 'المصدر', 'Source', ['المصدر', 'source', 'القناه'], 'text'), F('stage', 'المرحلة', 'Stage', ['المرحله', 'الحاله', 'stage', 'status'], 'text'), F('notes', 'ملاحظات', 'Notes', ['ملاحظات', 'notes'], 'text')] },
  vendors: { ar: 'الموردين والمقاولين (أرصدة)', en: 'Vendors (balances)', fields: [F('name', 'المورد / المقاول', 'Vendor', ['المورد', 'المقاول', 'الاسم', 'vendor', 'supplier', 'row labels'], 'text', 1), F('type', 'النوع', 'Type', ['النوع', 'type'], 'text'), P_,
      F('oq', 'الكمية', 'Quantity', ['الكميه', 'qty', 'quantity'], 'num'), F('og', 'الإجمالي', 'Total', ['الاجمالي', 'total', 'اجمالي الاعمال', 'المستحق'], 'num'), F('op', 'المدفوع', 'Paid', ['المدفوع', 'paid', 'تم الصرف'], 'num'), F('tax', 'الرقم الضريبي', 'Tax no.', ['الرقم الضريبي', 'tax'], 'text')] },
  certs: { ar: 'الأعمال المنفذة / مستخلصات المقاولين', en: 'Contractor work done (certificates)', fields: [F('date', 'التاريخ', 'Date', ['التاريخ', 'date'], 'date', 1), P_, F('vendor', 'المورد / المقاول', 'Vendor', ['المورد', 'المقاول', 'vendor', 'supplier'], 'text', 1),
      F('desc', 'البيان', 'Description', ['البيان', 'وصف الاعمال', 'description'], 'text'), F('stage', 'المرحلة / البند', 'Stage', ['المرحله', 'البند', 'تحليلي', 'stage'], 'text'), F('qty', 'الكمية', 'Quantity', ['الكميه', 'qty'], 'num'), F('rate', 'سعر الوحدة', 'Rate', ['سعر الوحده', 'الفئه', 'rate'], 'num'),
      F('gross', 'قيمة الأعمال', 'Work value', ['قيمه الاعمال', 'الاجمالي', 'gross', 'value'], 'num', 1), F('doc', 'رقم المستند', 'Doc no.', ['رقم المستند', 'doc'], 'text'), F('note', 'ملاحظات', 'Notes', ['ملاحظات', 'note'], 'text')] },
  liabs: { ar: 'المديونيات والقروض', en: 'Obligations & loans', fields: [F('creditor', 'الجهة الدائنة', 'Creditor', ['الجهه', 'الدائن', 'اسم المتعامل', 'الوحده نوع الحركه', 'creditor', 'bank', 'البنك'], 'text', 1), F('type', 'النوع', 'Type', ['نوع المتعامل', 'النوع', 'type'], 'text'),
      F('d', 'تاريخ الاستحقاق', 'Due date', ['الشهر', 'الاستحقاق', 'التاريخ', 'date', 'month', 'due'], 'date', 1), F('p', 'أصل القسط / المبلغ', 'Principal / amount', ['المبلغ', 'مديونيه', 'اصل', 'principal', 'amount', 'القسط'], 'num', 1), F('i', 'الفائدة', 'Interest', ['الفائده', 'فوائد', 'interest'], 'num'),
      F('n', 'رقم القسط', 'Installment no.', ['رقم القسط', 'no', 'installment'], 'text'), F('paid', 'مسدد؟', 'Paid?', ['مسدد', 'الحاله', 'paid', 'status'], 'text'), P_, F('party', 'مرتبط بـ', 'Related to', ['الشريك', 'party', 'related'], 'text')] },
  leases: { ar: 'عقود الإيجار (المول / الإداري)', en: 'Leases', fields: [F('tenant', 'المستأجر', 'Tenant', ['المستاجر', 'tenant', 'الاسم'], 'text', 1), P_, F('unit', 'الوحدة', 'Unit', ['الوحده', 'المحل', 'unit', 'shop'], 'text'), F('model', 'نموذج التعاقد', 'Model', ['النموذج', 'نوع العقد', 'model'], 'text'),
      F('rent', 'الإيجار الشهري', 'Monthly rent', ['الايجار', 'القيمه الايجاريه', 'rent'], 'num'), F('share', 'نسبة المبيعات %', 'Revenue share %', ['نسبه', 'share'], 'num'), F('esc', 'الزيادة السنوية %', 'Escalation %', ['الزياده', 'escalation'], 'num'), F('start', 'البداية', 'Start', ['البدايه', 'من', 'start'], 'date'),
      F('end', 'النهاية', 'End', ['النهايه', 'الي', 'end'], 'date'), F('dep', 'تأمين الإيجار', 'Deposit', ['تامين', 'deposit'], 'num'), F('fit', 'تأمين الديكور', 'Fit-out', ['ديكور', 'fit'], 'num'), F('area', 'المساحة', 'Area', ['المساحه', 'area'], 'num')] },
  boq: { ar: 'المقايسة التقديرية (BOQ)', en: 'BOQ', fields: [P_, F('code', 'الكود', 'Code', ['الكود', 'code', 'رقم البند'], 'text'), F('item', 'البند', 'Item', ['البند', 'الوصف', 'item', 'description'], 'text', 1), F('cat', 'الفئة', 'Category', ['الفئه الرئيسيه', 'التصنيف', 'category'], 'text'),
      F('unit', 'الوحدة', 'Unit', ['الوحده', 'unit'], 'text'), F('qty', 'الكمية', 'Qty', ['الكميه', 'qty'], 'num'), F('rate', 'سعر الوحدة', 'Rate', ['الفئه', 'السعر', 'rate', 'price'], 'num')] },
  accounts: { ar: 'الحسابات البنكية والخزائن', en: 'Bank accounts & cash', fields: [F('name', 'اسم الحساب', 'Account name', ['الحساب', 'البنك', 'الاسم', 'name', 'account'], 'text', 1), F('type', 'النوع', 'Type', ['النوع', 'type'], 'text'), F('cur', 'العملة', 'Currency', ['العمله', 'currency'], 'text'), F('rate', 'سعر الصرف', 'FX rate', ['سعر الصرف', 'rate'], 'num'), F('opening', 'الرصيد الافتتاحي', 'Opening balance', ['الرصيد', 'رصيد', 'opening', 'balance'], 'num')] },
  shares: { ar: 'نسب الشركاء في المشروعات', en: 'Partner shares', fields: [{ ...P_, req: 1 }, F('partner', 'الشريك', 'Partner', ['الشريك', 'الاسم', 'partner'], 'text'), F('pct', 'النسبة %', 'Share %', ['النسبه', 'نسبه', 'pct', 'share', '%'], 'num')] }
};

/* ---------- reading ---------- */
let xlsxLoading = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  return xlsxLoading = xlsxLoading || new Promise((ok, no) => { const s = document.createElement('script'); s.src = window.XLSX_SRC || 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = () => { xlsxLoading = null; no(new Error('xlsx')); }; document.head.appendChild(s); });
}
async function readFile(file) {
  await loadXLSX();
  const buf = await file.arrayBuffer();
  // text exports (copied from Excel and saved as .txt / .csv) are read as UTF-8 text so Arabic stays readable and 05/11 stays day/month
  IMP.wb = /\.(txt|csv|tsv)$/i.test(file.name) ? XLSX.read(new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, ''), { type: 'string', raw: true, FS: /\.csv$/i.test(file.name) && !new TextDecoder('utf-8').decode(buf.slice(0, 4000)).includes('\t') ? ',' : '\t' }) : XLSX.read(buf, { type: 'array', cellDates: false });
  IMP.file = file.name;
  let bestS = IMP.wb.SheetNames[0], bestN = -1;
  IMP.wb.SheetNames.forEach(s => { pickSheet(s); const n = Object.keys(IMP.map).length + (normA(s).includes(normA(TYPES[IMP.type].ar).split(' ')[0]) ? 2 : 0); if (n > bestN) { bestN = n; bestS = s; } });
  pickSheet(bestS);
}
function pickSheet(name) {
  IMP.sheet = name;
  const raw = XLSX.utils.sheet_to_json(IMP.wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false });
  IMP.rows = raw.filter(r => r.some(c => String(c).trim() !== ''));
  let best = 0, bs = -1; IMP.rows.slice(0, 15).forEach((r, i) => { const sc = r.filter(c => typeof c === 'string' && c.trim() && pNum(c) == null).length * 2 - r.filter(c => typeof c === 'number').length; if (sc > bs) { bs = sc; best = i; } });
  IMP.headRow = best; IMP.noHead = false; autoMap();
}
const width = () => Math.max(0, ...IMP.rows.map(r => r.length));
const colName = i => { let s = '', n = i + 1; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
const headers = () => Array.from({ length: width() }, (_, i) => IMP.noHead ? `${L('عمود', 'Column')} ${colName(i)}` : String(IMP.rows[IMP.headRow]?.[i] ?? '').trim() || String(IMP.headRow > 0 ? IMP.rows[IMP.headRow - 1]?.[i] ?? '' : '').trim() || `${L('عمود', 'Column')} ${colName(i)}`);
function autoMap() {
  const T = TYPES[IMP.type], H = headers().map(normA), map = {}, used = new Set();
  const cand = [];
  T.fields.forEach(f => H.forEach((h, i) => { let sc = 0; f.syn.forEach(s => { const n = normA(s); if (!n) return; if (h === n) sc = Math.max(sc, 3); else if (h.includes(n) && n.length > 1) sc = Math.max(sc, 2 + n.length / 100); }); if (sc) cand.push([sc, f.k, i]); }));
  cand.sort((a, b) => b[0] - a[0]).forEach(([, k, i]) => { if (map[k] == null && !used.has(i)) { map[k] = i; used.add(i); } });
  IMP.map = map;
}
function dataRows() {
  const start = IMP.noHead ? 0 : IMP.headRow + 1, W = width(), last = [];
  const out = [];
  IMP.rows.slice(start).forEach((r, ri) => {
    const row = Array.from({ length: W }, (_, i) => r[i] ?? '');
    if (row.some(c => /^(grand total|total|المجموع|الاجمالي|الإجمالي)$/i.test(String(c).trim()) || /\btotal\b/i.test(String(c)))) return;
    if (IMP.fill) { let changed = false; row.forEach((c, i) => {
      const t = String(c).trim();
      if (t !== '') { if (typeof c === 'string') { if (c !== last[i]) changed = true; last[i] = c; } else changed = changed || false; }
      else if (!changed && typeof last[i] === 'string') row[i] = last[i]; else last[i] = undefined;
    }); }
    out.push({ n: start + ri + 1, r: row });
  });
  return out;
}
const val = (row, k) => { const i = IMP.map[k]; return i == null || i === '' ? '' : row[i]; };

/* ---------- accounts: main cash box / branch cash box / bank, created when missing ---------- */
const NEWACC = { main: ['الخزينة الرئيسية', 'Main cash box', 'cash'], sub: ['خزينة فرعية', 'Branch cash box', 'cash'], bank: ['بنك', 'Bank', 'bank'] };
const newAccName = (k, pid) => k === 'bank' && (typeof PJ !== 'undefined' && PJ.all && PJ.open) ? L('البنك الرئيسي', 'Main bank') : k === 'main' ? L(NEWACC.main[0], NEWACC.main[1]) : `${L(NEWACC[k][0], NEWACC[k][1])} — ${pid || L('المشروع', 'project')}`;
function accDefaults() {
  const a = list('accounts'), ok = v => v && (v.startsWith('__new:') || get('accounts', v));
  const main = a.find(x => x.type === 'cash' && /رئيس|main/i.test(x.name || ''));
  if (!ok(IMP.accCash)) IMP.accCash = main?.id || a.find(x => x.type === 'cash')?.id || '__new:main';
  if (!ok(IMP.accBank)) IMP.accBank = a.find(x => x.type === 'bank' || x.type === 'escrow')?.id || '__new:bank';
}
function accSelect(kind, chg, pid) {
  const v = kind === 'cash' ? IMP.accCash : IMP.accBank, acc = list('accounts');
  const news = Object.keys(NEWACC).filter(k => !(k === 'main' && acc.some(a => normA(a.name) === normA(newAccName('main')))));
  return `<select data-chg="${chg}" data-kind="${kind}">${acc.length ? `<optgroup label="${L('حسابات موجودة', 'Existing accounts')}">${acc.map(a => `<option value="${esc(a.id)}"${a.id === v ? ' selected' : ''}>${esc(a.name)} · ${lab(ACC_T, a.type)}</option>`).join('')}</optgroup>` : ''}
    <optgroup label="${L('إنشاء حساب جديد', 'Create a new account')}">${news.map(k => `<option value="__new:${k}"${v === '__new:' + k ? ' selected' : ''}>＋ ${esc(newAccName(k, pid))}</option>`).join('')}</optgroup></select>`;
}
function accFor(ctx, isCash) {
  const v = isCash ? IMP.accCash : IMP.accBank;
  if (v && !v.startsWith('__new') && get('accounts', v)) return v;
  const k = (v || '').split(':')[1] || (isCash ? 'main' : 'bank'), name = newAccName(k, IMP.forcePid), nk = normA(name);
  if (ctx.A[nk]) return ctx.A[nk];
  const id = uid('acc'); ctx.A[nk] = id; ctx.made.accounts++;
  ctx.ops.push({ c: 'accounts', id, data: { name, type: NEWACC[k][2], cur: 'EGP', rate: 1, opening: 0, note: L('اتعمل تلقائياً من الاستيراد', 'Created by the import') } });
  return id;
}
ACT.impAccK = el => { if (el.dataset.kind === 'cash') IMP.accCash = el.value; else IMP.accBank = el.value; render(); };

/* ---------- building records ---------- */
function makeCtx() {
  const idx = (c, keyf) => Object.fromEntries(list(c).map(x => [keyf(x), x.id]));
  return {
    ops: [], made: { projects: 0, units: 0, customers: 0, partners: 0, vendors: 0, accounts: 0 },
    P: Object.fromEntries(list('projects').flatMap(p => [[normA(p.id), p.id], [normA(p.name), p.id]])),
    U: idx('units', u => u.pid + '|' + normA(u.code)), C: idx('customers', c => normA(c.name)), PT: idx('partners', x => normA(x.name)),
    V: idx('vendors', v => normA(v.name)), A: Object.fromEntries(list('accounts').flatMap(a => [[normA(a.name), a.id], [normA(a.id), a.id]]))
  };
}
function ref(ctx, kind, raw, extra = {}) {
  const s = String(raw ?? '').trim() || (kind === 'project' ? IMP.forcePid || '' : ''); if (!s) return '';
  const k = normA(s);
  if (kind === 'project') { if (ctx.P[k]) return ctx.P[k]; const id = projCode(s, ctx); ctx.P[k] = id; ctx.made.projects++; ctx.ops.push({ c: 'projects', id, data: { name: s, sector: 'res', shares: [] } }); return id; }
  if (kind === 'unit') { const key = extra.pid + '|' + k; if (ctx.U[key]) return ctx.U[key]; const id = uid('u'); ctx.U[key] = id; ctx.made.units++; ctx.ops.push({ c: 'units', id, data: { pid: extra.pid, code: s, status: extra.status || 'available', type: extra.type || 'res' } }); return id; }
  const T = { customer: ['C', 'customers', 'customers', 'c', { stage: 'client' }], partner: ['PT', 'partners', 'partners', 'p', {}], vendor: ['V', 'vendors', 'vendors', 'v', { type: 'contractor' }], account: ['A', 'accounts', 'accounts', 'acc', { type: 'bank', cur: 'EGP', rate: 1, opening: 0 }] }[kind];
  if (ctx[T[0]][k]) return ctx[T[0]][k];
  const id = uid(T[3]); ctx[T[0]][k] = id; ctx.made[T[2]]++; ctx.ops.push({ c: T[1], id, data: { name: s, ...T[4] } }); return id;
}
const BUILD = {
  txns(rows, ctx, errs) {
    const docs = new Set(list('txns').map(t => normA(t.doc)).filter(Boolean));
    rows.forEach(({ n, r }) => {
      const date = pDate(val(r, 'date')) || TODAY, catTxt = `${val(r, 'cat')}`, cat = E.cat(catTxt || val(r, 'sub'));
      const clean = v => String(v || '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
      const pid = ref(ctx, 'project', val(r, 'pid')), sub = clean(val(r, 'sub')), partyTxt = clean(val(r, 'party'));
      const acc = val(r, 'acc') ? ref(ctx, 'account', val(r, 'acc')) : accFor(ctx, E.method(val(r, 'method')) === 'cash');
      let ins = pNum(val(r, 'in')), outs = pNum(val(r, 'out')); const amt = pNum(val(r, 'amount'));
      if (ins == null && outs == null && amt != null) { if (amt < 0) outs = -amt; else ins = amt; }
      if (outs != null) outs = Math.abs(outs); if (ins != null) ins = Math.abs(ins);
      if (!ins && !outs) return errs.push([n, L('لا يوجد مبلغ', 'No amount')]);
      const doc = String(val(r, 'doc') || '').trim();
      if (doc && docs.has(normA(doc))) return errs.push([n, L('رقم المستند موجود من قبل — تم التخطي', 'Document no. already exists — skipped')]);
      let partner = '', vendor = '', party = partyTxt || sub;
      if (cat === 'partners' && party) partner = ref(ctx, 'partner', party);
      if (cat === 'construction' && partyTxt) vendor = ref(ctx, 'vendor', partyTxt);
      const chq = String(val(r, 'chq') || '').trim(), mth = chq ? 'cheque' : E.method(val(r, 'method'));
      const base = { date, cat, sub: cat === 'partners' ? '' : sub || clean(catTxt), pid, party, acc, method: mth, ...(chq ? { chequeNo: chq } : {}), note: String(val(r, 'note') || ''), st: IMP.approved ? 'approved' : 'draft', ...(partner ? { partner } : {}), ...(vendor ? { vendor } : {}) };
      const dref = doc || `IMP-${IMP.batch}-${n}`;
      if (ins) ctx.ops.push({ c: 'txns', id: uid('t'), data: { ...base, dir: 'in', amount: ins, doc: dref } });
      if (outs) ctx.ops.push({ c: 'txns', id: uid('t'), data: { ...base, dir: 'out', amount: outs, doc: ins ? dref + '-out' : dref } });
    });
  },
  schedule(rows, ctx, errs) {
    const G = {};
    rows.forEach(({ n, r }) => {
      const d = pDate(val(r, 'd')), a = pNum(val(r, 'a')); if (!d || a == null) return errs.push([n, L('تاريخ أو مبلغ غير صالح', 'Invalid date or amount')]);
      const pid = ref(ctx, 'project', val(r, 'pid') || IMP.forcePid || 'غير محدد'), cust = String(val(r, 'cust')).trim(), unitTxt = String(val(r, 'unit')).trim();
      if (!cust || !unitTxt) return errs.push([n, L('الوحدة أو العميل ناقص', 'Missing unit or customer')]);
      const key = pid + '|' + normA(unitTxt) + '|' + normA(cust);
      const g = G[key] = G[key] || { pid, unitTxt, cust, cdate: pDate(val(r, 'cdate')), doc: String(val(r, 'doc') || '').trim(), inst: [] };
      const paid = E.paid(val(r, 's'));
      g.inst.push({ d, a, k: E.kind(val(r, 'k')), s: paid ? 'paid' : 'due', ...(paid ? { pd: d, tx: 'import' } : {}), pm: has(val(r, 'pm'), 'نقد', 'cash') ? 'cash' : val(r, 'pm') ? 'bank' : '', ins: has(val(r, 'ins'), 'شيك', 'cheque') ? 'cheque' : has(val(r, 'ins'), 'امانه', 'note') ? 'note' : '' });
    });
    Object.values(G).forEach(g => {
      const unit = ref(ctx, 'unit', g.unitTxt, { pid: g.pid, status: 'sold' }), cust = ref(ctx, 'customer', g.cust);
      const exists = list('contracts').find(c => c.unit === unit && c.cust === cust && c.status !== 'cancelled');
      if (exists) return errs.push(['—', `${L('يوجد عقد بالفعل', 'A contract already exists')}: ${g.cust} · ${g.unitTxt}`]);
      const inst = g.inst.sort((a, b) => a.d.localeCompare(b.d));
      const u = get('units', unit); if (u && u.status !== 'sold') { const { id, by: _b, at: _a, ...ud } = u; ctx.ops.push({ c: 'units', id, data: { ...ud, status: 'sold' } }); }
      ctx.ops.push({ c: 'contracts', id: uid('k'), data: { unit, cust, pid: g.pid, date: g.cdate || inst[0].d, price: sum(inst.filter(i => i.k !== 'maintenance'), i => i.a), cm: 0, pen: 0, doc: g.doc || `IMP-${g.unitTxt}`, status: 'active', st: IMP.approved ? 'approved' : 'draft', inst } });
    });
  },
  units(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const code = String(val(r, 'code')).trim(); if (!code) return errs.push([n, L('كود الوحدة ناقص', 'Missing unit code')]);
      const pid = ref(ctx, 'project', val(r, 'pid') || IMP.forcePid || 'غير محدد'), area = pNum(val(r, 'area')) || 0, price = pNum(val(r, 'price'));
      const ppm = pNum(val(r, 'ppm')) || (price && area ? Math.round(price / area) : 0);
      const data = { pid, code, floor: String(val(r, 'floor') || ''), dir: String(val(r, 'dir') || ''), type: has(val(r, 'type'), 'تجار', 'محل', 'com', 'shop') ? 'com' : has(val(r, 'type'), 'ادار', 'مكتب', 'office') ? 'adm' : 'res', area, ppm, status: E.unitSt(val(r, 'status')) };
      const id = ctx.U[pid + '|' + normA(code)] || uid('u'); ctx.U[pid + '|' + normA(code)] = id;
      ctx.ops.push({ c: 'units', id, data: { ...(get('units', id) || {}), ...data, id: undefined, by: undefined, at: undefined } });
    });
  },
  customers(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const name = String(val(r, 'name')).trim(); if (!name) return errs.push([n, L('الاسم ناقص', 'Missing name')]);
      const id = ctx.C[normA(name)] || uid('c'); ctx.C[normA(name)] = id;
      ctx.ops.push({ c: 'customers', id, data: { ...(get('customers', id) || {}), id: undefined, by: undefined, at: undefined, name, phone: String(val(r, 'phone') || ''), nid: String(val(r, 'nid') || ''), source: String(val(r, 'source') || ''), stage: E.stage(val(r, 'stage')), notes: String(val(r, 'notes') || '') } });
    });
  },
  vendors(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const name = String(val(r, 'name')).trim(); if (!name) return errs.push([n, L('الاسم ناقص', 'Missing name')]);
      const id = ctx.V[normA(name)] || uid('v'); ctx.V[normA(name)] = id;
      const prev = ctx.ops.find(o => o.c === 'vendors' && o.id === id && o.agg);
      if (prev) { prev.data.oq += pNum(val(r, 'oq')) || 0; prev.data.og += pNum(val(r, 'og')) || 0; prev.data.op += pNum(val(r, 'op')) || 0; return; }
      ctx.ops.push({ c: 'vendors', id, agg: true, data: { ...(get('vendors', id) || {}), id: undefined, by: undefined, at: undefined, name, type: E.vend(val(r, 'type')), pid: ref(ctx, 'project', val(r, 'pid')), oq: pNum(val(r, 'oq')) || 0, og: pNum(val(r, 'og')) || 0, op: pNum(val(r, 'op')) || 0, tax: String(val(r, 'tax') || ''), note: L('رصيد افتتاحي مستورد من Excel', 'Opening balance imported from Excel') } });
    });
  },
  certs(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const date = pDate(val(r, 'date')), vn = String(val(r, 'vendor') || '').trim(), g = pNum(val(r, 'gross'));
      if (!date) return errs.push([n, L('التاريخ ناقص', 'Missing date')]); if (!vn) return errs.push([n, L('المقاول ناقص', 'Missing vendor')]); if (!g) return;
      let qty = pNum(val(r, 'qty')) || 0, rate = pNum(val(r, 'rate')) || 0; if (!qty || !rate || Math.abs(qty * rate - g) > 1) { qty = 1; rate = g; }
      const stage = String(val(r, 'stage') || '').trim();
      ctx.ops.push({ c: 'certs', id: uid('r'), data: { kind: 'cert', vendor: ref(ctx, 'vendor', vn), pid: ref(ctx, 'project', val(r, 'pid')), desc: String(val(r, 'desc') || stage || L('أعمال منفذة', 'Work done')), stage, floor: stage, qty, rate, adv: 0, ret: 0, wht: 0, vat: 0, date, doc: String(val(r, 'doc') || ''), note: String(val(r, 'note') || ''), st: IMP.approved ? 'approved' : 'draft', gross: Math.round(g * 100) / 100, advA: 0, retA: 0, whtA: 0, vatA: 0, net: Math.round(g * 100) / 100 } });
    });
  },
  liabs(rows, ctx, errs) {
    const G = {};
    rows.forEach(({ n, r }) => {
      const cr = String(val(r, 'creditor')).trim(), d = pDate(val(r, 'd')), p = pNum(val(r, 'p'));
      if (!cr || !d || p == null) return errs.push([n, L('الجهة أو التاريخ أو المبلغ ناقص', 'Missing creditor, date or amount')]);
      const g = G[normA(cr)] = G[normA(cr)] || { creditor: cr, type: E.liab(val(r, 'type') || cr), pid: ref(ctx, 'project', val(r, 'pid')), party: String(val(r, 'party') || ''), sched: [] };
      g.sched.push({ n: String(val(r, 'n') || '').replace(/[^\d]/g, '') || g.sched.length + 1, d, p: Math.abs(p), i: Math.abs(pNum(val(r, 'i')) || 0), paid: E.paid(val(r, 'paid')) });
    });
    Object.values(G).forEach(g => { g.sched.sort((a, b) => a.d.localeCompare(b.d)); ctx.ops.push({ c: 'liabs', id: uid('d'), data: { ...g, note: L('مستورد من Excel', 'Imported from Excel') } }); });
  },
  leases(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const tenant = String(val(r, 'tenant')).trim(); if (!tenant) return errs.push([n, L('اسم المستأجر ناقص', 'Missing tenant')]);
      const pid = ref(ctx, 'project', val(r, 'pid') || IMP.forcePid || 'غير محدد'); const unit = val(r, 'unit') ? ref(ctx, 'unit', val(r, 'unit'), { pid, status: 'leased', type: 'com' }) : '';
      ctx.ops.push({ c: 'leases', id: uid('l'), data: { tenant, pid, unit, model: E.lease(val(r, 'model')), rent: pNum(val(r, 'rent')) || 0, share: pNum(val(r, 'share')) || 0, esc: pNum(val(r, 'esc')) || 0, start: pDate(val(r, 'start')) || '', end: pDate(val(r, 'end')) || '', dep: pNum(val(r, 'dep')) || 0, fit: pNum(val(r, 'fit')) || 0, area: pNum(val(r, 'area')) || 0, active: true } });
    });
  },
  boq(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const item = String(val(r, 'item')).trim(); if (!item) return errs.push([n, L('البند ناقص', 'Missing item')]);
      ctx.ops.push({ c: 'boq', id: uid('b'), data: { pid: ref(ctx, 'project', val(r, 'pid') || IMP.forcePid || 'غير محدد'), code: String(val(r, 'code') || ''), item, cat: String(val(r, 'cat') || ''), unit: String(val(r, 'unit') || ''), qty: pNum(val(r, 'qty')) || 0, rate: pNum(val(r, 'rate')) || 0 } });
    });
  },
  accounts(rows, ctx, errs) {
    rows.forEach(({ n, r }) => {
      const name = String(val(r, 'name')).trim(); if (!name) return errs.push([n, L('اسم الحساب ناقص', 'Missing name')]);
      const id = ctx.A[normA(name)] || uid('acc'); ctx.A[normA(name)] = id;
      ctx.ops.push({ c: 'accounts', id, data: { name, type: E.acc(val(r, 'type') || name), cur: String(val(r, 'cur') || 'EGP').toUpperCase().slice(0, 3), rate: pNum(val(r, 'rate')) || 1, opening: pNum(val(r, 'opening')) || 0 } });
    });
  },
  shares(rows, ctx, errs) {
    const G = {};
    // wide sheet: one row per project and one column per partner (like the partnership matrix)
    const wide = IMP.map.partner == null, H = headers(), skip = new Set([IMP.map.pid].filter(x => x != null));
    const pcols = wide ? H.map((h, i) => [h, i]).filter(([h, i]) => !skip.has(i) && h && !/مشروع|المشروع|project|اجمالي|الاجمالي|total|ملاحظ|اسم المشروع|المنطقه|كود/i.test(normA(h))) : [];
    rows.forEach(({ n, r }) => {
      const raw = String(val(r, 'pid') ?? '').trim(); if (!raw) return;
      const pid = ref(ctx, 'project', /[a-z]/i.test(raw) && !/[\u0600-\u06FF]/.test(raw) ? raw.replace(/\s+/g, '').toUpperCase() : raw);
      if (wide) {
        let any = 0; pcols.forEach(([h, i]) => { const p = pNum(r[i]); if (p == null || p === 0) return; any = 1; (G[pid] = G[pid] || []).push({ partner: ref(ctx, 'partner', h.replace(/_+/g, ' ').trim()), pct: p <= 1 && p > 0 ? p * 100 : p }); });
        if (!any) errs.push([n, L('مفيش نسب في السطر ده', 'No shares on this row')]); return;
      }
      const pct = pNum(val(r, 'pct'));
      if (!pid || !val(r, 'partner') || pct == null) return errs.push([n, L('المشروع أو الشريك أو النسبة ناقص', 'Missing project, partner or %')]);
      (G[pid] = G[pid] || []).push({ partner: ref(ctx, 'partner', String(val(r, 'partner')).replace(/_+/g, ' ').trim()), pct: pct <= 1 && pct > 0 ? pct * 100 : pct });
    });
    Object.entries(G).forEach(([pid, shares]) => {
      const cur = get('projects', pid); const pending = ctx.ops.find(o => o.c === 'projects' && o.id === pid);
      const base = pending ? pending.data : cur ? (({ id, by, at, ...d }) => d)(cur) : { name: pid, sector: 'res' };
      const t = sum(shares, s => s.pct); if (Math.abs(t - 100) > .01) errs.push(['—', `${pid}: ${L('مجموع النسب', 'shares total')} ${P(t)}`]);
      if (pending) pending.data = { ...base, shares }; else ctx.ops.push({ c: 'projects', id: pid, data: { ...base, shares } });
    });
  }
};
function buildAll(ctx0) {
  IMP.batch = IMP.batch || Date.now().toString(36);
  const ctx = ctx0 || makeCtx(), errs = [], rows = dataRows();
  const T = TYPES[IMP.type]; const miss = T.fields.filter(f => f.req && IMP.map[f.k] == null);
  if (IMP.type === 'txns' && IMP.map.in == null && IMP.map.out == null && IMP.map.amount == null) miss.push({ ar: 'المبلغ أو تم التحصيل / تم الصرف', en: 'Amount or in / out' });
  if (IMP.type === 'txns' && IMP.map.acc == null && headers().some(h => /حساب|خزينه|خزنه|بنك/.test(normA(h)))) miss.push({ ar: 'الحساب / الخزينة — الملف فيه عمود حساب لازم يتربط، وإلا كل الحركات هتتسجل على خزنة واحدة', en: 'Account — the file has an account column that must be mapped' });
  if (IMP.type === 'txns' && IMP.map.acc == null && headers().some(h => normA(h).includes('الحساب') || normA(h).includes('الخزينه'))) miss.push({ ar: 'الحساب / الخزينة (العمود موجود في الشيت ولازم يتربط)', en: 'Account (the sheet has this column — map it)' });
  if (miss.length) return { ctx, errs, rows, miss };
  BUILD[IMP.type](rows, ctx, errs);
  return { ctx, errs, rows, miss };
}

/* ---------- writing ---------- */
async function writeOps(ops, meta) {
  if (!db || !CAN.write) { toast(L('لا توجد صلاحية كتابة', 'No write access')); return null; }
  if (!navigator.onLine) { toast(L('الاستيراد محتاج إنترنت', 'Import needs an internet connection')); return null; }
  IMP.busy = true; IMP.prog = 0; IMP.total = ops.length; render();
  if (window.LOCAL) { try { await LOCAL.snapshot('before-import', meta.file); } catch (e) {} }
  const done = [], failed = [];
  try { await db.collection('imports').doc('i' + IMP.batch).set({ at: new Date().toISOString(), by: ME.id || '', type: meta.type, file: meta.file, sheet: meta.sheet || '', count: 0, planned: ops.length, running: true, failed: 0, ids: ops.filter(o => !o.del).map(o => ({ c: o.c, id: o.id })) }); } catch (e) {}
  const writeOne = async op => {
    if (op.del) { try { await db.collection(op.c).doc(op.id).delete(); const m = { ...S[op.c] }; delete m[op.id]; S[op.c] = m; } catch (e) { failed.push([op.c, 'delete']); } return; }
    const rec = { ...op.data, imp: IMP.batch, by: ME.id || '', at: new Date().toISOString() }; Object.keys(rec).forEach(k => rec[k] === undefined && delete rec[k]);
    for (let t = 0; t < 6; t++) {
      try { await db.collection(op.c).doc(op.id).set(rec); (S[op.c] = S[op.c] || {})[op.id] = rec; done.push({ c: op.c, id: op.id }); return; }
      catch (e) { if (e?.code === 'resource_exhausted' || e?.code === 'unavailable') { IMP.slow = Date.now(); await new Promise(r => setTimeout(r, 600 * (t + 1) + Math.random() * 400)); continue; } failed.push([op.c, e?.code || 'error']); return; }
    }
    failed.push([op.c, 'rate']);
  };
  if (window.LOCAL && LOCAL.bulk) {
    const stamp = new Date().toISOString(), batch = ops.map(o => o.del ? o : ({ ...o, data: Object.fromEntries(Object.entries({ ...o.data, imp: IMP.batch, by: ME.id || '', at: stamp }).filter(([, v]) => v !== undefined)) }));
    for (let i = 0; i < batch.length; i += 2000) { await LOCAL.bulk(batch.slice(i, i + 2000)); batch.slice(i, i + 2000).forEach(o => { if (!o.del) done.push({ c: o.c, id: o.id }); }); IMP.prog = Math.min(batch.length, i + 2000); render(); }
  } else {
    const queue = [...ops]; let last = 0; IMP.t0 = Date.now(); IMP.slow = 0;
    const tick = () => { const n = Date.now(); if (n - last > 700) { last = n; render(); } };
    // 12 workers; when the server asks us to slow down, half of them pause for a moment
    const workers = Array.from({ length: 12 }, async (_, w) => { while (queue.length) { if (w >= 6 && Date.now() - IMP.slow < 3000) { await new Promise(r => setTimeout(r, 500)); continue; } await writeOne(queue.shift()); IMP.prog++; tick(); } });
    await Promise.all(workers); schedule();
  }
  try { await db.collection('imports').doc('i' + IMP.batch).set({ at: new Date().toISOString(), by: ME.id || '', type: meta.type, file: meta.file, sheet: meta.sheet || '', count: done.length, failed: failed.length, ids: done }); } catch (e) {}
  log('import', meta.type, IMP.batch, { s: `${meta.file} · ${done.length}` });
  IMP.busy = false; IMP.batch = null;
  return { done: done.length, failed: failed.length };
}
async function runImport() {
  const { ctx, errs, miss } = buildAll(); if (miss.length || !ctx.ops.length || IMP.busy) return;
  const r = await writeOps(ctx.ops, { type: IMP.type, file: IMP.file, sheet: IMP.sheet }); if (!r) return;
  IMP.result = { ...r, errs: errs.length }; IMP.wb = null; IMP.rows = []; schedule();
}
ACT.undoImport = el => {
  const b = get('imports', el.dataset.id); if (!b) return;
  modal(L('تراجع عن الاستيراد', 'Undo import'), `<p>${L('سيتم حذف السجلات اللي اتعملت في الدفعة دي، ما عدا أي مستند تم اعتماده بعدها.', 'Records created by this batch will be deleted, except any that were approved since.')}</p><p class="note">${esc(b.file)} · ${N(b.count)}</p>${CAN.owner ? `<label class="f"><span><input type="checkbox" name="force" ${b.undone ? 'checked' : ''}> ${L('احذف كمان السجلات المعتمدة من الدفعة دي', 'Also remove approved records of this batch')}</span></label>` : ''}<p class="note">${L('لو قفلت الصفحة قبل ما يخلص، دوس «تراجع» تاني وهيكمّل من مكانه.', 'If you close the page before it finishes, press Undo again to continue.')}</p>`,
    `<button class="btn pri" data-ok>${L('تراجع', 'Undo')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const btn = f.querySelector('[data-ok]'); btn.disabled = true; let n = 0, kept = 0, seen = 0;
      const force = CAN.owner && f.querySelector('[name=force]')?.checked;
      if (window.LOCAL) { try { await LOCAL.snapshot('before-undo', b.file); } catch (e) {} }
      const queue = [...new Map((b.ids || []).map(x => [x.c + '/' + x.id, x])).values()], total = queue.length;
      const one = async ({ c, id }) => {
        const r = get(c, id); if (!r) return; if (r.st === 'approved' && !force) { kept++; return; }
        for (let t = 0; t < 4; t++) { try { await db.collection(c).doc(id).delete(); const m = { ...S[c] }; delete m[id]; S[c] = m; n++; return; } catch (e) { if (e?.code === 'resource_exhausted' || e?.code === 'unavailable') { await new Promise(r => setTimeout(r, 700 * (t + 1))); continue; } kept++; return; } }
        kept++;
      };
      await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) { await one(queue.shift()); seen++; if (seen % 20 === 0) btn.textContent = `${Math.round(seen / total * 100)}%`; } }));
      schedule();
      const { id: _i, by: _b, at: _a, ...bd } = b; await save('imports', b.id, { ...bd, undone: TODAY, kept }, 'undo-import');
      toast(L(`تم حذف ${n} سجل`, `${n} records removed`)); dlg().close();
    });
};
async function downloadTemplate(type) {
  const dl = await claude.use('downloads'); if (!dl) return toast(L('التنزيل غير متاح هنا', 'Downloads are not available here'));
  await loadXLSX();
  const T = TYPES[type], ws = XLSX.utils.aoa_to_sheet([T.fields.map(f => L(f.ar, f.en))]);
  ws['!cols'] = T.fields.map(() => ({ wch: 20 })); if (LANG === 'ar') ws['!views'] = [{ RTL: true }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Data');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  try { await dl.save({ filename: `crown-template-${type}.xlsx`, data: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }); } catch (e) { toast(L('لم يتم التنزيل', 'Download cancelled')); }
}

/* ---------- screen ---------- */
VIEWS.import = {
  t: ['استيراد من <b>Excel</b>', 'Import from <b>Excel</b>'],
  render() {
    if (typeof canImport === 'function' && !canImport()) return `<div class="card"><h2>${L('الاستيراد مش من صلاحيتك', 'Import is not in your permissions')}</h2><p class="sub">${L('اطلب صلاحية «يقدر يستورد ملفات Excel» من المدير.', 'Ask the manager for the import permission.')}</p></div>`;
    const types = opt(Object.entries(TYPES).map(([k, v]) => [k, L(v.ar, v.en)]), IMP.type);
    const past = list('imports').sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 20);
    let body = '';
    if (IMP.busy) body = `<div class="card"><h2>${L('جاري الاستيراد…', 'Importing…')}</h2><div class="track" style="height:14px"><i style="width:${IMP.total ? IMP.prog / IMP.total * 100 : 0}%"></i></div><p class="note num">${IMP.prog} / ${IMP.total}${(() => { const el = (Date.now() - (IMP.t0 || Date.now())) / 1000, r = IMP.prog > 30 && el > 2 ? Math.round((IMP.total - IMP.prog) / (IMP.prog / el)) : null; return r == null ? '' : ' · ' + L('متبقي تقريبًا', 'about') + ' ' + (r >= 60 ? Math.ceil(r / 60) + L(' دقيقة', ' min') : r + L(' ثانية', ' s')) + L('', ' left'); })()}</p><p class="note">${L('سيب الصفحة مفتوحة لحد ما يخلص.', 'Keep this page open until it finishes.')}</p></div>`;
    else if (IMP.rows.length) {
      const H = headers(), T = TYPES[IMP.type], { ctx, errs, rows, miss } = buildAll();
      const colOpts = sel => `<option value="">${L('— لا يوجد —', '— none —')}</option>` + H.map((h, i) => `<option value="${i}"${String(sel) === String(i) ? ' selected' : ''}>${esc(colName(i))} · ${esc(String(h).slice(0, 40))}</option>`).join('');
      const counts = by(ctx.ops, o => o.c);
      const CN = { txns: L('سند', 'vouchers'), contracts: L('عقد', 'contracts'), units: L('وحدة', 'units'), customers: L('عميل', 'customers'), vendors: L('مورد', 'vendors'), liabs: L('التزام', 'obligations'), leases: L('عقد إيجار', 'leases'), boq: L('بند مقايسة', 'BOQ items'), accounts: L('حساب', 'accounts'), projects: L('مشروع', 'projects'), partners: L('شريك', 'partners'), employees: L('موظف', 'employees'), attm: L('حضور موظف/شهر', 'employee-months') };
      const prevRows = ctx.ops.filter(o => o.c === ({ schedule: 'contracts', shares: 'projects', attendance: 'attm', landpartners: 'txns', payroll: 'employees' }[IMP.type] || IMP.type)).slice(0, 12);
      body = `<div class="card"><div class="bar"><h2 class="grow">${esc(IMP.file)}</h2>${IMP.wb.SheetNames.length > 1 ? `<select style="max-width:220px" data-chg="impSheet">${opt(IMP.wb.SheetNames.map(s => [s, s]), IMP.sheet)}</select>` : ''}<button class="btn sm ghost" data-act="impClear">${L('ملف آخر', 'Another file')}</button></div>
        <div class="fg"><label class="f">${L('صف العناوين', 'Header row')}<select data-chg="impHead">${opt([['-1', L('بدون عناوين', 'No header row')], ...IMP.rows.slice(0, 15).map((r, i) => [String(i), `${i + 1}: ${r.filter(Boolean).slice(0, 4).join(' · ').slice(0, 50)}`])], IMP.noHead ? '-1' : String(IMP.headRow))}</select></label>
        <label class="f">${L('الخلايا الفاضية', 'Empty cells')}<select data-chg="impFill">${opt([['1', L('تُكمَّل من الصف اللي فوقها (Pivot)', 'Fill down from above (pivot)')], ['0', L('تُترك فاضية', 'Leave empty')]], IMP.fill ? '1' : '0')}</select></label>
        ${['txns', 'landpartners'].includes(IMP.type) ? `<label class="f">${L('الحركات النقدية تتسجل على', 'Cash movements go to')}${accSelect('cash', 'impAccK')}</label><label class="f">${L('الشيكات والتحويلات تتسجل على', 'Cheques & transfers go to')}${accSelect('bank', 'impAccK')}</label>` : ''}
        ${CAN.approve && ['txns', 'schedule', 'landpartners'].includes(IMP.type) ? `<label class="f">${L('حالة السجلات', 'Record status')}<select data-chg="impAppr">${opt([['0', L('مسودة للمراجعة', 'Draft for review')], ['1', L('معتمدة (أرصدة تاريخية)', 'Approved (historic balances)')]], IMP.approved ? '1' : '0')}</select></label>` : ''}</div></div>
      <div class="card"><h2>${L('ربط الأعمدة', 'Column mapping')}</h2><p class="sub">${L('النظام خمّن كل عمود؛ غيّر أي اختيار مش مظبوط.', 'The system guessed each column; change any that are wrong.')}</p>
        <div class="fg">${T.fields.map(f => `<label class="f">${L(f.ar, f.en)}${f.req ? ' *' : ''}<select data-chg="impMap" data-k="${f.k}">${colOpts(IMP.map[f.k])}</select></label>`).join('')}</div></div>
      <div class="card"><h2>${L('المعاينة', 'Preview')}</h2>
        ${miss.length ? `<div class="alert">${L('أعمدة مطلوبة لم تُحدد', 'Required columns not set')}: ${miss.map(f => L(f.ar, f.en)).join('، ')}</div>` : `
        <p class="sub">${L('صفوف البيانات', 'Data rows')}: <b class="num">${rows.length}</b> · ${L('سيتم إنشاء / تحديث', 'Will create / update')}: ${Object.entries(counts).map(([c, a]) => `<b class="num">${a.length}</b> ${CN[c] || c}`).join(' · ') || '—'}</p>
        ${prevRows.length ? table(previewCols(IMP.type), prevRows.map(o => previewRow(IMP.type, o, ctx)), '', 'stack') : ''}
        ${errs.length ? `<details style="margin-top:10px"><summary class="bad">${errs.length} ${L('صف به مشكلة (لن يُستورد)', 'rows with problems (skipped)')}</summary>${errs.slice(0, 50).map(([n, m]) => `<div class="alert">${L('صف', 'Row')} ${esc(n)}: ${esc(m)}</div>`).join('')}</details>` : ''}
        <div class="bar" style="margin-top:14px"><span class="grow note">${L('كل استيراد يُحفظ كدفعة ويمكن التراجع عنه.', 'Every import is saved as a batch you can undo.')}</span><button class="btn pri" data-act="impRun" ${ctx.ops.length && CAN.write ? '' : 'disabled'}>${L('استيراد', 'Import')} ${N(ctx.ops.length)} ${L('سجل', 'records')}</button></div>`}</div>`;
    } else body = `<div class="card"><h2>${L('١. اختار نوع البيانات  ٢. ارفع الشيت', '1. Pick the data type  2. Upload the sheet')}</h2>
      <p class="sub">${L('يقبل xlsx و xls و csv، والجداول المحورية (Pivot) زي شيت B77. العناوين بالعربي أو الإنجليزي.', 'Accepts xlsx, xls and csv, including pivot tables like the B77 sheet. Headers in Arabic or English.')}</p>
      <label class="f" style="max-width:420px">${L('ملف Excel', 'Excel file')}<input type="file" accept=".xlsx,.xls,.csv,.xlsm,.txt,.tsv" data-file="imp"></label>
      ${IMP.result ? `<div class="alert g" style="margin-top:12px">${L('تم استيراد', 'Imported')} <b class="num">${IMP.result.done}</b> ${L('سجل', 'records')}${IMP.result.failed ? ` · <span class="bad">${IMP.result.failed} ${L('فشل', 'failed')}</span>` : ''}${IMP.result.errs ? ` · ${IMP.result.errs} ${L('صف تم تخطيه', 'rows skipped')}` : ''}</div>` : ''}</div>`;
    return `<div class="bar"><label class="f" style="max-width:340px;flex:1">${L('نوع البيانات', 'Data type')}<select data-chg="impType" ${IMP.busy ? 'disabled' : ''}>${types}</select></label><span class="grow"></span><button class="btn" data-act="impTpl">${L('تنزيل قالب فاضي', 'Download empty template')}</button></div>${body}
    ${past.length ? `<div class="card"><h2>${L('الاستيرادات السابقة', 'Past imports')}</h2>${table([{ h: L('الوقت', 'Time') }, { h: L('النوع', 'Type') }, { h: L('الملف', 'File') }, { h: L('السجلات', 'Records'), n: 1 }, { h: '' }],
      past.map(b => `<tr>${td(`<span class="num">${esc(fmtT(b.at))}</span>${b.running ? ` <span class="pill warn">${L('لم يكتمل', 'Incomplete')}</span>` : ''}`)}${td(TYPES[b.type] ? L(TYPES[b.type].ar, TYPES[b.type].en) : esc(b.type))}${td(esc(b.file))}${td(M(b.count), 1)}${td(b.undone ? `<span class="pill mut">${L('تم التراجع', 'Undone')}</span>${b.kept > 0 && CAN.owner ? ` <button class="btn sm" data-act="undoImport" data-id="${esc(b.id)}" title="${L('سجلات معتمدة اتسابت في التراجع الأول', 'Approved records kept the first time')}">${L(`كمّل التراجع (${N(b.kept)} معتمد اتساب)`, `Finish undo (${b.kept} kept)`)}</button>` : ''}` : `<button class="btn sm" data-act="undoImport" data-id="${esc(b.id)}" ${CAN.write ? '' : 'disabled'}>${L('تراجع', 'Undo')}</button>`)}</tr>`), '', 'stack')}</div>` : ''}`;
  }
};
function previewCols(t) {
  const c = { txns: [L('التاريخ', 'Date'), L('البند', 'Item'), L('المشروع', 'Project'), L('الطرف', 'Party'), L('داخل', 'In'), L('خارج', 'Out')], schedule: [L('العميل', 'Customer'), L('الوحدة', 'Unit'), L('الأقساط', 'Installments'), L('القيمة', 'Value'), L('المحصّل', 'Collected')],
    units: [L('المشروع', 'Project'), L('الكود', 'Code'), L('المساحة', 'Area'), L('سعر المتر', 'Price/m²'), L('الحالة', 'Status')], customers: [L('الاسم', 'Name'), L('الهاتف', 'Phone'), L('المرحلة', 'Stage')],
    vendors: [L('المورد', 'Vendor'), L('الإجمالي', 'Total'), L('المدفوع', 'Paid'), L('الصافي', 'Net')], certs: [L('التاريخ', 'Date'), L('المشروع', 'Project'), L('المقاول', 'Vendor'), L('البيان', 'Description'), L('قيمة الأعمال', 'Work value')], liabs: [L('الجهة', 'Creditor'), L('النوع', 'Type'), L('الأقساط', 'Installments'), L('الإجمالي', 'Total')],
    leases: [L('المستأجر', 'Tenant'), L('النموذج', 'Model'), L('الإيجار', 'Rent')], boq: [L('البند', 'Item'), L('الكمية', 'Qty'), L('الفئة', 'Rate'), L('الإجمالي', 'Total')], accounts: [L('الحساب', 'Account'), L('النوع', 'Type'), L('الرصيد', 'Opening')], shares: [L('المشروع', 'Project'), L('الشركاء', 'Partners')] }[t];
  return c.map((h, i) => ({ h, n: /\d|Value|Total|Rent|Paid|Net|Opening|In|Out|Area|Collected|Qty|Rate|القيمة|الإجمالي|الإيجار|المدفوع|الصافي|الرصيد|داخل|خارج|المساحة|المحصّل|الكمية|الفئة|سعر/.test(h) && i > 0 }));
}
function previewRow(t, o, ctx) {
  const d = o.data, nm = (c, id) => esc(ctx.ops.find(x => x.c === c && x.id === id)?.data?.name || get(c, id)?.name || id);
  const r = {
    txns: () => [D(d.date), cat(d.cat) + (d.sub ? ` · ${esc(d.sub)}` : ''), esc(d.pid), esc(d.party), d.dir === 'in' ? M(d.amount) : '', d.dir === 'out' ? M(d.amount) : ''],
    schedule: () => [nm('customers', d.cust), esc(ctx.ops.find(x => x.id === d.unit)?.data?.code || get('units', d.unit)?.code || ''), M(d.inst.length), M(d.price), M(sum(d.inst.filter(i => i.s === 'paid'), i => i.a))],
    units: () => [esc(d.pid), esc(d.code), M(d.area), M(d.ppm), lab(UNIT_ST, d.status)], customers: () => [esc(d.name), esc(d.phone), lab(STAGES, d.stage)],
    vendors: () => [esc(d.name), M(d.og), M(d.op), M(d.op - d.og)], certs: () => [D(d.date), esc(d.pid), nm('vendors', d.vendor), esc(d.desc), M(d.gross)], liabs: () => [esc(d.creditor), lab(LIAB_T, d.type), M(d.sched.length), M(sum(d.sched, s => s.p + s.i))],
    leases: () => [esc(d.tenant), lab(LEASE_M, d.model), M(d.rent)], boq: () => [esc(d.item), M(d.qty), M(d.rate), M(d.qty * d.rate)], accounts: () => [esc(d.name), lab(ACC_T, d.type), M(d.opening)],
    shares: () => [esc(o.id), (d.shares || []).map(s => `${nm('partners', s.partner)} ${P(s.pct)}`).join(' · ')]
  }[t]();
  return `<tr>${r.map((v, i) => td(v, previewCols(t)[i]?.n)).join('')}</tr>`;
}
ACT.impType = el => { IMP.type = el.value; Q.impType = el.value;
  if (IMP.wb) { let bestS = IMP.sheet, bestN = -1; IMP.wb.SheetNames.forEach(s => { pickSheet(s); const n = Object.keys(IMP.map).length + (normA(s).includes(normA(TYPES[IMP.type].ar).split(' ')[0]) ? 2 : 0); if (n > bestN) { bestN = n; bestS = s; } }); pickSheet(bestS); }
  render(); };
ACT.impSheet = el => { pickSheet(el.value); render(); };
ACT.impHead = el => { const v = +el.value; IMP.noHead = v < 0; IMP.headRow = Math.max(0, v); autoMap(); render(); };
ACT.impFill = el => { IMP.fill = el.value === '1'; render(); };
ACT.impAppr = el => { IMP.approved = el.value === '1'; render(); };
ACT.impMap = el => { IMP.map[el.dataset.k] = el.value === '' ? null : +el.value; render(); };
ACT.impClear = () => { IMP.wb = null; IMP.rows = []; IMP.result = null; render(); };
ACT.impRun = () => runImport();
ACT.impTpl = () => downloadTemplate(IMP.type);
ACT.goImport = el => {
  if (typeof canImport === 'function' && !canImport()) return toast(L('استيراد الملفات مش من صلاحيتك — اطلبها من المدير', 'Importing files is not in your permissions')); IMP.type = el.dataset.t; Q.impType = el.dataset.t; IMP.result = null; location.hash = 'import'; };
document.addEventListener('change', async e => {
  if (e.target.dataset?.file !== 'imp') return; const f = e.target.files?.[0]; if (!f) return;
  if (f.size > 25 * 1024 * 1024) return toast(L('الملف أكبر من 25 ميجا', 'File is larger than 25 MB'));
  try { IMP.result = null; IMP.batch = null; accDefaults(); await readFile(f); render(); }
  catch (x) { console.error(x); toast(L('تعذر قراءة الملف', 'Could not read the file')); }
});
const impBtn = t => (typeof canImport === 'function' && !canImport()) ? '' : `<button class="btn" data-act="goImport" data-t="${t}">${L('استيراد Excel', 'Import Excel')}</button>`;

/* readable latin code for a project named in Arabic (زويل → ZWYL, مول-الجزيره3 → MWL-ALJZYRH3) */
const TRL = { 'ا': 'A', 'أ': 'A', 'إ': 'E', 'آ': 'A', 'ب': 'B', 'ت': 'T', 'ث': 'TH', 'ج': 'J', 'ح': 'H', 'خ': 'KH', 'د': 'D', 'ذ': 'Z', 'ر': 'R', 'ز': 'Z', 'س': 'S', 'ش': 'SH', 'ص': 'S', 'ض': 'D', 'ط': 'T', 'ظ': 'Z', 'ع': 'A', 'غ': 'GH', 'ف': 'F', 'ق': 'K', 'ك': 'K', 'ل': 'L', 'م': 'M', 'ن': 'N', 'ه': 'H', 'ة': 'H', 'و': 'W', 'ي': 'Y', 'ى': 'A', 'ئ': 'E', 'ؤ': 'O', 'ء': '' };
function projCode(s, ctx) {
  const ar = /[\u0600-\u06FF]/.test(s); let id = ar ? [...s].map(ch => TRL[ch] ?? ch).join('').replace(/\s+/g, '-') : s;
  id = id.replace(/[^\w.\-~:@+]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40); if (ar) id = id.toUpperCase(); id = id || uid('p');
  let k = id, n = 2; while (get('projects', k) && normA(get('projects', k).name) !== normA(s) || ctx.ops.some(o => o.c === 'projects' && o.id === k && normA(o.data.name) !== normA(s))) k = id + '-' + n++;
  return k;
}
