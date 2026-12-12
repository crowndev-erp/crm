'use strict';
/* ================= Vendor payment on account (دفعة تحت الحساب) — allocated to projects later from the certificates =================
   The payment goes to the vendor's account only (no project). Later "توزيع على المستخلصات" splits it over the vendor's approved
   certificates: each part becomes a voucher on that certificate's project (same date / account / cheque no.), the on-account
   remainder shrinks, and the bank balance never changes — only where the cost sits. */
const ONACC_SUB = 'دفعة تحت الحساب';
const onaccList = () => Object.entries(S.txns || {}).map(([id, t]) => ({ id, ...t })).filter(t => t.onacc && t.dir === 'out' && t.st !== 'cancelled' && t.st !== 'rejected' && +t.amount > 0);
{ const base = ACT.payVendor; ACT.payVendor = (...a) => {
  base(...a);
  const f = document.querySelector('#dlg #mf'); if (!f || f.querySelector('[name=onacc]')) return;
  const multi = f.querySelector('[name=multi]')?.closest('label');
  (multi || f.querySelector('.fg')).insertAdjacentHTML(multi ? 'afterend' : 'afterbegin', `<label class="f wide" style="flex-direction:row;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" name="onacc" style="width:auto"> <b>${L('دفعة تحت الحساب — تتسجل على المورد بس، وتتوزع على المشاريع بعدين حسب المستخلصات', 'Payment on account — vendor only, allocate to projects later from the certificates')}</b></label>`);
  const HIDE = ['pid', 'stage', 'sub', 'mat', 'qty', 'uom', 'rate'];
  const cb = f.querySelector('[name=onacc]');
  cb.onchange = () => {
    const on = cb.checked;
    if (on && f.querySelector('[name=multi]')?.checked) { f.querySelector('[name=multi]').checked = false; f.querySelector('[name=multi]').dispatchEvent(new Event('change')); }
    const m = f.querySelector('[name=multi]')?.closest('label'); if (m) m.style.display = on ? 'none' : '';
    HIDE.forEach(k => { const x = $n(f, k)?.closest('.f, label'); if (x) x.style.display = on ? 'none' : ''; });
  };
  const ok = f.querySelector('[data-ok]');
  ok.addEventListener('click', async e => {
    if (!cb.checked) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const o = readForm(f);
    if (!check(o, [[!o.vendor, L('اختر المقاول / المورد', 'Choose the vendor')], [!(+o.amount > 0), L('المبلغ مطلوب', 'Amount required')], [!o.acc, L('اختار الخزينة / البنك', 'Choose the account')], [!o.date, L('التاريخ مطلوب', 'Date required')], [o.date > TODAY, L('لا يُسمح بتاريخ مستقبلي', 'Future dates are not allowed')], [o.method === 'cheque' && !o.chq, L('رقم الشيك مطلوب', 'Cheque number required')], [!String(o.note || '').trim(), L('اكتب البيان', 'Write the description')]])) return;
    const party = get('vendors', o.vendor)?.name, d = { onacc: 1, pid: '', cat: 'construction', sub: ONACC_SUB, vendor: o.vendor, party, acc: o.acc, doc: String(o.doc || '').trim(), note: o.note };
    ok.disabled = true;
    const r = o.method === 'cheque' ? await save('cheques', uid('q'), { ...d, dir: 'out', no: o.chq, due: o.due, amount: +o.amount, status: 'issued' })
      : await save('txns', uid('t'), { ...d, date: o.date, dir: 'out', amount: +o.amount, method: o.method, st: 'draft' });
    if (r === false || r === null) { ok.disabled = false; return; }
    dlg().close(); toast(L('اتسجلت دفعة تحت الحساب ✓ — وزّعها من «كشف حساب المقاولين» لما المستخلصات تتعتمد', 'Recorded on account ✓'));
  }, true);
}; }
// allocate one on-account payment over the vendor's approved certificates
if (!LOCK_OK.includes('onacc-alloc')) LOCK_OK.push('onacc-alloc');   // only shrinks the on-account voucher by what moves to the certificates
ACT.onaccAlloc = el => {
  const p = get('txns', el.dataset.id); if (!p) return;
  if (posted(p) && !(CAN.owner || CAN.approve)) return toast(L('توزيع دفعة معتمدة بيعمله المدير المالي أو المالك', 'Only an approver can allocate an approved payment'));
  const certs = list('certs').filter(c => c.vendor === p.vendor && c.st === 'approved').map(c => ({ c, rest: certPaid(c).rest })).filter(x => x.rest > 0.5).sort((a, b) => String(a.c.date || '').localeCompare(String(b.c.date || '')));
  if (!certs.length) return toast(L('مفيش مستخلصات معتمدة للمورد ده لسه عليها باقي — اعتمد المستخلص الأول', 'No approved certificates with a balance for this vendor yet'));
  let left = +p.amount; const pre = certs.map(x => { const a = Math.min(left, x.rest); left -= a; return Math.round(a * 100) / 100; });
  modal(L('توزيع دفعة تحت الحساب على المستخلصات', 'Allocate payment to certificates'), `<p class="sub">${esc(p.party || '')} — ${L('الدفعة', 'Payment')} ${M(p.amount)} · ${esc(p.date || '')}${p.chequeNo ? ` · ${L('شيك', 'cheque')} ${esc(p.chequeNo)}` : ''}</p>
    ${table([{ h: L('المستخلص', 'Certificate') }, { h: L('المشروع', 'Project') }, { h: L('البند', 'Item') }, { h: L('الباقي عليه', 'Unpaid'), n: 1 }, { h: L('يتوزع عليه', 'Allocate'), n: 1 }],
      certs.map((x, i) => `<tr>${td(`${esc(x.c.doc || '')}<br><span class="note">${esc(x.c.date || '')}</span>`)}${td(esc(x.c.pid || ''))}${td(esc(x.c.cat || x.c.desc || ''))}${td(N(x.rest), 1)}${td(`<input name="al${i}" type="number" step="0.01" value="${pre[i] || ''}" style="width:120px">`, 1)}</tr>`), '', 'stack')}
    <div class="bar"><span class="grow"></span><b id="alTot"></b></div><p class="note">${L('كل جزء بيبقى سند على مشروع المستخلص بنفس التاريخ والحساب ورقم الشيك، والباقي بيفضل تحت الحساب. رصيد البنك مش بيتغير — اللي بيتغير هو المشروع اللي متحمّل التكلفة.', 'Each part becomes a voucher on the certificate’s project; the rest stays on account. Bank balance does not change.')}</p>`,
    `<button class="btn pri" data-ok>${L('توزيع', 'Allocate')}</button>`, f => {
      const vals = () => certs.map((x, i) => ({ x, a: +($n(f, 'al' + i)?.value || 0) }));
      const upd = () => { const t = sum(vals(), v => v.a); f.querySelector('#alTot').innerHTML = `${L('الموزّع', 'Allocated')} ${N(t)} / ${N(p.amount)} — ${L('يفضل تحت الحساب', 'left on account')} ${N(+p.amount - t)}${t > +p.amount + 0.5 ? ` <span class="bad">${L('أكبر من الدفعة', 'over the payment')}</span>` : ''}`; };
      f.addEventListener('input', upd); upd();
      f.querySelector('[data-ok]').onclick = async e => {
        const V = vals().filter(v => v.a > 0), t = sum(V, v => v.a);
        if (!V.length) return toast(L('اكتب مبلغ على مستخلص واحد على الأقل', 'Enter an amount on at least one certificate'));
        if (t > +p.amount + 0.5) return toast(L('المجموع أكبر من الدفعة', 'Total exceeds the payment'), 'bad');
        const over = V.find(v => v.a > v.x.rest + 0.5); if (over) return toast(L(`المستخلص ${over.x.c.doc || ''} الباقي عليه ${N(over.x.rest)} بس`, 'More than the certificate balance'), 'bad');
        e.target.disabled = true;
        const { id: pid_, by: _b, at: _a, onacc: _o, ...base } = get('txns', p.id), rest = Math.round((+p.amount - t) * 100) / 100, grp = base.grp || uid('g');
        S.__bulk = 1; let k = 0;
        try {
          // 1) shrink the on-account voucher first (so the account balance never dips in between)
          if (!(await save('txns', p.id, rest > 0.5 ? { ...base, onacc: 1, amount: rest, grp, hist: [...(base.hist || []), { by: ME.id || '', at: new Date().toISOString(), type: 'oth', what: `${L('اتوزع منها', 'Allocated')} ${N(t)} ${L('على مستخلصات', 'to certificates')}: ${V.map(v => v.x.c.doc || v.x.c.pid).join('، ')}` }] } : { ...base, onacc: 1, amount: +p.amount, grp, st: 'cancelled', hist: [...(base.hist || []), { by: ME.id || '', at: new Date().toISOString(), type: 'oth', what: `${L('اتوزعت بالكامل على', 'Fully allocated to')}: ${V.map(v => v.x.c.doc || v.x.c.pid).join('، ')}` }], note: `${base.note || ''} — ${L('اتوزعت بالكامل على المستخلصات', 'fully allocated to certificates')}` }, 'onacc-alloc'))) return;
          // 2) one voucher per certificate, on its project
          for (const v of V) if (await save('txns', uid('t'), { ...base, grp, from: p.id, pid: v.x.c.pid, cert: v.x.c.id, stage: v.x.c.floor || v.x.c.stage || '', sub: v.x.c.cat || base.sub, coa: subCoa({ cat: 'construction', sub: v.x.c.cat || '' }) || '', amount: v.a, doc: v.x.c.doc || base.doc, note: `${L('من دفعة تحت الحساب', 'From payment on account')} ${N(p.amount)} (${esc(p.date || '')}) — ${L('مستخلص', 'certificate')} ${v.x.c.doc || ''}` }, 'onacc-alloc')) k++;
        } finally { delete S.__bulk; }
        dlg().close(); toast(L(`اتوزع على ${k} مستخلص ✓${rest > 0.5 ? ` — فاضل ${N(rest)} تحت الحساب` : ''}`, `Allocated to ${k} certificates ✓`)); render();
      };
    });
};
// list of open on-account payments on the vendor statements screen
if (VIEWS.construction?.vendors) { const _v = VIEWS.construction.vendors.bind(VIEWS.construction); VIEWS.construction.vendors = function () {
  const P = onaccList().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const chq = Object.entries(S.cheques || {}).map(([id, q]) => ({ id, ...q })).filter(q => q.onacc && q.status === 'issued');
  const card = P.length || chq.length ? `<div class="card"><h2>${L('دفعات تحت الحساب مستنية توزيع على المشاريع', 'Payments on account awaiting allocation')}</h2>${table([{ h: L('التاريخ', 'Date') }, { h: L('المورد', 'Vendor') }, { h: L('البيان', 'Note') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الحالة', 'Status') }, { h: '' }],
    [...P.map(t => `<tr>${td(esc(t.date || ''))}${td(esc(t.party || ''))}${td(esc(t.note || ''))}${td(N(t.amount), 1)}${td(posted(t) ? `<span class="pill ok">${L('معتمدة', 'Approved')}</span>` : `<span class="pill warn">${L('مستنية اعتماد', 'Pending')}</span>`)}${td(`<button class="btn sm" data-act="onaccAlloc" data-id="${esc(t.id)}" ${CAN.write ? '' : 'disabled'}>${L('توزيع على المستخلصات', 'Allocate')}</button>`)}</tr>`),
     ...chq.map(q => `<tr>${td(esc(q.due || ''))}${td(esc(q.party || ''))}${td(esc(q.note || ''))}${td(N(q.amount), 1)}${td(`<span class="pill">${L('شيك لسه ماتصرفش', 'Cheque not cashed yet')} ${esc(q.no || '')}</span>`)}${td('')}</tr>`)], `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td('')}${td('')}${td(`<b>${N(sum(P, t => +t.amount) + sum(chq, q => +q.amount))}</b>`, 1)}<td></td><td></td></tr>`, 'stack')}</div>` : '';
  return card + _v();
}; }
