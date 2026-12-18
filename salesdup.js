'use strict';
/* ================= receipts for paid instalments — without doubling collections =================
   A collection that is already on the books as a sales receipt *not linked* to the contract (imported from a bank
   statement / project sheet) used to get a second, generated receipt → «تم التحصيل» doubled.
   Now an instalment is matched first to an existing unlinked receipt of the same project, same amount and the same
   customer (or a date within 7 days); matched ones are LINKED to their instalment instead of created again.
   «تصليح التكرار» finds receipts that were generated before and have such a twin, removes the generated one and links
   the original. */
if (typeof LOCK_OK !== 'undefined' && !LOCK_OK.includes('link-receipt')) LOCK_OK.push('link-receipt');
const sdNorm = s => normA(String(s || '')).replace(/\s+/g, ' ').trim();
const sdDay = d => d ? Math.round(new Date(d + 'T00:00:00Z') / 864e5) : 0;
const sdLoose = pid => list('txns').filter(t => t.cat === 'sales' && t.dir === 'in' && !t.contract && t.st !== 'rejected' && t.st !== 'cancelled' && (!pid || t.pid === pid));
// pick the best unlinked receipt for an instalment (one receipt is used once)
function sdMatch(pool, used, pid, amount, name, date) {
  const nm = sdNorm(name), d0 = sdDay(date);
  const c = pool.filter(t => !used.has(t.id) && t.pid === pid && Math.abs((+t.amount || 0) - amount) < 0.5);
  const byName = c.filter(t => nm && (sdNorm(t.party).includes(nm) || nm.includes(sdNorm(t.party)) && sdNorm(t.party).length > 3)).sort((a, b) => Math.abs(sdDay(a.date) - d0) - Math.abs(sdDay(b.date) - d0));
  if (byName[0]) return { t: byName[0], how: 'name' };
  const byDate = c.filter(t => Math.abs(sdDay(t.date) - d0) <= 7).sort((a, b) => Math.abs(sdDay(a.date) - d0) - Math.abs(sdDay(b.date) - d0));
  return byDate[0] ? { t: byDate[0], how: 'date' } : null;
}
const sdPid = c => get('units', c.unit)?.pid || c.pid || '';
ACT.genSalesTx = el => {
  if (!CAN.owner) return toast(L('للمالك بس', 'Owner only'));
  const pid = el?.dataset?.p || '', { out, skipped } = salesGaps(pid);
  const pool = sdLoose(pid), used = new Set(), link = [], make = [];
  out.forEach(x => { const c = x.c, m = sdMatch(pool, used, sdPid(c), +x.i.a, get('customers', c.cust)?.name, x.i.pd || x.i.d); if (m) { used.add(m.t.id); link.push({ ...x, t: m.t, how: m.how }); } else make.push(x); });
  const fix = sdGenTwins(pid);
  if (!out.length && !fix.length) return toast(skipped.length ? L(`مفيش أقساط محتاجة سندات (${skipped.length} عقد فيه تحصيلات مش مربوطة بقسط — راجعها بإيدك)`, 'Nothing to create') : L('كل الأقساط المحصّلة ليها سندات تحصيل ✓', 'Every paid instalment has a receipt ✓'));
  const row = (p, a, b) => `<tr>${td(p)}${td(a, 1)}${td(b, 1)}</tr>`;
  modal(L('سندات التحصيل للأقساط المحصّلة', 'Receipts for paid instalments'), `
    ${fix.length ? `<div class="alert bad"><b>${L(`⚠ فيه ${N(fix.length)} سند قبض اتعملوا قبل كده من الأقساط ومتكررين مع تحصيلات موجودة أصلًا (${M(sum(fix, x => +x.g.amount))})`, `${fix.length} generated receipts duplicate existing ones`)}</b><br>${L('دول اللي خلّوا «تم التحصيل» يتضاعف. «تصليح التكرار» بيمسح السند المكرر ويربط التحصيل الأصلي بالقسط.', 'Fix removes the generated copy and links the original.')}
      <div class="bar" style="margin-top:6px"><button class="btn sm" data-fx-show>${L('اعرض القايمة', 'Show list')}</button><span class="grow"></span><button class="btn sm pri" data-fx>${L(`تصليح التكرار (${N(fix.length)})`, 'Fix duplicates')}</button></div><div data-fx-list hidden></div></div>` : ''}
    ${out.length ? `<p class="sub">${L('الأقساط دي متعلّمة «مدفوعة» في العقود ومش مربوطة بسند قبض. قبل ما يعمل سندات جديدة، السيستم دوّر على تحصيلات موجودة أصلًا لنفس المشروع وبنفس المبلغ (ونفس العميل أو تاريخ قريب) عشان ما يتكررش.', 'Existing receipts are linked first; only the rest are created.')}</p>
    ${table([{ h: '' }, { h: L('أقساط', 'Instalments'), n: 1 }, { h: L('المبلغ', 'Amount'), n: 1 }], [
      row(`🔗 <b>${L('هتتربط بتحصيل موجود أصلًا', 'Link to an existing receipt')}</b> <span class="sub">${L('(مش هيزود التحصيل)', '(no change to totals)')}</span>`, N(link.length), M(sum(link, x => +x.i.a))),
      row(`➕ <b>${L('هيتعمل لها سند قبض جديد', 'New receipt')}</b> <span class="sub">${L('(مالهاش أي تحصيل في السيستم)', '(no collection found)')}</span>`, N(make.length), M(sum(make, x => +x.i.a)))], '', 'stack')}
    ${link.some(x => x.how === 'date') ? `<p class="note">${L(`${N(link.filter(x => x.how === 'date').length)} منهم اتطابقوا بالمبلغ والتاريخ بس (الاسم في السند مختلف عن اسم العميل) — راجعهم من القايمة.`, 'Some matched by amount and date only.')}</p>` : ''}
    <div class="bar"><button class="btn sm" data-ln-show>${L('اعرض التفاصيل', 'Details')}</button></div><div data-ln-list hidden></div>
    ${skipped.length ? `<div class="alert">${L(`${skipped.length} عقد فيهم سندات تحصيل مش مربوطة بأقساط محددة — اتسابوا عشان ما يتكرروش. راجعهم من كشف حساب العميل.`, `${skipped.length} contracts skipped.`)}</div>` : ''}
    ${make.length ? `<div class="fg">${fld('acc', L('الخزينة / البنك اللي استلمت (للسندات الجديدة)', 'Received into'), opt([['', '—']]) + accOpts(), 'select')}${fld('st', L('الحالة', 'Status'), opt([['', L('مسودة للمراجعة (أأمن)', 'Draft for review')], ['1', L('معتمد (تحصيلات تاريخية حصلت خلاص)', 'Approved (historical)')]], ''), 'select')}</div>` : ''}
    <p class="note">${L('العملية دفعة واحدة وبتتسجل في «الاستيرادات السابقة»، وتقدر تتراجع عنها من هناك.', 'Saved as one batch you can undo.')}</p><div class="track"><i id="gsPg" style="width:0%"></i></div>` : ''}`,
    out.length ? `<button class="btn pri" data-ok>${L(`ربط ${N(link.length)} + إنشاء ${N(make.length)}`, `Link ${link.length} + create ${make.length}`)}</button>` : '',
    f => {
      const li = (a, b, c2) => `<tr>${td(a)}${td(b)}${td(c2)}</tr>`;
      f.querySelector('[data-ln-show]')?.addEventListener('click', () => { const d = f.querySelector('[data-ln-list]'); d.hidden = !d.hidden; if (!d.innerHTML) d.innerHTML = table([{ h: L('القسط', 'Instalment') }, { h: L('السند الموجود', 'Existing receipt') }, { h: '' }],
        [...link.map(x => li(`${esc(get('units', x.c.unit)?.code || '')} · ${esc(get('customers', x.c.cust)?.name || '')} · ${D(x.i.pd || x.i.d)} · ${N(x.i.a)}`, `${esc(x.t.sn || x.t.doc || '')} · ${esc(x.t.party || '')} · ${D(x.t.date)}`, x.how === 'date' ? `<span class="pill warn">${L('بالتاريخ', 'by date')}</span>` : `<span class="pill ok">${L('بالاسم', 'by name')}</span>`)),
         ...make.map(x => li(`${esc(get('units', x.c.unit)?.code || '')} · ${esc(get('customers', x.c.cust)?.name || '')} · ${D(x.i.pd || x.i.d)} · ${N(x.i.a)}`, `<span class="sub">${L('سند جديد', 'new')}</span>`, ''))], '', 'stack'); });
      f.querySelector('[data-fx-show]')?.addEventListener('click', () => { const d = f.querySelector('[data-fx-list]'); d.hidden = !d.hidden; if (!d.innerHTML) d.innerHTML = table([{ h: L('هيتمسح (المكرر)', 'Remove (copy)') }, { h: L('هيفضل ويتربط', 'Keep & link') }], fix.map(x => `<tr>${td(`${esc(x.g.sn || x.g.doc || x.g.id)} · ${D(x.g.date)} · ${N(x.g.amount)}`)}${td(`${esc(x.t.sn || x.t.doc || '')} · ${esc(x.t.party || '')} · ${D(x.t.date)}`)}</tr>`), '', 'stack'); });
      f.querySelector('[data-fx]')?.addEventListener('click', () => sdFix(fix));
      f.querySelector('[data-ok]')?.addEventListener('click', async () => {
        const o = readForm(f); if (make.length && !o.acc) return toast(L('اختار الخزينة أو البنك للسندات الجديدة', 'Choose the account'));
        const b = f.querySelector('[data-ok]'); b.disabled = true; const pg = f.querySelector('#gsPg'), now = new Date().toISOString(), batch = 'gs' + Date.now().toString(36), ids = []; let n = 0; S.__bulk = 1;
        try {
          for (const x of link) { const { id, by: _b, at: _a, ...d } = get('txns', x.t.id) || x.t; await save0('txns', id, { ...d, contract: x.c.id, inst: x.n, unit: x.c.unit }, 'link-receipt'); if (++n % 20 === 0) pg.style.width = Math.round(n / out.length * 100) + '%'; }
          for (const x of make) {
            const c = x.c, i = x.i, u = get('units', c.unit), cu = get('customers', c.cust), id = uid('t');
            const d = { dir: 'in', cat: 'sales', sub: i.k === 'down' ? 'مقدم حجز' : i.k === 'delivery' ? 'دفعة استلام' : i.k === 'maintenance' ? 'وديعة صيانة' : 'قسط', amount: +i.a, date: i.pd || i.d || TODAY, acc: o.acc, pid: u?.pid || c.pid || '', party: cu?.name || '', method: i.chq ? 'cheque' : 'cash', contract: c.id, inst: x.n, unit: c.unit, note: `${L(...(KINDS[i.k] || ['قسط', 'Instalment']))} ${x.n + 1} · ${u?.code || ''} · ${c.doc || ''}`, st: o.st ? 'approved' : 'draft', gen: batch, ...(o.st ? { ap: { fin: { by: ME.id || '', at: now } } } : {}) };
            if (await save0('txns', id, d, 'gen-receipts')) ids.push({ c: 'txns', id });
            if (++n % 20 === 0) pg.style.width = Math.round(n / out.length * 100) + '%';
          }
          if (ids.length) await db.collection('imports').doc('i' + batch).set({ at: now, by: ME.id || '', type: 'txns', file: L('سندات تحصيل من الأقساط المحصّلة', 'Receipts from paid instalments'), sheet: '', count: ids.length, failed: make.length - ids.length, ids });
        } finally { delete S.__bulk; schedule(); }
        dlg().close(); toast(L(`اتربط ${N(link.length)} واتعمل ${N(ids.length)} سند قبض ✓`, 'Done ✓')); render();
      });
    });
};
// receipts made by the generator earlier (batch «سندات تحصيل من الأقساط») that have an unlinked twin
function sdGenTwins(pid) {
  const genIds = new Set(); list('imports').filter(b => /سندات تحصيل من الأقساط|Receipts from paid instalments/.test(b.file || '')).forEach(b => (b.ids || []).forEach(x => x.c === 'txns' && genIds.add(x.id)));
  const gens = list('txns').filter(t => (genIds.has(t.id) || (t.gen && String(t.gen).startsWith('gs'))) && t.contract && (!pid || t.pid === pid));
  const pool = sdLoose(pid), used = new Set(), out = [];
  gens.forEach(g => { const m = sdMatch(pool, used, g.pid, +g.amount, g.party, g.date); if (m) { used.add(m.t.id); out.push({ g, t: m.t, how: m.how }); } });
  return out;
}
async function sdFix(fix) {
  if (!(await askYesNo(L(`هيتمسح ${N(fix.length)} سند قبض مكرر (${M(sum(fix, x => +x.g.amount))}) ويتربط التحصيل الأصلي بالقسط بداله. التحصيل هيرجع لرقمه الصحيح. متأكد؟`, 'Remove duplicates?')))) return;
  S.__bulk = 1; let n = 0;
  try {
    for (const x of fix) {
      const { id, by: _b, at: _a, ...d } = get('txns', x.t.id) || x.t;
      if (!(await save0('txns', id, { ...d, contract: x.g.contract, inst: x.g.inst, unit: x.g.unit }, 'link-receipt'))) continue;
      try { await db.collection('txns').doc(x.g.id).delete(); const m = { ...S.txns }; delete m[x.g.id]; S.txns = m; log('delete', 'txns', x.g.id, x.g); n++; } catch (e) {}
    }
  } finally { delete S.__bulk; schedule(); }
  dlg()?.close(); toast(L(`اتصلح ${N(n)} تكرار ✓`, `${n} duplicates fixed ✓`)); render();
}
// health check: duplicates of this kind
if (typeof chkRun === 'function') { const base = chkRun; chkRun = function () {
  const R = base.apply(this, arguments), fx = sdGenTwins('');
  R.splice(1, 0, { id: 'gendup', sev: 'bad', t: L('سندات تحصيل متكررة (اتعملت من الأقساط وفيه تحصيل أصلي)', 'Generated receipts duplicating real ones'), why: L('السند اتعمل من «سندات تحصيل للأقساط المدفوعة» وفيه سند تاني لنفس المشروع وبنفس المبلغ والعميل مسجّل قبله — فالتحصيل محسوب مرتين. صلّحها من المشروعات ← «سندات تحصيل للأقساط المدفوعة» ← «تصليح التكرار».', 'Counted twice.'),
    cols: [L('المكرر', 'Copy'), L('الأصلي', 'Original'), L('المشروع', 'Project'), L('المبلغ', 'Amount')],
    rows: fx.map(x => [esc(x.g.sn || x.g.doc || x.g.id), esc(`${x.t.sn || x.t.doc || ''} · ${x.t.party || ''}`), esc(x.g.pid || ''), M(+x.g.amount)]), n: fx.length, amt: sum(fx, x => +x.g.amount) });
  CHK.res = R; return R;
}; }
