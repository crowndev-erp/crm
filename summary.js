'use strict';
/* ================= CONSOLIDATED REPORT with drill-down: projects, installments, construction, rents ================= */
let DR = {};
// a clickable figure that opens the records behind it
function dk(v, title, kind, items, cls = '') {
  if (!items.length && !v) return `<span class="num sub">0</span>`;
  const k = 'd' + Object.keys(DR).length; DR[k] = { title, kind, items };
  return `<a href="#" class="num drill ${cls}" data-act="drill" data-k="${k}" title="${L('اضغط لعرض التفاصيل', 'Click for details')}">${N(v)}</a>`;
}
const SUMF = () => ({ from: Q.smF || '', to: Q.smT || '', pid: Q.smP || '', sec: Q.smS || 'res' });
const inRange = (d, f) => (!f.from || (d || '') >= f.from) && (!f.to || (d || '') <= f.to);
const secOf = pid => get('projects', pid)?.sector || (pid === 'CROWN-HQ' ? 'hq' : 'res');
const secOk = (pid, f) => f.sec === 'all' || (f.sec === 'res' ? !['mall', 'hq', 'admin'].includes(secOf(pid)) : f.sec === 'mall' ? ['mall', 'admin'].includes(secOf(pid)) : secOf(pid) === f.sec);
const okTx = (t, f) => posted(t) && t.cat !== 'xfer' && t.cat !== 'ico' && inRange(t.date, f) && (!f.pid || t.pid === f.pid) && secOk(t.pid, f);
function instAll(f) {
  const out = [];
  list('contracts').filter(c => c.status !== 'cancelled' && (!f.pid || c.pid === f.pid) && secOk(c.pid, f)).forEach(c => {
    const cu = get('customers', c.cust), u = get('units', c.unit);
    (c.inst || []).forEach((i, n) => { if (i.k === 'comp') return; const st = instStatus(i); out.push({ c, i, n, st, d: i.d, a: +i.a || 0, pid: c.pid, unit: u?.code || '', cust: cu?.name || c.custName || '—', paidD: i.pd || '' }); });
  });
  return out;
}
VIEWS.summary = {
  t: ['التقرير <b>المجمع</b>', '<b>Consolidated</b> report'],
  render(fixed) {
    DR = {};
    const f = SUMF(), tab = fixed || TAB.summary || 'proj';
    const secs = [['res', 'المشروعات السكنية فقط', 'Residential projects'], ['mall', 'المولات والإيجارات فقط', 'Malls & rentals'], ['hq', 'الشركة (الإدارة العامة)', 'Head office'], ['all', 'الكل', 'All']];
    const bar = `${fixed ? '' : tabs('summary', [['proj', L('ملخص المشروعات', 'Projects summary')], ['inst', L('الأقساط: المحصّل والمتأخر والمطلوب', 'Installments')], ['cons', L('المصروفات الإنشائية', 'Construction costs')], ['rent', L('الإيجارات (منفصلة)', 'Rents (separate)')]])}
      <div class="bar"><label class="f" style="max-width:160px">${L('من تاريخ', 'From')}<input type="date" data-chg="smF" value="${esc(f.from)}"></label><label class="f" style="max-width:160px">${L('إلى تاريخ', 'To')}<input type="date" data-chg="smT" value="${esc(f.to)}"></label>
      ${tab === 'rent' ? '' : `<label class="f" style="max-width:220px">${L('النشاط', 'Segment')}<select data-chg="smS">${secs.map(([k, a, e]) => `<option value="${k}" ${k === f.sec ? 'selected' : ''}>${L(a, e)}</option>`).join('')}</select></label>`}
      <label class="f" style="max-width:240px">${L('المشروع', 'Project')}<select data-chg="smP"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(f.pid)}</select></label>
      ${f.from || f.to || f.pid ? `<button class="btn sm" data-act="smClear">${L('مسح الفلاتر', 'Clear filters')}</button>` : ''}</div>
      <p class="note">${L('كل رقم أزرق تقدر تضغط عليه يفتح السندات أو الأقساط اللي وراه.', 'Every blue figure opens the records behind it.')}${f.from || f.to ? ' · ' + L('التاريخ بيتطبق على تاريخ السند، وعلى تاريخ استحقاق القسط.', 'Dates apply to voucher date and to installment due date.') : ''}</p>`;
    return bar + this[tab](f);
  },
  proj(f) {
    const tx = list('txns').filter(t => okTx(t, f)), ins = instAll(f).filter(x => inRange(x.d, f));
    const ps = [...new Set([...tx.map(t => t.pid), ...ins.map(x => x.pid)].filter(Boolean))].sort();
    const OTHER = t => t.dir === 'out' && !['land', 'construction', 'partners', 'interco', 'xfer', 'ico', 'deposit', 'loan'].includes(t.cat);
    const col = (k, ar, en, fn, kind = 'tx') => ({ k, ar, en, fn, kind });
    const cols = [
      col('land', 'الأرض (ثمن + أوفر + أقساط + عمولة)', 'Land', p => tx.filter(t => t.pid === p && t.cat === 'land' && t.dir === 'out')),
      col('cons', 'المصروفات الإنشائية', 'Construction', p => tx.filter(t => t.pid === p && t.cat === 'construction' && t.dir === 'out')),
      col('oth', 'مصروفات أخرى (تسويق، عمولات، إدارية)', 'Other costs', p => tx.filter(t => t.pid === p && OTHER(t))),
      col('coll', 'تم التحصيل (سندات قبض مبيعات)', 'Collected', p => tx.filter(t => t.pid === p && t.cat === 'sales' && t.dir === 'in')),
      col('chq', 'شيكات تحت التحصيل', 'Cheques pending', p => ins.filter(x => x.pid === p && x.st === 'cheque'), 'inst'),
      col('late', 'أقساط متأخرة', 'Overdue', p => ins.filter(x => x.pid === p && x.st === 'overdue'), 'inst'),
      col('due', 'أقساط مطلوب تحصيلها (لم يحن موعدها)', 'Not yet due', p => ins.filter(x => x.pid === p && x.st === 'due'), 'inst')];
    const val = (c, a) => c.kind === 'inst' ? sum(a, x => x.a) : sum(a, egp);
    const pn = p => get('projects', p)?.name || p;
    const rows = ps.map(p => `<tr>${td(`<b>${esc(p)}</b>${pn(p) !== p ? `<br><span class="sub">${esc(pn(p))}</span>` : ''}`)}${cols.map(c => { const a = c.fn(p); return td(dk(val(c, a), `${L(c.ar, c.en)} — ${p}`, c.kind, a, c.k === 'late' ? 'bad' : ''), 1); }).join('')}${td(`<b>${N(val(cols[0], cols[0].fn(p)) + val(cols[1], cols[1].fn(p)) + val(cols[2], cols[2].fn(p)))}</b>`, 1)}</tr>`);
    const tot = cols.map(c => { const a = ps.flatMap(c.fn); return td(`<b>${dk(val(c, a), `${L(c.ar, c.en)} — ${L('الإجمالي', 'Total')}`, c.kind, a, c.k === 'late' ? 'bad' : '')}</b>`, 1); }).join('');
    const totCost = sum(ps.flatMap(p => [...cols[0].fn(p), ...cols[1].fn(p), ...cols[2].fn(p)]), egp);
    const landAll = sum(ps.flatMap(cols[0].fn), egp);
    return `${!landAll && f.sec !== 'mall' ? `<div class="banner">${L('ثمن الأرض لسه صفر لأن سندات الصرف (فيها ثمن قطع الأرض والأوفر وأقساط الأرض) لسه ما اتستوردتش. أول ما استيراد السندات يخلص هيظهر هنا لكل مشروع.', 'Land is still zero because the payment vouchers (land price, premium, land installments) are not imported yet.')}</div>` : ''}
      <div class="card"><h2>${L('ملخص المشروعات', 'Projects summary')}</h2>${ps.length ? table([{ h: L('المشروع', 'Project') }, ...cols.map(c => ({ h: L(c.ar, c.en), n: 1 })), { h: L('إجمالي التكلفة', 'Total cost'), n: 1 }], rows, `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${tot}${td(`<b>${N(totCost)}</b>`, 1)}</tr>`, 'stack') : empty(L('مفيش بيانات بالفلاتر دي', 'No data for these filters'))}</div>`;
  },
  inst(f) {
    const ins = instAll(f).filter(x => inRange(x.d, f));
    const g = Q.smG || 'month';
    const G = { month: ['الشهر', 'Month', x => (x.d || '').slice(0, 7)], pid: ['المشروع', 'Project', x => x.pid], unit: ['الوحدة', 'Unit', x => `${x.pid} · ${x.unit}`], cust: ['العميل', 'Customer', x => x.cust] };
    const grp = by(ins, G[g][2]), keys = Object.keys(grp).sort((a, b) => g === 'month' ? a.localeCompare(b) : sum(grp[b], x => x.a) - sum(grp[a], x => x.a));
    const S = [['all', 'إجمالي الأقساط', 'All', () => true], ['paid', 'تم التحصيل', 'Collected', x => x.st === 'paid'], ['cheque', 'شيك تحت التحصيل', 'Cheque pending', x => x.st === 'cheque'], ['overdue', 'متأخر', 'Overdue', x => x.st === 'overdue'], ['due', 'مطلوب (لم يحن موعده)', 'Not yet due', x => x.st === 'due']];
    const cell = (k, a, s) => { const r = a.filter(s[3]); return td(dk(sum(r, x => x.a), `${L(s[1], s[2])} — ${k}`, 'inst', r, s[0] === 'overdue' ? 'bad' : ''), 1); };
    const lab0 = k => g === 'month' && k ? k.split('-').reverse().join('/') : k || '—';
    return `<div class="bar"><label class="f" style="max-width:220px">${L('تقسيم حسب', 'Group by')}<select data-chg="smG">${Object.entries(G).map(([k, v]) => `<option value="${k}" ${k === g ? 'selected' : ''}>${L(v[0], v[1])}</option>`).join('')}</select></label></div>
      <div class="kpis">${S.map(s => { const r = ins.filter(s[3]); return kpi(L(s[1], s[2]), dk(sum(r, x => x.a), L(s[1], s[2]), 'inst', r, s[0] === 'overdue' ? 'bad' : ''), `${N(r.length)} ${L('قسط', 'inst.')}`, s[0] === 'all'); }).join('')}</div>
      <div class="card"><h2>${L('الأقساط حسب', 'Installments by')} ${L(G[g][0], G[g][1])}</h2>${keys.length ? table([{ h: L(G[g][0], G[g][1]) }, ...S.map(s => ({ h: L(s[1], s[2]), n: 1 })), { h: L('نسبة التحصيل', 'Collected %'), n: 1 }],
        keys.slice(0, 500).map(k => { const a = grp[k], due = sum(a.filter(x => x.d <= TODAY), x => x.a), pd = sum(a.filter(x => x.st === 'paid' && x.d <= TODAY), x => x.a); return `<tr>${td(`<b>${esc(lab0(k))}</b>`)}${S.map(s => cell(lab0(k), a, s)).join('')}${td(due ? P(pd / due * 100) : '—', 1)}</tr>`; }),
        `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${S.map(s => td(`<b>${N(sum(ins.filter(s[3]), x => x.a))}</b>`, 1)).join('')}${td('')}</tr>`, 'stack') : empty(L('مفيش أقساط بالفلاتر دي', 'No installments'))}</div>`;
  },
  cons(f) {
    const tx = list('txns').filter(t => okTx(t, f) && t.cat === 'construction' && t.dir === 'out');
    const g = Q.smC || 'pid';
    const G = { pid: ['المشروع', 'Project', t => t.pid], sub: ['بند الأعمال', 'Work item', t => t.sub], party: ['المقاول / المورد', 'Contractor / supplier', t => (t.vendor && get('vendors', t.vendor)?.name) || t.party], stage: ['الدور / المرحلة', 'Floor / stage', t => t.stage], month: ['الشهر', 'Month', t => (t.date || '').slice(0, 7)] };
    const grp = by(tx, t => G[g][2](t) || L('غير محدد', 'Unspecified')), keys = Object.keys(grp).sort((a, b) => g === 'month' ? a.localeCompare(b) : sum(grp[b], egp) - sum(grp[a], egp)), tot = sum(tx, egp);
    return `<div class="bar"><label class="f" style="max-width:220px">${L('تقسيم حسب', 'Group by')}<select data-chg="smC">${Object.entries(G).map(([k, v]) => `<option value="${k}" ${k === g ? 'selected' : ''}>${L(v[0], v[1])}</option>`).join('')}</select></label></div>
      <div class="kpis">${kpi(L('إجمالي المصروفات الإنشائية', 'Total construction'), dk(tot, L('المصروفات الإنشائية', 'Construction'), 'tx', tx), `${N(tx.length)} ${L('سند', 'vouchers')}`, true)}${kpi(L('مسودة لم تعتمد', 'Drafts'), dk(sum(tx.filter(t => t.st !== 'approved'), egp), L('مسودات', 'Drafts'), 'tx', tx.filter(t => t.st !== 'approved')))}${kpi(L('بدون بند أعمال', 'No work item'), dk(sum(tx.filter(t => !t.sub), egp), L('بدون بند', 'No item'), 'tx', tx.filter(t => !t.sub)))}</div>
      <div class="card"><h2>${L('المصروفات الإنشائية حسب', 'Construction by')} ${L(G[g][0], G[g][1])}</h2>${keys.length ? table([{ h: L(G[g][0], G[g][1]) }, { h: L('عدد', 'Count'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: '%', n: 1 }],
        keys.slice(0, 500).map(k => `<tr>${td(`<b>${esc(g === 'month' ? k.split('-').reverse().join('/') : k)}</b>`)}${td(N(grp[k].length), 1)}${td(dk(sum(grp[k], egp), `${L('المصروفات الإنشائية', 'Construction')} — ${k}`, 'tx', grp[k]), 1)}${td(P(tot ? sum(grp[k], egp) / tot * 100 : 0), 1)}</tr>`), `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td(N(tx.length), 1)}${td(`<b>${N(tot)}</b>`, 1)}${td('100%', 1)}</tr>`, 'stack') : empty(L('مفيش مصروفات إنشائية بالفلاتر دي', 'No construction costs'))}</div>`;
  },
  rent(f) {
    const ff = { ...f, sec: 'mall' };
    const tx = list('txns').filter(t => okTx(t, ff) && t.cat === 'rent' && t.dir === 'in'), inv = list('invoices').filter(v => (!f.pid || v.pid === f.pid) && inRange(v.due, f));
    const ls = list('leases').filter(l => l.dir !== 'in' && (!f.pid || l.pid === f.pid));
    const rows = ls.map(l => { const iv = inv.filter(v => v.lease === l.id), t = tx.filter(x => nS(x.party) === nS(l.tenant)), rent = t.filter(x => x.sub === 'إيجار'), dep = t.filter(x => x.sub === 'تأمين إيجار'), mt = t.filter(x => x.sub === 'خدمات وصيانة'), op = iv.filter(v => v.status !== 'paid'), late = op.filter(v => (v.due || '') < TODAY);
      return `<tr>${td(`<b>${esc(l.tenant)}</b><br><span class="sub">${esc(l.pid)} · ${esc(l.code || get('units', l.unit)?.code || '')}${l.area ? ' · ' + N(l.area) + ' م²' : ''}</span>`)}${td(dk(sum(rent, egp), `${L('إيجار محصّل', 'Rent collected')} — ${l.tenant}`, 'tx', rent), 1)}${td(dk(sum(late, v => +(v.net ?? v.total) || 0), `${L('إيجار متأخر', 'Rent overdue')} — ${l.tenant}`, 'inv', late, 'bad'), 1)}${td(dk(sum(op.filter(v => (v.due || '') >= TODAY), v => +(v.net ?? v.total) || 0), `${L('إيجار قادم', 'Rent upcoming')} — ${l.tenant}`, 'inv', op.filter(v => (v.due || '') >= TODAY)), 1)}${td(dk(sum(iv, v => +v.wht || 0), `${L('خصم من المنبع (رصيد ضريبي)', 'WHT credit')} — ${l.tenant}`, 'inv', iv), 1)}${td(dk(sum(mt, egp), `${L('صيانة محصلة', 'Maintenance')} — ${l.tenant}`, 'tx', mt), 1)}${td(dk(sum(dep, egp), `${L('تأمين إيجار', 'Deposit')} — ${l.tenant}`, 'tx', dep), 1)}</tr>`; });
    return `<p class="note">${L('الإيجارات هنا منفصلة تماماً عن المشروعات السكنية؛ ملخص المشروعات ما بيحسبش أي إيجار.', 'Rents are fully separate; the projects summary excludes them.')}</p>
      <div class="card"><h2>${L('الإيجارات حسب المستأجر', 'Rents by tenant')}</h2>${ls.length ? table([{ h: L('المستأجر / الوحدة', 'Tenant / unit') }, { h: L('إيجار محصّل', 'Collected'), n: 1 }, { h: L('متأخر', 'Overdue'), n: 1 }, { h: L('قادم', 'Upcoming'), n: 1 }, { h: L('خصم منبع 3% (رصيد لكراون)', 'WHT 3% credit'), n: 1 }, { h: L('صيانة محصلة', 'Maintenance'), n: 1 }, { h: L('تأمين', 'Deposit'), n: 1 }], rows, '', 'stack') : empty(L('مفيش عقود إيجار', 'No leases'))}</div>`;
  }
};
ACT.drill = el => {
  const d = DR[el.dataset.k]; if (!d) return;
  let cols, rows, tot;
  if (d.kind === 'inst') {
    const a = [...d.items].sort((x, y) => (x.d || '').localeCompare(y.d || ''));
    cols = [{ h: L('الاستحقاق', 'Due') }, { h: L('العميل', 'Customer') }, { h: L('المشروع / الوحدة', 'Project / unit') }, { h: L('النوع', 'Type') }, { h: L('الحالة', 'Status') }, { h: L('تاريخ التحصيل', 'Paid on') }, { h: L('المبلغ', 'Amount'), n: 1 }];
    rows = a.slice(0, 1000).map(x => `<tr class="click" data-act="openContract" data-id="${esc(x.c.id)}">${td(D(x.d))}${td(esc(x.cust))}${td(`${esc(x.pid)} · ${esc(x.unit)}`)}${td(lab(KINDS, x.i.k))}${td(pill(INST_ST, x.st))}${td(D(x.paidD))}${td(M(x.a), 1)}</tr>`); tot = sum(a, x => x.a);
  } else if (d.kind === 'inv') {
    const a = [...d.items].sort((x, y) => (x.due || '').localeCompare(y.due || ''));
    cols = [{ h: L('الاستحقاق', 'Due') }, { h: L('الشهر', 'Period') }, { h: L('الإيجار', 'Rent'), n: 1 }, { h: L('ض.ق.م', 'VAT'), n: 1 }, { h: L('خصم منبع', 'WHT'), n: 1 }, { h: L('الصافي', 'Net'), n: 1 }, { h: L('الحالة', 'Status') }];
    rows = a.map(v => `<tr>${td(D(v.due))}${td(esc(v.period || ''))}${td(M(v.rent), 1)}${td(M(v.vat), 1)}${td(M(v.wht), 1)}${td(M(v.net ?? v.total), 1)}${td(v.status === 'paid' ? `<span class="pill ok">${L('محصّل', 'Paid')}</span>` : (v.due || '') < TODAY ? `<span class="pill bad">${L('متأخر', 'Overdue')}</span>` : `<span class="pill mut">${L('قادم', 'Upcoming')}</span>`)}</tr>`); tot = sum(a, v => +(v.net ?? v.total) || 0);
  } else {
    const a = [...d.items].sort((x, y) => (y.date || '').localeCompare(x.date || ''));
    cols = [{ h: L('التاريخ', 'Date') }, { h: L('المستند', 'Doc') }, { h: L('الجهة', 'Party') }, { h: L('البند', 'Item') }, { h: L('المشروع', 'Project') }, { h: L('البيان', 'Detail') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: '' }];
    rows = a.slice(0, 1000).map(t => `<tr>${td(D(t.date))}${td(esc(t.doc || ''))}${td(esc(t.party || ''))}${td(esc(t.sub || cat(t.cat)))}${td(esc(t.pid || ''))}${td(`<span class="sub">${esc(String(t.note || '').split(' | ')[0].slice(0, 70))}</span>`)}${td(M(egp(t)), 1)}${td(t.st === 'approved' ? '' : `<span class="pill warn">${L('مسودة', 'Draft')}</span>`)}</tr>`); tot = sum(a, egp);
  }
  modal(esc(d.title), `<div class="kpis">${kpi(L('الإجمالي', 'Total'), M(tot), `${N(d.items.length)} ${L('سجل', 'records')}`, true)}</div>${d.items.length > 1000 ? `<p class="note">${L('ظاهر أول 1000', 'First 1000 shown')}</p>` : ''}${table(cols, rows, '', 'stack')}`, `<button class="btn" data-xl>${L('تصدير Excel', 'Export Excel')}</button>`, f => {
    f.querySelector('[data-xl]').onclick = async () => {
      if (typeof canExport === 'function' && !canExport()) return toast(L('تصدير الملفات مش من صلاحيتك — اطلبها من المدير', 'Exporting files is not in your permissions'));
      try { await loadXLSX(); } catch (e) { return toast(L('مكتبة Excel مش متاحة', 'Excel library unavailable')); }
      const t = f.querySelector('table'), aoa = [[d.title], []].concat([...t.querySelectorAll('tr')].map(tr => [...tr.children].map(c => { const x = c.innerText.trim(), n = x.replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(n) ? +n : x; })));
      const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(aoa); if (LANG === 'ar') ws['!views'] = [{ RTL: true }]; XLSX.utils.book_append_sheet(wb, ws, 'تفاصيل');
      const dl = await claude.use('downloads'); if (!dl) return toast(L('التنزيل غير متاح هنا', 'Downloads unavailable'));
      try { await dl.save({ filename: `crown-detail-${TODAY}.xlsx`, data: new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) }); } catch (e) {}
    };
  });
};
['smF', 'smT', 'smP', 'smS', 'smG', 'smC'].forEach(k => { ACT[k] = el => { Q[k] = el.value; render(); }; });
ACT.smClear = () => { Q.smF = Q.smT = Q.smP = ''; render(); };
