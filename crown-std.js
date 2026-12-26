'use strict';
/* ================= CROWN STANDARDS =================
   Master lists (floors, work items, units of measure, expense sub-items) each tied to an account code,
   mandatory construction detail (floor / work item / vendor type / qty / unit / rate),
   dependent drop-downs on every voucher, validation before save, demo-data purge. */
const FLOORS = ['عام (المبنى كله)', 'الموقع والسور', 'الأساسات', 'البدروم', 'الأرضي', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'الروف', 'الواجهات', 'غير محدد (بيانات قديمة)'];
const FLOOR_U = ['بدروم', 'أرضي', '1', '2', '3', '4', '5', '6', 'روف'];
const WORK = [['جسات واختبار تربة', '120102'], ['رفع مساحي', '120102'], ['حفر', '120102'], ['إحلال وردم', '120102'], ['خرسانة عادية', '120102'], ['قواعد مسلحة', '120102'], ['ميدات وسملات', '120102'], ['أعمدة', '120102'], ['أسقف وبلاطات', '120102'], ['سلالم', '120102'], ['مباني طوب', '120102'], ['عزل', '120102'], ['محارة', '120102'], ['كهرباء', '120102'], ['سباكة', '120102'], ['نجارة وأبواب', '120102'], ['ألوميتال وشبابيك', '120102'], ['حدادة ودرابزين', '120102'], ['دهانات', '120102'], ['رخام وجرانيت', '120102'], ['سيراميك وبورسلين', '120102'], ['جبس بورد', '120102'], ['واجهات', '120102'], ['مصاعد', '120102'], ['مرافق وتوصيلات', '120102'], ['لاندسكيب وسور', '120102'], ['مواد بناء (أسمنت – حديد – طوب – رمل)', '120102'], ['خرسانة جاهزة', '120102'], ['تأجير معدات', '120102'], ['عمالة يومية وعتالة', '120102'], ['غفر وحراسة الموقع', '120102'], ['نظافة ونقل مخلفات', '120102'], ['مصاريف موقع ونثريات', '120102'], ['أعمال مقاول عام (غير مفصلة)', '120102'], ['تشطيبات عامة', '120102'], ['تراخيص ورسوم', '120104'], ['ضرائب ورسوم المشروع', '120104'], ['أتعاب استشاري وإشراف', '120103']];
const UOM = ['م3', 'م2', 'م.ط', 'طن', 'كجم', 'ألف طوبة', 'شيكارة', 'عدد', 'لفة', 'برميل', 'يومية', 'نقلة', 'مقطوعية'];
Object.assign(VEND_T, { consultant: ['استشاري / مكتب هندسي', 'Consultant'], labor: ['عمالة يومية', 'Day labour'], services: ['مورد خدمات / معدات', 'Services / equipment'], gov: ['جهة حكومية', 'Government body'], custody: ['مشرف موقع (عهدة)', 'Site supervisor (custody)'] });
[['120104', 4, 'تراخيص ورسوم المشروعات ✦', 'Permits & project fees'], ['1209', 3, 'حسابات تحت التسوية ✦', 'Suspense accounts'], ['3103', 3, 'إيرادات بيع أراضي ✦', 'Land sales'],
 ['4306', 3, 'مصروفات غير مؤيدة مستندياً (إكراميات / شخصية) ✦', 'Undocumented / personal'], ['4307', 3, 'مصروفات سيارات وانتقالات ✦', 'Vehicles & transport'], ['4308', 3, 'ضيافة ونظافة وأدوات مكتبية ونثريات ✦', 'Hospitality & sundry'], ['4309', 3, 'خسائر إلغاء وإعادة شراء وحدات ✦', 'Unit buy-back losses']]
  .forEach(r => { if (!COA.some(x => x[0] === r[0])) COA.push(r); });
COA.sort((a, b) => a[0].localeCompare(b[0]));
/* sub-items per main item: [label, account code, direction or ''] — the list IS the drop-down */
const SUBS = {
  admin: [['رواتب الإدارة', '4301'], ['حوافز ومكافآت', '4301'], ['تأمينات اجتماعية', '4301'], ['رواتب الشركاء المديرين', '4301'], ['إيجار المقر', '4302'], ['كهرباء ومياه', '4302'], ['تليفونات وإنترنت', '4302'], ['خدمات المبنى والأمن', '4302'], ['أدوات مكتبية ومطبوعات', '4308'], ['ضيافة وبوفيه', '4308'], ['نظافة', '4308'], ['صيانة المقر والأجهزة', '4308'], ['نثريات', '4308'], ['سيارات ووقود وانتقالات', '4307'], ['أتعاب مهنية وقانونية', '4303'], ['رسوم حكومية واشتراكات', '4303'], ['مصروفات تأسيس', '4303'], ['ضرائب ورسوم', '4303'], ['أجهزة وأثاث (أصل ثابت)', '1103'], ['سلفة / عهدة موظف', '1206'], ['إكراميات / مصروف غير مؤيد', '4306']],
  salesExp: [['إعلانات رقمية وسوشيال', '4202'], ['بوابات عقارية', '4202'], ['تصميم وتصوير ومحتوى', '4202'], ['معارض وإعلانات خارجية', '4202'], ['هدايا ترشيح العملاء', '4202'], ['CRM واشتراكات', '4202'], ['مرتبات فريق المبيعات', '4301'], ['مصروفات بيعية أخرى', '4202']],
  commission: [['عمولة مبيعات للعاملين', '4201', 'out'], ['عمولة شركة تسويق / بروكر', '4201', 'out'], ['عمولة مكتسبة من المشروعات', '3301', 'in']],
  land: [['ثمن قطعة الأرض', '120101', 'out'], ['أوفر (علاوة شراء)', '120101', 'out'], ['أقساط أرض', '120101', 'out'], ['عمولة شراء الأرض', '120101', 'out'], ['أتعاب محاماة', '120101', 'out'], ['ضرائب ورسوم الأرض', '120101', 'out'], ['مصروفات الأرض', '120101', 'out'], ['بيع أرض', '3103', 'in']],
  loan: [['استلام قيمة القرض', '2206', 'in'], ['قسط قرض (أصل)', '2206', 'out'], ['تمويل من ممول (استلام)', '2206', 'in'], ['رد تمويل ممول', '2206', 'out'], ['فوائد', '4304', 'out'], ['مصروفات بنكية وإدارية', '4304', 'out'], ['غرامة تأخير', '4304', 'out']],
  partners: [['إيداع / مساهمة شريك', '2102', 'in'], ['مسحوبات شريك', '2102', 'out']],
  sales: [['مقدم حجز', '2202', 'in'], ['دفعة تعاقد', '2202', 'in'], ['قسط', '2202', 'in'], ['دفعة استلام', '2202', 'in'], ['غرامة تأخير', '3203', 'in'], ['رد قيمة وحدة', '2202', 'out'], ['رد أوفر لعميل', '4309', 'out']],
  rent: [['إيجار', '3201', 'in'], ['خدمات وصيانة', '3202', 'in'], ['تأمين إيجار', '2203', 'in'], ['تشغيل وصيانة المول', '4102', 'out']],
  tax: [['ضريبة القيمة المضافة', '2204'], ['ضريبة خصم وإضافة', '2204'], ['ضريبة عقارية', '4303']],
  interco: [['تمويل داخلي بين المشروعات', '1208']],
  deposit: [['تأمين / وديعة', '2203']],
  other: [['إيرادات متنوعة', '3203', 'in'], ['فوائد بنكية دائنة', '3203', 'in'], ['مبلغ تحت التسوية', '1209']],
  construction: WORK
};
const $n = (f, n) => f.querySelector(`[name="${n}"]`);
const nS = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[_\-()/]+/g, ' ').replace(/\s+/g, ' ').trim();
function subCoa(t) {
  const hit = (SUBS[t.cat] || []).find(s => nS(s[0]) === nS(t.sub)); if (hit) return hit[1];
  const s = nS(t.sub);
  if (t.cat === 'construction') return /ترخيص|تراخيص|ضرائب/.test(s) ? '120104' : /استشار|اشراف/.test(s) ? '120103' : '';
  if (t.cat === 'admin') return /اكرامي|شخصي/.test(s) ? '4306' : /سياره|انتقال|بنزين/.test(s) ? '4307' : /بوفيه|ضيافه|نظافه|نثري|مكتبي/.test(s) ? '4308' : /اجهزه|اثاث/.test(s) ? '1103' : /اتعاب|محام|تاسيس/.test(s) ? '4303' : '';
  if (t.cat === 'land' && t.dir === 'in') return '3103';
  if (t.cat === 'loan') return /فوائد|غرامه|مصروفات/.test(s) ? '4304' : '2206';
  return '';
}
/* ---------- raw materials: one drop-down list everywhere a construction expense is recorded ---------- */
const MATS0 = [['حديد تسليح', 'طن'], ['أسمنت بورتلاندي', 'شيكارة'], ['أسمنت مقاوم', 'شيكارة'], ['أسمنت أبيض', 'شيكارة'], ['رمل', 'م3'], ['زلط', 'م3'], ['سن', 'م3'], ['خرسانة جاهزة', 'م3'],
  ['طوب أحمر', 'ألف طوبة'], ['طوب طفلي', 'ألف طوبة'], ['طوب أسمنتي', 'ألف طوبة'], ['بلوك خرساني', 'عدد'], ['خشب شدات', 'م3'], ['بلاط', 'م2'], ['سيراميك', 'م2'], ['بورسلين', 'م2'], ['رخام', 'م2'], ['جرانيت', 'م2'],
  ['جبس', 'شيكارة'], ['معجون ودهانات', 'برميل'], ['مواسير صرف', 'م.ط'], ['مواسير تغذية', 'م.ط'], ['كابلات وأسلاك', 'لفة'], ['عوازل رولات', 'لفة'], ['عوازل سائلة', 'برميل'], ['ألومنيوم', 'م2'], ['زجاج', 'م2'], ['حديد مشغولات', 'كجم']];
const matList = () => [...MATS0, ...((S.settings?.materials?.items) || [])];
const matFld = v => `${fld('mat', L('الخامة / المادة', 'Material'), opt([['', L('— مش خامات / بدون —', '— none —')], ...matList().map(([n, u]) => [n, u ? `${n} (${u})` : n])], v) + `<option value="__new">${L('+ إضافة خامة جديدة…', '+ Add a new material…')}</option>`, 'select')}<label class="f" data-matnew hidden>${L('وحدة الخامة الجديدة', 'Unit of the new material')}<select name="matU">${plain(UOM)}</select></label><label class="f" data-matnew hidden>${L('اسم الخامة الجديدة (اكتبه واضغط Enter)', 'New material name (type and press Enter)')}<input name="matNew"></label>`;
async function addMaterial(name, u) {
  name = String(name || '').trim(); if (!name) return false;
  if (matList().some(([n]) => n === name)) return true;
  const items = [...((S.settings?.materials?.items) || []), [name, u || '']];
  return save('settings', 'materials', { items }, 'materials');
}
document.addEventListener('change', async e => {
  const t = e.target, f = t.closest?.('form'); if (!f) return;
  if (t.name === 'mat') {
    f.querySelectorAll('[data-matnew]').forEach(x => { x.hidden = t.value !== '__new'; });
    if (t.value === '__new') { f.querySelector('[name=matNew]')?.focus(); return; }
    const m = matList().find(([n]) => n === t.value), u = f.querySelector('[name=uom]');
    if (m && m[1] && u && (!u.options || [...u.options].some(o => o.value === m[1]))) u.value = m[1];
  }
  if (t.name === 'matNew' && t.value.trim()) {
    const name = t.value.trim(), unit = f.querySelector('[name=matU]')?.value || '';
    if (!(await addMaterial(name, unit))) return;
    const sel = f.querySelector('[name=mat]'); if (sel) { const o = document.createElement('option'); o.value = name; o.textContent = unit ? `${name} (${unit})` : name; sel.insertBefore(o, sel.querySelector('[value=__new]')); sel.value = name; }
    f.querySelectorAll('[data-matnew]').forEach(x => { x.hidden = true; }); t.value = '';
    const u = f.querySelector('[name=uom]'); if (u && unit) u.value = unit;
    toast(L(`اتضافت «${name}» لقائمة الخامات ✓`, `«${name}» added ✓`));
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.name === 'matNew') { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); } });
const subOpts = (catK, dir, v) => opt([['', '— اختر —'], ...(SUBS[catK] || []).filter(s => !s[2] || !dir || s[2] === dir).map(s => [s[0], s[0]])], v);
const plain = a => opt([['', '— اختر —'], ...a.map(x => [x, x])]);
const vendOpts2 = v => opt([['', '— اختر المقاول / المورد —'], ...list('vendors').sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(x => [x.id, `${x.name} — ${lab(VEND_T, x.type)}`])], v);
const projOpts2 = v => opt([['', '— اختر المشروع —']], '') + projOpts(v);
function check(o, rules) { for (const [bad, msg] of rules) if (bad) { toast(msg); return false; } return true; }
const baseRules = o => [[!o.pid, L('المشروع / مركز التكلفة مطلوب', 'Project is required')], [!o.date, L('التاريخ مطلوب', 'Date required')], [o.date > TODAY, L('لا يُسمح بتاريخ مستقبلي', 'Future dates are not allowed')], [!(+o.amount > 0), L('المبلغ لازم يكون أكبر من صفر', 'Amount must be above zero')], [!o.acc, L('اختر الخزينة / البنك', 'Choose the cash box or bank')], [o.doc && list('txns').some(t => t.doc === String(o.doc).trim()), L('رقم المستند مسجل قبل كده', 'This document number already exists')]];
const consFields = (o = {}) => `${fld('stage', L('الدور / المرحلة', 'Floor / stage'), plain(FLOORS).replace(`value="${esc(o.stage || '')}"`, `value="${esc(o.stage || '')}" selected`), 'select')}${fld('sub', L('بند الأعمال', 'Work item'), subOpts('construction', '', o.sub), 'select')}
  ${fld('qty', L('الكمية', 'Quantity'), o.qty || '', 'number')}${matFld()}${fld('uom', L('وحدة القياس', 'Unit of measure'), plain(UOM), 'select')}${fld('rate', L('سعر الوحدة', 'Unit price'), o.rate || '', 'number')}`;
const consRules = o => [[!o.stage, L('حدد الدور / المرحلة', 'Choose the floor / stage')], [!o.sub, L('حدد بند الأعمال', 'Choose the work item')], [+o.qty > 0 && !o.uom, L('حدد وحدة القياس', 'Choose the unit of measure')], [+o.qty < 0 || +o.rate < 0, L('قيمة سالبة غير مسموحة', 'Negative values are not allowed')]];

/* ---------- pay an approved certificate / supplier invoice: the vendor payment voucher, filled in ---------- */
// what has been paid against one certificate: vouchers / cheques linked to it, plus (for older payments) unlinked
// payments to the same vendor on the same project dated on or after it. Pending vouchers count too, so nothing is paid twice.
/* Payments to a contractor are matched to his certificates per project, oldest certificate first (FIFO):
   1) a payment made from the certificate itself (t.cert) goes to that certificate first;
   2) every other payment on the same vendor + project fills the oldest unpaid certificate, never more than its net;
   3) whatever is left after all certificates are covered is an advance / on-account balance (allocNo).
   One payment can be split over several certificates (row.part). Results are cached for one render. */
let _ca = null;
function certAlloc(vendor) {
  if (!_ca) { _ca = new Map(); queueMicrotask(() => { _ca = null; }); }
  if (_ca.has(vendor)) return _ca.get(vendor);
  const live = t => t.st !== 'rejected' && t.st !== 'cancelled' && t.status !== 'bounced' && t.status !== 'cancelled';
  const pays = [...list('txns').map(t => ({ ...t, src: 'txns' })).filter(t => t.dir === 'out' && t.vendor === vendor && live(t)),
    ...list('cheques').map(q => ({ ...q, src: 'cheques', chq: q.no, date: q.date || q.due })).filter(q => q.dir === 'out' && q.vendor === vendor && live(q) && q.status !== 'cashed')]
    .filter(t => t.rel !== 'ret');
  if (typeof vpExtra === 'function') { const seen = new Set(pays.map(t => t.src + '|' + t.id)); pays.push(...vpExtra(vendor).filter(t => !seen.has(t.src + '|' + t.id) && live(t) && t.rel !== 'ret' && !(t.src === 'cheques' && t.status === 'cashed'))); }   // payments from boxes this user can't open
  pays.sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')));
  const certs = list('certs').map(c => ({ ...c })).filter(c => c.vendor === vendor && c.st === 'approved' && (c.kind !== 'po' || c.stage === 'inv'))
    .sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')) || String(x.doc || '').localeCompare(String(y.doc || ''), 'en', { numeric: true }));
  const R = { byCert: {}, left: {} }, room = {};
  certs.forEach(c => { R.byCert[c.id] = []; room[c.id] = +c.net || 0; });
  const r2 = n => Math.round(n * 100) / 100;
  const give = (t, c, max) => { const part = r2(Math.min(max, room[c.id])); if (part <= 0.004) return 0; room[c.id] = r2(room[c.id] - part); R.byCert[c.id].push({ ...t, part }); return part; };
  const rest = {};
  pays.forEach(t => { let a = +t.amount || 0; if (t.cert && room[t.cert] != null) a = r2(a - give(t, certs.find(c => c.id === t.cert), a)); rest[t.id] = a; });
  pays.forEach(t => {
    let a = rest[t.id]; if (a <= 0.004) return;
    if (!t.onacc) for (const c of certs) { if (a <= 0.004) break; if (c.pid === t.pid) a = r2(a - give(t, c, a)); }
    if (a > 0.004) R.left[t.id] = { t, amt: a, hasCerts: !!t.onacc || certs.some(c => c.pid === t.pid) };
  });
  _ca.set(vendor, R); return R;
}
function certPaid(c) {
  const rows = certAlloc(c.vendor).byCert[c.id] || [];
  const paid = sum(rows, t => t.part), pend = sum(rows.filter(t => t.st && !posted(t)), t => t.part);
  return { paid, pend, rest: Math.max(0, Math.round(((+c.net || 0) - paid) * 100) / 100), rows };
}
ACT.payCert = el => {
  const c = get('certs', el.dataset.id); if (!c) return;
  const cp = certPaid(c);
  if (cp.rest <= 0) return toast(L('المستخلص ده اتصرف بالكامل', 'This certificate is fully paid'));
  ACT.payVendor();
  const f = document.querySelector('#dlg #mf'); if (!f) return;
  f.querySelector('.fg')?.insertAdjacentHTML('afterbegin', `<input type="hidden" name="cert" value="${esc(c.id)}"><div class="wide calc"><div><span>${L('صافي المستخلص', 'Certificate net')}</span><b class="num">${N(c.net)}</b></div><div><span>${L('اتصرف منه', 'Paid so far')}</span><b class="num">${N(cp.paid)}</b>${cp.pend ? `<span class="note">${L('منهم بانتظار الاعتماد', 'of which pending')} ${N(cp.pend)}</span>` : ''}</div><div><span>${L('الباقي', 'Remaining')}</span><b class="num">${N(cp.rest)}</b></div></div>`);
  const set = (n, v) => { const x = $n(f, n); if (!x || v == null || v === '') return; if (x.tagName === 'SELECT' && ![...x.options].some(o => o.value === String(v))) return; x.value = v; };
  // a value the drop-down doesn't list (imported / older certificates) is added to it, so nothing has to be re-entered
  const force = (n, v) => { const x = $n(f, n); if (!x || v == null || v === '') return; if (x.tagName === 'SELECT' && ![...x.options].some(o => o.value === String(v))) x.add(new Option(String(v), String(v))); x.value = v; x.dispatchEvent(new Event('change', { bubbles: true })); };
  const flo = c.floor || (c.kind !== 'po' && c.stage && !['po', 'gr', 'inv'].includes(c.stage) ? c.stage : '');
  force('vendor', c.vendor); force('pid', c.pid); force('stage', flo || 'غير محدد (بيانات قديمة)'); force('sub', c.cat || c.sub); set('mat', c.mat); force('uom', c.uom || c.unit);
  set('amount', cp.rest); set('doc', c.doc);
  set('note', `${c.kind === 'po' ? L('سداد فاتورة مورد رقم ', 'Supplier invoice no. ') : L('صرف مستخلص رقم ', 'Certificate no. ')}${c.doc || ''} — ${get('vendors', c.vendor)?.name || ''}${c.desc ? ' — ' + c.desc : ''}`);
  // confirm before paying
  const ok = f.querySelector('[data-ok]'), orig = ok?.onclick; if (!ok || !orig) return;
  ok.onclick = async e => {
    const o = readForm(f), acc = get('accounts', o.acc), amt = +o.amount || 0;
    const row = (k, v) => v ? `<tr><td style="padding:2px 8px;color:var(--muted)">${k}</td><td style="padding:2px 8px"><b>${esc(String(v))}</b></td></tr>` : '';
    const msg = `<b>${L('تأكيد صرف المستخلص', 'Confirm certificate payment')}</b><table style="margin:8px 0;font-size:13px">${row(L('المقاول / المورد', 'Vendor'), get('vendors', o.vendor)?.name)}${row(L('رقم المستخلص', 'Certificate'), o.doc || c.doc)}${row(L('المشروع', 'Project'), o.pid)}${row(L('الدور / المرحلة', 'Floor'), o.stage)}${row(L('بند الأعمال', 'Work item'), o.sub)}${row(L('الأعمال', 'Work'), c.desc)}${row(L('المبلغ', 'Amount'), N(amt))}${row(L('من', 'From'), acc?.name || o.acc)}${row(L('الطريقة', 'Method'), METHODS[o.method] ? L(...METHODS[o.method]) : o.method)}${o.method === 'cheque' ? row(L('رقم الشيك', 'Cheque no.'), o.chq) : ''}</table>${amt > cp.rest + 0.5 ? `<span class="bad">${L(`⚠ المبلغ أكبر من الباقي على المستخلص (${N(cp.rest)}) `, 'More than the remaining amount')}</span>` : amt < cp.rest - 0.5 ? `<span class="note">${L(`هيفضل على المستخلص ${N(cp.rest - amt)}`, `${N(cp.rest - amt)} will remain`)}</span>` : ''}`;
    if (amt > cp.rest + 0.5) return toast(L(`مينفعش — الباقي على المستخلص ${N(cp.rest)} بس، والمبلغ ${N(amt)}. لو دي دفعة مقدمة للمقاول اعملها من «سند صرف لمقاول» من غير المستخلص.`, `Only ${N(cp.rest)} left on this certificate`), 'bad');
    if (!(await askYesNo(msg, L('أيوه، اصرف', 'Yes, pay'), L('لأ، ارجع', 'No')))) return;
    return orig.call(ok, e);
  };
};
/* ---------- retention (ضمان أعمال) held from contractors and released after final handover ---------- */
function retRows() {
  const live = t => t.st !== 'rejected' && t.st !== 'cancelled' && t.status !== 'cancelled' && t.status !== 'bounced';
  const m = {};
  list('certs').filter(c => c.st === 'approved' && +c.retA > 0).forEach(c => { const k = c.vendor + '|' + c.pid; (m[k] = m[k] || { vendor: c.vendor, pid: c.pid, held: 0, rel: 0, pend: 0, last: '' }).held += +c.retA; if ((c.date || '') > m[k].last) m[k].last = c.date || ''; });
  [...list('txns').filter(t => t.dir === 'out'), ...list('cheques').filter(q => q.dir === 'out' && q.status !== 'cashed')].filter(t => t.rel === 'ret' && live(t)).forEach(t => {
    const k = t.vendor + '|' + t.pid; if (!m[k]) return; m[k].rel += +t.amount || 0; if (t.st && !posted(t)) m[k].pend += +t.amount || 0; });
  return Object.values(m).map(r => ({ ...r, rest: Math.max(0, Math.round((r.held - r.rel) * 100) / 100) })).filter(r => !window.ACLF || coOK('projects', S.projects?.[r.pid] || { sector: 'res' }));
}
ACT.payRet = el => {
  const r = retRows().find(x => x.vendor === el.dataset.v && x.pid === el.dataset.p); if (!r) return;
  if (r.rest <= 0) return toast(L('المحتجز ده اترد بالكامل', 'This retention is fully released'));
  ACT.payVendor();
  const f = document.querySelector('#dlg #mf'); if (!f) return;
  f.querySelector('.fg')?.insertAdjacentHTML('afterbegin', `<input type="hidden" name="rel" value="ret"><div class="wide calc"><div><span>${L('المحتجز (ضمان أعمال)', 'Retention held')}</span><b class="num">${N(r.held)}</b></div><div><span>${L('اترد منه', 'Released')}</span><b class="num">${N(r.rel)}</b>${r.pend ? `<span class="note">${L('منهم بانتظار الاعتماد', 'of which pending')} ${N(r.pend)}</span>` : ''}</div><div><span>${L('الباقي للرد', 'Left to release')}</span><b class="num">${N(r.rest)}</b></div></div>
    <p class="note wide">${L('رد المحتجز بيتعمل بعد الاستلام النهائي ومرور فترة الضمان. لو فيه عيوب صلحتها على حساب المقاول، صرف المبلغ ناقص تكلفتها.', 'Release after final handover and the warranty period. If you repaired defects at the contractor’s cost, pay less.')}</p>`);
  const set = (n, v) => { const x = $n(f, n); if (!x || v == null || v === '') return; if (x.tagName === 'SELECT' && ![...x.options].some(o => o.value === String(v))) return; x.value = v; };
  const c0 = list('certs').find(c => c.vendor === r.vendor && c.pid === r.pid && c.st === 'approved');
  set('vendor', r.vendor); set('pid', r.pid); set('stage', 'عام (المبنى كله)'); set('sub', c0?.cat); set('amount', r.rest);
  set('note', `${L('رد تأمين أعمال محجوز (ضمان) — ', 'Retention release — ')}${get('vendors', r.vendor)?.name || ''} — ${r.pid}`);
};
/* ---------- vendor payment (construction) — one payment can be split over several projects ---------- */
const pvLine = i => `<tr data-l="${i}"><td><select name="pp${i}">${projOpts2()}</select></td><td><select name="pf${i}">${plain(FLOORS)}</select></td><td><select name="ps${i}">${subOpts('construction')}</select></td><td><input name="pa${i}" type="number" step="0.01" style="width:120px"></td><td><input name="pd${i}" placeholder="${L('مستخلص / فاتورة', 'Cert / invoice')}" style="width:110px"></td><td><button type="button" class="btn sm ghost" data-del="${i}">✕</button></td></tr>`;
ACT.payVendor = () => modal(L('سند صرف لمقاول / مورد', 'Vendor payment voucher'), `<div class="fg">
  ${fld('vendor', L('المقاول / المورد (النوع يظهر جنب الاسم)', 'Vendor (type shown)'), vendOpts2(), 'select', 'wide')}
  <label class="f wide" style="flex-direction:row;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" name="multi" style="width:auto"> <b>${L('الدفعة دي لأعمال في أكتر من مشروع — وزّعها', 'This payment covers several projects — split it')}</b></label>
  <div class="pv-multi wide" style="display:none"><div style="overflow:auto"><table class="tbl"><thead><tr><th>${L('المشروع', 'Project')}</th><th>${L('الدور / المرحلة', 'Floor / stage')}</th><th>${L('بند الأعمال', 'Work item')}</th><th>${L('المبلغ', 'Amount')}</th><th>${L('مستخلص / فاتورة', 'Cert / invoice')}</th><th></th></tr></thead><tbody id="pvT"></tbody></table></div>
    <div class="bar"><button type="button" class="btn sm ghost" data-add>${L('+ مشروع', '+ Project')}</button><span class="grow"></span><b id="pvTot"></b></div></div>
  ${fld('pid', L('المشروع', 'Project'), projOpts2(), 'select')}${consFields()}
  ${fld('amount', L('المبلغ المصروف (قيمة الشيك / التحويل كله)', 'Amount paid (whole cheque / transfer)'), '', 'number')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('acc', L('من خزينة / بنك', 'From cash box / bank'), opt([['', '— اختر —']]) + accOpts(), 'select')}
  ${fld('method', L('الطريقة', 'Method'), optMap(METHODS, 'cash'), 'select')}${fld('chq', L('رقم الشيك (لو شيك)', 'Cheque no.'), '')}${fld('due', L('استحقاق الشيك', 'Cheque due'), TODAY, 'date')}
  ${snFld('out')}${fld('doc', L('رقم الفاتورة / المستخلص / الإيصال', 'Invoice / certificate / receipt no.') + L(' — اختياري', ' — optional'), '')}${fld('note', L('البيان التفصيلي', 'Description'), '', 'textarea')}</div><p class="note">${L('لو كتبت الكمية وسعر الوحدة، المبلغ بيتحسب لوحده.', 'Enter quantity and unit price and the amount is calculated.')}</p>`,
  `<button class="btn pri" data-ok>${L('صرف', 'Pay')}</button>`, f => {
    const tb = f.querySelector('#pvT'); let n = 0;
    const add = () => tb.insertAdjacentHTML('beforeend', pvLine(n++));
    const lines = () => [...tb.querySelectorAll('tr')].map(tr => { const i = tr.dataset.l, g = k => f.querySelector(`[name=${k}${i}]`)?.value || ''; return { pid: g('pp'), stage: g('pf'), sub: g('ps'), amount: +g('pa') || 0, doc: g('pd').trim() }; }).filter(l => l.amount);
    const multi = () => f.querySelector('[name=multi]').checked;
    const upd = () => { if (!multi()) return; const t = sum(lines(), l => l.amount), a = +$n(f, 'amount').value || 0; f.querySelector('#pvTot').innerHTML = `${L('الموزّع', 'Split')} ${N(t)} / ${N(a)}${a && Math.abs(t - a) > 0.5 ? ` <span class="bad">${L('الفرق', 'diff')} ${N(a - t)}</span>` : ' ✓'}`; };
    const ONE = ['pid', 'stage', 'sub', 'mat', 'qty', 'uom', 'rate'];
    f.querySelector('[name=multi]').onchange = () => { const m = multi(); f.querySelector('.pv-multi').style.display = m ? '' : 'none'; ONE.forEach(k => { const x = $n(f, k)?.closest('.f, label'); if (x) x.style.display = m ? 'none' : ''; }); if (m && !tb.children.length) { add(); add(); } upd(); };
    f.querySelector('[data-add]').onclick = () => { add(); upd(); };
    tb.addEventListener('click', e => { const d = e.target.closest('[data-del]'); if (d) { d.closest('tr').remove(); upd(); } });
    f.addEventListener('input', e => { if (e.target.name === 'qty' || e.target.name === 'rate') { const o = readForm(f); if (o.qty > 0 && o.rate > 0) $n(f, 'amount').value = Math.round(o.qty * o.rate * 100) / 100; } upd(); });
    f.querySelector('[data-ok]').onclick = async e => {
      const o = readForm(f), M_ = multi(), L_ = M_ ? lines() : [];
      if (M_) {
        if (!check(o, [[!o.vendor, L('اختر المقاول / المورد', 'Choose the vendor')], [!(+o.amount > 0), L('المبلغ مطلوب', 'Amount required')], [!o.acc, L('اختار الخزينة / البنك', 'Choose the account')], [o.date > TODAY, L('لا يُسمح بتاريخ مستقبلي', 'Future dates are not allowed')], [L_.length < 2, L('ضيف مشروعين على الأقل', 'Add at least two projects')], [L_.some(l => !l.pid || !l.stage || !l.sub), L('كل سطر لازم له مشروع ودور وبند', 'Every line needs a project, floor and item')], [Math.abs(sum(L_, l => l.amount) - +o.amount) > 0.5, L(`مجموع التوزيع (${N(sum(L_, l => l.amount))}) لازم يساوي المبلغ (${N(o.amount)})`, 'Split total must equal the amount')], [o.method === 'cheque' && !o.chq, L('رقم الشيك مطلوب', 'Cheque number required')], [!String(o.note || '').trim(), L('اكتب البيان', 'Write the description')]])) return;
      } else if (!check(o, [[!o.vendor, L('اختر المقاول / المورد', 'Choose the vendor')], ...baseRules(o), ...consRules(o), [o.method === 'cheque' && !o.chq, L('رقم الشيك مطلوب', 'Cheque number required')], [!String(o.note || '').trim(), L('اكتب البيان', 'Write the description')]])) return;
      const party = get('vendors', o.vendor)?.name, d = { cert: o.cert || '', rel: o.rel || '', pid: o.pid, stage: o.stage, sub: o.sub, mat: o.mat === '__new' ? '' : o.mat || '', qty: o.qty || 0, uom: o.uom || '', rate: o.rate || 0, vendor: o.vendor, party, acc: o.acc, doc: String(o.doc).trim(), note: o.note, coa: subCoa({ cat: 'construction', sub: o.sub }) || '' };
      e.target.disabled = true;
      if (M_) {
        const split = L_.map(l => ({ pid: l.pid, stage: l.stage, sub: l.sub, amount: l.amount, doc: l.doc })), base = { vendor: o.vendor, party, acc: o.acc, doc: String(o.doc).trim(), note: o.note, rel: o.rel || '' };
        if (o.method === 'cheque') await save('cheques', uid('q'), { ...base, pid: split[0].pid, stage: split[0].stage, sub: split[0].sub, split, dir: 'out', no: o.chq, due: o.due, amount: +o.amount, status: 'issued' });
        else { const grp = uid('g'); let first = null, k = 0; S.__bulk = 1; try { for (const l of split) { const tid = uid('t'); const ok = await save('txns', tid, { ...base, ...(first ? { att: first.att || [], ...(first.noAtt ? { noAtt: first.noAtt } : {}) } : {}), pid: l.pid, stage: l.stage, sub: l.sub, coa: subCoa({ cat: 'construction', sub: l.sub }) || '', doc: l.doc || base.doc, date: o.date, dir: 'out', cat: 'construction', amount: l.amount, method: o.method, st: 'draft', grp, note: `${o.note} — ${L(`جزء من دفعة ${N(o.amount)} على ${split.length} مشروعات`, `part of ${N(o.amount)} over ${split.length} projects`)}` }, first ? 'split' : undefined); if (!ok) { if (!first) { e.target.disabled = false; return; } break; } if (!first) first = S.txns[tid] || {}; k++; } } finally { delete S.__bulk; } if (k < split.length) return toast(L(`اتسجل ${k} من ${split.length} بس — راجع السندات`, `Only ${k} of ${split.length} saved`), 'bad'); }
        toast(L(`اتسجلت على ${split.length} مشروعات ✓`, `Recorded on ${split.length} projects ✓`));
      } else if (o.method === 'cheque') await save('cheques', uid('q'), { ...d, dir: 'out', no: o.chq, due: o.due, amount: o.amount, status: 'issued' });
      else await save('txns', uid('t'), { ...d, date: o.date, dir: 'out', cat: 'construction', amount: o.amount, method: o.method, st: 'draft' });
      dlg().close();
    };
  });

/* ---------- contractor certificate & PO: add floor / work item / unit ---------- */
const _newCert = ACT.newCert, _newPO = ACT.newPO;
function addConsToDialog(kind) {
  const f = document.querySelector('#dlg #mf'); if (!f) return;
  const fg = f.querySelector('.fg');
  fg.insertAdjacentHTML('afterbegin', `${fld('stage', L('الدور / المرحلة', 'Floor / stage'), plain(FLOORS), 'select')}${fld('cat', L('بند الأعمال', 'Work item'), subOpts('construction'), 'select')}${matFld()}${fld('uom', L('وحدة القياس', 'Unit of measure'), plain(UOM), 'select')}`);
  const v = f.querySelector('[name=vendor]'); if (v) v.innerHTML = vendOpts2();
  const p = f.querySelector('[name=pid]'); if (p) p.innerHTML = projOpts2();
  const ok = f.querySelector('[data-ok]'), orig = ok.onclick;
  ok.onclick = async e => {
    const o = readForm(f);
    if (!check(o, [[!o.vendor, L('اختر المقاول / المورد', 'Choose the vendor')], [!o.pid, L('المشروع مطلوب', 'Project required')], [!o.stage, L('حدد الدور / المرحلة', 'Choose the floor / stage')], [!o.cat, L('حدد بند الأعمال', 'Choose the work item')], [!o.uom, L('حدد وحدة القياس', 'Choose the unit of measure')], [!(o.qty > 0) || !(o.rate > 0), L('الكمية وسعر الوحدة مطلوبين', 'Quantity and unit price required')], [o.date && o.date > TODAY, L('لا يُسمح بتاريخ مستقبلي', 'Future dates are not allowed')], [list('certs').some(c => c.doc === String(o.doc || '').trim()), L('رقم المستند مسجل قبل كده', 'Document number already exists')]])) return;
    const before = new Set(Object.keys(S.certs));
    await orig(e);
    const id = Object.keys(S.certs).find(k => !before.has(k));
    if (id) { const { id: _i, by: _b, at: _a, ...d } = get('certs', id); await save('certs', id, { ...d, stage: kind === 'po' ? d.stage : o.stage, floor: o.stage, cat: o.cat, uom: o.uom, mat: o.mat === '__new' ? '' : o.mat || '' }, 'detail'); }
  };
}
ACT.newCert = el => { _newCert(el); addConsToDialog('cert'); };
ACT.newPO = el => { _newPO(el); addConsToDialog('po'); };

/* ---------- general receipt / payment voucher with dependent sub-items ---------- */
ACT.newTx = el => {
  const dir = el.dataset.d, cats = Object.keys(CATS).filter(k => (SUBS[k] || []).some(s => !s[2] || s[2] === dir));
  modal(dir === 'in' ? L('سند قبض', 'Receipt voucher') : L('سند صرف', 'Payment voucher'), `<div class="fg">
    ${fld('cat', L('البند الرئيسي', 'Main item'), opt([['', '— اختر —'], ...cats.map(k => [k, cat(k)])]), 'select')}${fld('sub', L('البند الفرعي', 'Sub-item'), subOpts('', dir), 'select')}
    <span id="xtra" style="display:contents"></span>
    ${fld('pid', L('المشروع / مركز التكلفة', 'Project / cost centre'), projOpts2(), 'select')}${fld('amount', L('المبلغ', 'Amount'), '', 'number')}
    ${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('acc', L('الخزينة / البنك', 'Cash box / bank'), opt([['', '— اختر —']]) + accOpts(), 'select')}${fld('method', L('الطريقة', 'Method'), optMap(METHODS, 'cash'), 'select')}
    ${fld('party', L('الطرف (المستفيد / الدافع)', 'Party'), '', 'text', 'req')}${snFld(dir)}${fld('doc', L('رقم المستند (فاتورة / إيصال / مستخلص)', 'Document no.') + L(' — اختياري', ' — optional'), '')}
    ${fld('note', L('البيان التفصيلي', 'Description'), '', 'textarea')}</div>
    <p class="note" id="coaHint"></p>`,
    `<button class="btn pri" data-ok>${L('حفظ كمسودة', 'Save as draft')}</button>`, f => {
      const x = f.querySelector('#xtra'), hint = () => { const o = readForm(f); const c = o.sub ? subCoa({ cat: o.cat, sub: o.sub, dir }) : ''; f.querySelector('#coaHint').textContent = c ? `${L('الحساب في الشجرة', 'Ledger account')}: ${c} — ${coaName(c)}` : ''; };
      $n(f, 'cat').onchange = () => {
        const k = $n(f, 'cat').value; $n(f, 'sub').innerHTML = subOpts(k, dir);
        x.innerHTML = k === 'construction' ? `${fld('vendor', L('المقاول / المورد', 'Vendor'), vendOpts2(), 'select')}${fld('stage', L('الدور / المرحلة', 'Floor / stage'), plain(FLOORS), 'select')}${fld('qty', L('الكمية', 'Quantity'), '', 'number')}${matFld()}${fld('uom', L('وحدة القياس', 'Unit'), plain(UOM), 'select')}${fld('rate', L('سعر الوحدة', 'Unit price'), '', 'number')}`
          : k === 'partners' ? fld('partner', L('الشريك', 'Partner'), opt([['', '— اختر الشريك —'], ...list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(p => [p.id, p.name])]), 'select') : '';
        hint();
      };
      f.addEventListener('change', e => { if (e.target.name === 'sub') hint(); if (e.target.name === 'vendor') $n(f, 'party').value = get('vendors', e.target.value)?.name || ''; if (e.target.name === 'partner') $n(f, 'party').value = get('partners', e.target.value)?.name || ''; });
      f.addEventListener('input', e => { if (e.target.name === 'qty' || e.target.name === 'rate') { const o = readForm(f); if (o.qty > 0 && o.rate > 0) $n(f, 'amount').value = Math.round(o.qty * o.rate * 100) / 100; } });
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f);
        const rules = [[!o.cat, L('اختر البند الرئيسي', 'Choose the main item')], [!o.sub, L('اختر البند الفرعي', 'Choose the sub-item')], ...baseRules(o), [!String(o.party || '').trim(), L('اكتب اسم الطرف', 'Enter the party')], [!String(o.note || '').trim(), L('اكتب البيان', 'Write the description')]];
        if (o.cat === 'construction') rules.push([!o.vendor, L('اختر المقاول / المورد', 'Choose the vendor')], ...consRules(o));
        if (o.cat === 'partners') rules.push([!o.partner, L('اختر الشريك', 'Choose the partner')]);
        if (!check(o, rules)) return;
        let att = '';
        const file = f.file?.files?.[0];
        if (file) { try { const assets = await claude.use('assets'); if (assets) att = (await assets.upload(file)).id; } catch (e) { toast(L('تعذر رفع المرفق', 'Attachment upload failed')); } }
        const { file: _f, ...rest } = o;
        if (await save('txns', uid('t'), { ...rest, doc: String(o.doc).trim(), dir, att, coa: subCoa({ ...o, dir }) || '', st: 'draft' })) dlg().close();
      };
    });
};

/* ---------- vendor form: full type list ---------- */
const _editVendor = ACT.editVendor;
ACT.editVendor = el => { _editVendor(el); const f = document.querySelector('#dlg #mf'); const s = f?.querySelector('[name=type]'); if (s) { const cur = get('vendors', el.dataset?.id)?.type || 'contractor'; s.innerHTML = optMap(VEND_T, cur); } };

/* ---------- purge demo data (owner only) ---------- */
const PURGE_COLS = ['projects', 'partners', 'units', 'customers', 'contracts', 'txns', 'vendors', 'certs', 'boq', 'accounts', 'cheques', 'leases', 'invoices', 'cam', 'liabs', 'vpay', 'imports'];
ACT.purgeDemo = () => {
  if (!CAN.owner) return toast(L('للمدير المالي (المالك) فقط', 'Finance manager (owner) only'));
  const n = sum(PURGE_COLS, c => Object.keys(S[c]).length);
  modal(L('مسح بيانات العرض', 'Clear demo data'), `<p>${L(`هيتم مسح كل البيانات الحالية (${N(n)} سجل) من كل الشاشات عشان تبدأ بالبيانات الحقيقية. سجل التدقيق والإعدادات مش هيتمسحوا. الخطوة دي مش ممكن الرجوع فيها.`, `All ${N(n)} current records will be deleted so you can start with real data. Audit log and settings stay. This cannot be undone.`)}</p>
    ${fld('confirm', L('اكتب كلمة: امسح', 'Type: امسح'), '')}<div class="track" style="margin-top:10px"><i id="pg" style="width:0%"></i></div>`,
    `<button class="btn pri" data-ok>${L('مسح نهائي', 'Delete permanently')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      if ($n(f, 'confirm').value.trim() !== 'امسح') return toast(L('اكتب الكلمة كما هي', 'Type the word exactly'));
      const all = PURGE_COLS.flatMap(c => Object.keys(S[c]).map(id => [c, id])); let done = 0;
      for (const [c, id] of all) { try { await db.collection(c).doc(id).delete(); } catch (e) {} done++; if (done % 10 === 0) { const b = f.querySelector('#pg'); if (b) b.style.width = Math.round(done / all.length * 100) + '%'; } }
      PURGE_COLS.forEach(c => (S[c] = {})); log('purge', 'all', 'demo', { s: `${all.length}` });
      try {
        const m = await (await fetch('crown-master.json')).json(), at = new Date().toISOString();
        for (const p of m.projects) { const { id, ...d } = p; await db.collection('projects').doc(id).set({ ...d, by: ME.id || '', at }); }
        let i = 0; for (const p of m.partners) await db.collection('partners').doc('pt' + String(++i).padStart(2, '0')).set({ name: p.name, by: ME.id || '', at });
        toast(L(`تم المسح وتسجيل ${m.projects.length} مشروع و${m.partners.length} شريك`, `Cleared; ${m.projects.length} projects and ${m.partners.length} partners set up`));
      } catch (e) { toast(L('تم المسح، لكن تعذر تحميل قائمة المشروعات', 'Cleared, but the project list could not be loaded')); }
      dlg().close(); render();
    });
};
if (VIEWS.import) {
  const _r = VIEWS.import.render.bind(VIEWS.import);
  VIEWS.import.render = function () {
    const n = sum(PURGE_COLS, c => Object.keys(S[c]).length);
    const card = CAN.owner && !window.CLEAN ? `<div class="card"><h2>${L('تشغيل النظام على بيانات كراون الحقيقية', 'Switch to Crown’s real data')}</h2>
      <p class="sub">${L('1) امسح بيانات العرض. 2) استورد ملف Crown_ERP_Import.xlsx شيت شيت بالترتيب: الحسابات ← نسب الشركاء ← الموردين ← الوحدات ← العملاء ← عقود العملاء وجداول الأقساط ← سندات القبض والصرف، واختار «معتمد» في كل مرة.', '1) Clear the demo data. 2) Import Crown_ERP_Import.xlsx sheet by sheet in order: accounts → partner shares → vendors → units → customers → contracts & schedules → receipts & payments, choosing “approved” each time.')}</p>
      <div class="bar"><span class="pill">${L('السجلات الحالية', 'Current records')}: ${N(n)}</span><span class="grow"></span><button class="btn" data-act="purgeDemo" ${n ? '' : 'disabled'}>${L('مسح بيانات العرض', 'Clear demo data')}</button></div></div>` : '';
    const orph = orphanBatches();
    const oc = orph.length && CAN.write ? `<div class="card" style="border-color:var(--bad)"><h2>${L('دفعات استيراد اتقطعت قبل ما تكمل', 'Interrupted imports')}</h2><p class="sub">${L('السجلات دي اتسجلت من استيراد اتقفل في النص، فمش ظاهرة في «الاستيرادات السابقة». امسحها وأعد الاستيراد.', 'These records came from an import that stopped midway. Remove them and import again.')}</p>
      ${table([{ h: L('الوقت', 'Time') }, { h: L('السجلات', 'Records'), n: 1 }, { h: L('النوع', 'Kinds') }, { h: '' }], orph.map(b => `<tr>${td(`<span class="num">${esc(fmtT(b.at))}</span>`)}${td(N(b.items.length), 1)}${td(esc(Object.entries(by(b.items, x => x.c)).map(([c, a]) => `${c}: ${a.length}`).join(' · ')))}${td(`<button class="btn sm" data-act="undoOrphan" data-imp="${esc(b.imp)}">${L('مسح الدفعة', 'Remove batch')}</button>`)}</tr>`), '', 'stack')}</div>` : '';
    return card + oc + _r();
  };
}

function orphanBatches() {
  // only a batch whose import record says it was still running counts as interrupted.
  // records whose batch has no import record at all (e.g. brought in by a backup restore) are real data — never offered for deletion.
  const run = new Set(list('imports').filter(b => b.running && Date.now() - Date.parse(b.at || 0) > 30 * 60 * 1000).map(b => String(b.id).slice(1))), m = {};
  COLS.filter(c => c !== 'audit' && c !== 'imports' && c !== 'settings').forEach(c => Object.entries(S[c]).forEach(([id, r]) => { if (r && r.imp && run.has(r.imp)) { const b = m[r.imp] = m[r.imp] || { imp: r.imp, at: r.at, items: [] }; b.items.push({ c, id }); if ((r.at || '') < (b.at || '')) b.at = r.at; } }));
  return Object.values(m).sort((a, b) => (b.at || '').localeCompare(a.at || ''));
}
ACT.undoOrphan = el => {
  const b = orphanBatches().find(x => x.imp === el.dataset.imp); if (!b) return;
  modal(L('مسح دفعة استيراد غير مكتملة', 'Remove interrupted import'), `<p>${L(`هيتم مسح ${N(b.items.length)} سجل اتعملوا من الاستيراد ده (حتى لو معتمدين). مش هيأثر على أي بيانات تانية.`, `${N(b.items.length)} records from this import will be deleted, approved ones included. Nothing else is touched.`)}</p><div class="track" style="margin-top:10px"><i id="og" style="width:0%"></i></div><p class="note num" id="ogt"></p>`,
    `<button class="btn pri" data-ok>${L('مسح', 'Remove')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const btn = f.querySelector('[data-ok]'); btn.disabled = true;
      const queue = [...b.items], total = queue.length; let done = 0, fail = 0;
      const one = async ({ c, id }) => { for (let t = 0; t < 4; t++) { try { await db.collection(c).doc(id).delete(); const m = { ...S[c] }; delete m[id]; S[c] = m; return; } catch (e) { if (e?.code === 'resource_exhausted' || e?.code === 'unavailable') { await new Promise(r => setTimeout(r, 700 * (t + 1))); continue; } fail++; return; } } fail++; };
      await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) { await one(queue.shift()); done++; if (done % 20 === 0 || done === total) { const g = document.getElementById('og'), gt = document.getElementById('ogt'); if (g) g.style.width = Math.round(done / total * 100) + '%'; if (gt) gt.textContent = `${done} / ${total}`; } } }));
      log('undo-orphan', 'imports', b.imp, { s: `${total - fail}` }); dlg().close(); toast(L(`تم مسح ${N(total - fail)} سجل`, `${N(total - fail)} records removed`) + (fail ? ` · ${fail} ✗` : '')); render();
    });
};
