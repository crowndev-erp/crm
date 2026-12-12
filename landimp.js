'use strict';
/* ================= Import: land price + partner withdrawals / payments for all projects at once =================
   Reads the Crown partner sheet as it is (التاريخ · نوع_المتعامل · بيان_الحركه · المبلغ · سند السداد · رقم الشيك · الوحده_(نوع_الحركه) ·
   اسم المتعامل · كود الوحده · المشروع) or the simple template (النوع · المشروع · الشريك · المبلغ · التاريخ · الطريقة · رقم المستند · البيان). */
if (typeof TYPES === 'object' && typeof BUILD === 'object') {
  const LP_LAND = [[/ثمن/, 'ثمن قطعة الأرض'], [/اقساط|قسط/, 'أقساط أرض'], [/اوفر|علاوه/, 'أوفر (علاوة شراء)'], [/عموله|عمولة/, 'عمولة شراء الأرض'], [/محام|اتعاب/, 'أتعاب محاماة'], [/ضرائب|رسوم/, 'ضرائب ورسوم الأرض'], [/مصروف/, 'مصروفات الأرض']];
  const lpKind = (a, b) => { const t = normA(`${a || ''} ${b || ''}`); if (/شريك|شركاء|مسحوب|مدفوع|مدفواع|ايداع|مساهم|partner/.test(t)) return { k: 'P' }; if (/ارض|اوفر|محام|land/.test(t)) { const s = LP_LAND.find(([re]) => re.test(t)); return { k: 'L', sub: s ? s[1] : 'مصروفات الأرض' }; } return null; };
  const lpPid = s => { let t = String(s || '').trim(); if (!t) return ''; if (/crown/i.test(t)) return 'CROWN-HQ'; t = t.replace(/\s+/g, '').toUpperCase(); return t; };
  const lpPartner = (raw, pid) => { let t = String(raw || '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim(); if (pid) t = t.replace(new RegExp(pid.replace(/[^\w]/g, '') + '$', 'i'), '').trim(); t = t.replace(/[A-Z]{1,2}\d{1,4}$/i, '').trim(); if (!t || /شقه|شقة|جراج|محل|وحده/.test(t)) return L('شريك غير محدد', 'Unspecified partner'); return t.replace(/%\s*$/, '%'); };
  TYPES.landpartners = { ar: 'ثمن الأرض ومدفوعات ومسحوبات الشركاء', en: 'Land price & partner payments', fields: [
    F('date', 'التاريخ', 'Date', ['التاريخ', 'date'], 'date', 1),
    F('group', 'نوع المتعامل', 'Group', ['نوع المتعامل', 'نوع_المتعامل', 'النوع', 'type'], 'text'),
    F('kind', 'بيان الحركة', 'Movement', ['بيان الحركه', 'بيان_الحركه', 'البند', 'نوع الحركه'], 'text', 1),
    F('amount', 'المبلغ (سالب = صرف)', 'Amount (negative = paid out)', ['المبلغ', 'amount', 'القيمه'], 'num', 1),
    F('method', 'طريقة السداد', 'Method', ['سند السداد', 'نوع التحصيل', 'الطريقه', 'method'], 'text'),
    F('doc', 'رقم الشيك / المستند', 'Cheque / document no.', ['رقم الشيك', 'رقم المستند', 'القائم بالتحصيل', 'doc'], 'text'),
    F('partner', 'الشريك / تفصيل البند', 'Partner / item detail', ['الوحده (نوع الحركه)', 'الوحده_(نوع_الحركه)', 'الشريك', 'partner'], 'text'),
    F('party', 'اسم المتعامل (تفاصيل الحركة)', 'Counterparty / details', ['اسم المتعامل', 'تفاصيل الحركه', 'البيان', 'note'], 'text'),
    F('unit', 'كود الوحدة', 'Unit code', ['كود الوحده'], 'text'),
    F('stmt', 'ك حساب', 'Statement ref', ['ك حساب', 'كشف حساب'], 'text'),
    F('pid', 'المشروع', 'Project', ['المشروع', 'project', 'كود المشروع'], 'text', 1)] };
  BUILD.landpartners = (rows, ctx, errs) => {
    rows.forEach(({ n, r }) => {
      const kd = lpKind(val(r, 'kind'), val(r, 'group')); if (!kd) return errs.push([n, L('النوع مش أرض ولا شركاء', 'Not land nor partner')]);
      const amt = pNum(val(r, 'amount')); if (!amt) return errs.push([n, L('لا يوجد مبلغ', 'No amount')]);
      const date = pDate(val(r, 'date')); if (!date) return errs.push([n, L('التاريخ ناقص', 'Missing date')]);
      const code = lpPid(val(r, 'pid')); if (!code) return errs.push([n, L('المشروع ناقص', 'Missing project')]);
      const pid = ref(ctx, 'project', code);
      const m = normA(val(r, 'method')), method = /شيك/.test(m) ? 'cheque' : /تحويل|بنك/.test(m) ? 'transfer' : 'cash';
      const acc = accFor(ctx, method === 'cash'), dir = amt < 0 ? 'out' : 'in';
      const docRaw = String(val(r, 'doc') ?? '').trim(), doc = /e\+/i.test(docRaw) ? '' : docRaw;
      const detail = String(val(r, 'party') || '').trim(), unit = String(val(r, 'unit') || '').trim(), stmt = String(val(r, 'stmt') || '').trim();
      const note = [detail, unit, stmt && !/1900/.test(stmt) ? `ك.ح ${stmt}` : '', /امانه|امانة/.test(m) ? L('إيصال أمانة', 'Promissory note') : /استلام/.test(m) ? L('عند الاستلام', 'On delivery') : ''].filter(Boolean).join(' · ');
      const base = { date, pid, acc, method, amount: Math.abs(amt), dir, note, st: IMP.approved ? 'approved' : 'draft', ...(doc ? { doc } : {}) };
      if (kd.k === 'L') ctx.ops.push({ c: 'txns', id: uid('t'), data: { ...base, cat: 'land', sub: dir === 'in' ? 'بيع أرض' : kd.sub, party: detail || '' } });
      else { const pname = lpPartner(val(r, 'partner'), code), partner = ref(ctx, 'partner', pname); ctx.ops.push({ c: 'txns', id: uid('t'), data: { ...base, cat: 'partners', sub: dir === 'in' ? 'إيداع / مساهمة شريك' : 'مسحوبات شريك', partner, party: pname } }); }
    });
  };
  const _pc2 = previewCols, _pr2 = previewRow;
  previewCols = t => t === 'landpartners' ? [{ h: L('التاريخ', 'Date') }, { h: L('البند', 'Item') }, { h: L('المشروع', 'Project') }, { h: L('الشريك / الطرف', 'Partner / party') }, { h: L('وارد', 'In'), n: 1 }, { h: L('صرف', 'Out'), n: 1 }] : _pc2(t);
  previewRow = (t, o, ctx) => { if (t !== 'landpartners') return _pr2(t, o, ctx); const d = o.data; return `<tr>${td(D(d.date))}${td(cat(d.cat) + ' · ' + esc(d.sub))}${td(esc(d.pid))}${td(esc(d.party || ''))}${td(d.dir === 'in' ? M(d.amount) : '', 1)}${td(d.dir === 'out' ? M(d.amount) : '', 1)}</tr>`; };
}
