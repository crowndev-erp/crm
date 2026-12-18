'use strict';
/* ================= approvals: see a voucher's details on the spot =================
   Click a row (or «تفاصيل ▾») → a panel opens under it with everything on the voucher: statement, method / cheque,
   installment and unit, contractor, VAT, employee advance, approvals, edit history and attachments. «عرض السند» shows
   the voucher itself on screen without downloading a PDF. */
function apDetHtml(c, r) {
  const kv = (k, v) => v || v === 0 ? `<div class="apd-i"><span>${k}</span><b>${v}</b></div>` : '';
  const acc = get('accounts', r.acc), proj = r.pid ? (get('projects', r.pid)?.name || r.pid) : '';
  let a = '';
  if (c === 'certs') {
    a += kv(L('المقاول', 'Contractor'), esc(get('vendors', r.vendor)?.name || '')) + kv(L('المشروع', 'Project'), esc(proj)) + kv(L('البيان', 'Description'), esc(r.desc || ''))
      + kv(L('إجمالي الأعمال', 'Gross'), N(+r.gross || 0)) + kv(L('خصم الدفعة المقدمة', 'Advance'), r.adv ? N(r.adv) : '') + kv(L('ضمان أعمال', 'Retention'), r.ret ? N(r.ret) : '')
      + kv(L('ضريبة خصم وإضافة', 'WHT'), r.wht ? N(r.wht) : '') + kv(L('ضريبة قيمة مضافة', 'VAT'), r.vat ? N(r.vat) : '') + kv(L('الصافي', 'Net'), `<span style="color:var(--brand)">${N(+r.net || +r.total || 0)}</span>`);
  } else {
    const P = typeof payInfo === 'function' ? payInfo(r) : null, emp = r.advEmp ? get('employees', r.advEmp) : null, q = (r.chequeNo || r.chq) ? list('cheques').find(x => x.no === (r.chequeNo || r.chq)) : null;
    a += kv(r.dir === 'in' ? L('استلمنا من', 'Received from') : L('صرفنا إلى', 'Paid to'), esc(r.party || ''))
      + kv(L('البند', 'Item'), esc([cat(r.cat).replace(/<[^>]+>/g, ''), r.sub].filter(Boolean).join(' — ')))
      + kv(L('المشروع', 'Project'), esc(proj)) + kv(L('الخزينة / البنك', 'Account'), esc(acc?.name || ''))
      + kv(L('المبلغ', 'Amount'), `${N(r.amount)} ${esc(acc?.cur || r.cur || 'EGP')}${r.rate && r.rate != 1 ? ` <span class="sub">× ${r.rate} = ${N(egp(r))} ج.م</span>` : ''}`)
      + kv(L('طريقة السداد', 'Method'), esc(lab(METHODS, r.method) || ''))
      + kv(L('رقم الشيك', 'Cheque no.'), r.chequeNo || r.chq ? `<span class="num">${esc(r.chequeNo || r.chq)}</span>${q ? ` · ${esc(q.bank || get('accounts', q.acc)?.name || '')} · ${L('استحقاق', 'due')} ${D(q.due)} · ${pill(CHQ_ST, q.status)}` : ''}` : '')
      + kv(L('رقم التحويل / المرجع', 'Reference'), esc(r.ref || r.trx || ''))
      + kv(L('المقاول / المورد', 'Contractor / supplier'), esc(r.vendor ? get('vendors', r.vendor)?.name || '' : ''))
      + kv(L('الوحدة', 'Unit'), esc(P?.u?.code || '')) + kv(L('العقد', 'Contract'), esc(P?.c?.doc || ''))
      + kv(L('القسط', 'Installment'), P?.i ? `${esc(KINDS?.[P.i.k]?.[0] || 'قسط')} ${P.n >= 0 ? `${P.n + 1} / ${P.tot}` : ''} · ${L('استحقاق', 'due')} ${D(P.i.d)} · ${N(P.i.a)}` : '')
      + kv(L('المتبقي على العميل', 'Customer balance'), P?.c ? N(P.rem) : '')
      + kv(L('سلفة موظف', 'Employee advance'), emp ? `${esc(emp.name)} · ${N(r.advN || 1)} ${L('شهر', 'months')}` : '')
      + kv(L('ضريبة قيمة مضافة', 'VAT'), r.vatOn && r.vatA ? `${N(r.vatA)} (${r.vatP || 14}%)` : '')
      + kv(L('الدور / الكمية', 'Stage / qty'), esc([r.stage, r.qty ? `${r.qty} ${r.uom || ''}` : ''].filter(Boolean).join(' · ')));
  }
  a += kv(L('البيان', 'Statement'), esc(String(r.note || r.desc && c !== 'certs' && r.desc || '').trim()));
  const who = id => id ? (typeof uname === 'function' ? uname(id) : id) : '';
  const ap = [r.ap?.fin ? `✓ ${L('مالي', 'Finance')}: ${who(r.ap.fin.by)} ${r.ap.fin.at ? D(String(r.ap.fin.at).slice(0, 10)) : ''}` : '', r.ap?.pm ? `✓ ${L('مدير المشروع', 'PM')}: ${who(r.ap.pm.by)}` : '', r.lastRej?.why ? `<span class="bad">${L('اترفض قبل كده', 'Rejected before')}: ${esc(r.lastRej.why)}</span>` : ''].filter(Boolean).join(' · ');
  a += kv(L('الاعتمادات', 'Approvals'), ap);
  const h = (r.hist || []).slice(-4).reverse();
  const hist = h.length ? `<div class="apd-h"><span>${L('آخر التعديلات', 'Recent edits')}</span>${h.map(x => `<div>${D(String(x.at || '').slice(0, 10))} · ${esc(who(x.by))}${x.what || x.f ? ` · ${esc(String(x.what || x.f).replace(/<[^>]+>/g, '').slice(0, 120))}` : ''}</div>`).join('')}</div>` : '';
  const files = (typeof attList === 'function' ? attList(r) : r.att || []);
  const fl = files.length ? `<div class="apd-h"><span>${L('المرفقات', 'Attachments')} (${N(files.length)})</span><div>${attBtn(c, r, L('افتح المرفقات', 'Open attachments'))}</div></div>` : '';
  return `<div class="apd">${a}</div>${hist}${fl}${c === 'txns' ? `<div class="bar" style="margin-top:6px"><span class="grow"></span><button class="btn sm" data-act="viewTx" data-id="${esc(r.id)}">${L('عرض السند على الشاشة', 'View voucher')}</button></div>` : ''}`;
}
ACT.apDet = el => {
  const tr = el.closest('tr'); if (!tr) return;
  const nx = tr.nextElementSibling;
  if (nx && nx.classList.contains('apd-row')) { nx.remove(); el.setAttribute('aria-expanded', 'false'); return; }
  const r = get(el.dataset.c, el.dataset.id); if (!r) return;
  const row = document.createElement('tr'); row.className = 'apd-row';
  row.innerHTML = `<td colspan="${tr.children.length}">${apDetHtml(el.dataset.c, r)}</td>`;
  tr.after(row); el.setAttribute('aria-expanded', 'true');
};
