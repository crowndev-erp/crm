'use strict';
/* ================= Link materials in the imported certificates to the project stores =================
   Old certificates (from the Excel sheets) have the material only in their text, e.g. «3960ك حديد 10م» or «8 طن حديد».
   This tool reads that text, suggests the material and the quantity in its stock unit (kg → ton), and after the owner
   reviews / edits each line, writes mat + mq (stock quantity) + mu (stock unit) on the certificate. The certificate's own
   quantity, rate and value are not touched. Ready-mix concrete, labour and daily work are skipped (nothing to store). */
LOCK_OK.push('mat-link');
const ML_SKIP = /يومي|اكرامي|إكرامي|لودر|مشمع|حداد|كشف حساب|نقل|عربي|تحميل|تنزيل|مصنعي/;
const mlNum = x => +String(x).replace(/,/g, '');
const mlTon = ds => { const f = ds.match(/(\d+)\s*\/\s*(\d+)\s*طن/); if (f) return mlNum(f[1]) / mlNum(f[2]); const m = ds.match(/(\d[\d.,]*)\s*(ونص|ونصف)?\s*طن/); if (m) return mlNum(m[1]) + (m[2] ? 0.5 : 0); return /(^|\s)طن/.test(ds) ? 1 : 0; };
const mlThou = ds => { const m = ds.match(/(\d[\d.,]*)\s*(?:ال[اآ]?ف|الاف|آلاف|الف)/); if (m) return mlNum(m[1]); const n = ds.match(/(\d{3,}[\d,]*)\s*طوب/); return n ? mlNum(n[1]) / 1000 : 0; };
// suggests { mat, uom, q, est }: candidates in order, the first whose implied price per unit is believable wins;
// if none is, the first one is kept and the line is flagged (yellow) for review
function mlGuess(c) {
  const st = String(c.stage || ''), ds = String(c.desc || ''), tr = st.split('–').pop().trim(), tx = `${st} ${ds}`, rate = +c.rate || 0, qty = +c.qty || 0, g = +c.gross || 0;
  if (['مقاول', 'عمال', 'اعمال بناء', 'عرب', 'خرسانة تشغيل', 'تراخيص'].includes(tr) || ML_SKIP.test(ds) || !(g > 0)) return null;
  const pick = (mat, uom, cands, lo, hi, avg) => {
    const ok = cands.filter(q => q > 0);
    const good = ok.find(q => g / q >= lo && g / q <= hi);
    const q = good ?? ok.find(q => g / q >= lo / 10) ?? g / avg;   // a quantity implying a price 10× too low is a misread number
    return { mat, uom, q: Math.round(q * 1000) / 1000, est: good == null };
  };
  if (/حديد/.test(tx)) { const kg = ds.match(/(\d[\d.,]*)\s*ك(?:جم|يلو)?(?![أ-ي])/); return pick('حديد تسليح', 'طن', [kg ? mlNum(kg[1]) / 1000 : 0, mlTon(ds), qty, (mlNum((ds.match(/^\s*(\d{3,5})\s*(?:حديد|$)/) || [])[1] || 0)) / 1000], 25000, 60000, 40000); }
  if (/[اأإ]سمنت|اسمن/.test(tx) && !/خرسان/.test(tx)) { const sk = ds.match(/(\d+)\s*ش[ي]?كار/); return pick('أسمنت بورتلاندي', 'طن', [sk ? mlNum(sk[1]) * 0.05 : 0, mlTon(ds), rate >= 50 && rate < 1500 ? qty * 0.05 : qty], 2500, 9000, 4500); }
  if (/طوب/.test(tx)) return pick(/طفل/.test(ds) ? 'طوب طفلي' : /[اأ]سمنت/.test(ds) ? 'طوب أسمنتي' : 'طوب أحمر', 'ألف طوبة', [mlThou(ds), qty], 700, 6000, 2800);
  for (const [w, m] of [['رمل', 'رمل'], ['زلط', 'زلط'], ['سن ', 'سن']]) if (tx.includes(w)) return pick(m, 'م3', [qty], 50, 2500, 400);
  return null;
}
const mlCands = pid => list('certs').filter(c => c.st === 'approved' && c.kind !== 'po' && !c.mat && !c.matSkip && (!pid || c.pid === pid)).map(c => ({ c, g: mlGuess(c) })).filter(x => x.g)
  .sort((a, b) => a.c.pid.localeCompare(b.c.pid, 'en', { numeric: true }) || String(a.c.date || '').localeCompare(String(b.c.date || '')));
ACT.matLink = el => {
  if (!(ACCESS.base || CAN).owner) return toast(L('لمسئول النظام بس', 'System administrator only'));
  const pid = el?.dataset?.p || '', C = mlCands(pid);
  if (!C.length) return toast(L('مفيش مستخلصات قديمة فيها خامات محتاجة ربط', 'Nothing to link'));
  const mats = matList();
  modal(L('ربط خامات المستخلصات القديمة بالمخزن', 'Link old certificates to stores'), `<p class="sub">${L('ده اللي لقيته في وصف المستخلصات القديمة. راجع الخامة والكمية (الكيلو اتحوّل طن). السطور الصفرا الكمية فيها تقدير من القيمة ÷ متوسط السعر — صحّحها لو تعرف الرقم. شيل العلامة من أي سطر مش خامة اتخزنت.', 'Review material and quantity. Yellow rows are estimated from value.')}</p>
    <div style="overflow:auto;max-height:60vh"><table class="tbl"><thead><tr><th></th><th>${L('المشروع', 'Project')}</th><th>${L('المستخلص', 'Cert')}</th><th>${L('الوصف', 'Description')}</th><th>${L('القيمة', 'Value')}</th><th>${L('الخامة', 'Material')}</th><th>${L('الكمية', 'Qty')}</th><th>${L('الوحدة', 'Unit')}</th></tr></thead><tbody>
    ${C.map(({ c, g }, i) => `<tr data-i="${i}" style="${g.est ? 'background:var(--bg-warning,#fff6df)' : ''}"><td><input type="checkbox" data-mk checked></td><td><b>${esc(c.pid)}</b></td><td class="num">${esc(c.doc || '')}<br><span class="note">${D(c.date)}</span></td><td style="min-width:180px">${esc(c.desc || '')}<br><span class="note">${esc(c.stage || '')}</span></td><td class="num">${N(c.gross)}</td>
      <td><select data-mm style="min-width:150px">${opt(mats.map(([n]) => [n, n]), g.mat)}</select></td><td><input type="number" step="any" data-mq value="${g.q}" style="width:90px"></td><td><input data-mu value="${esc(g.uom)}" style="width:70px"></td></tr>`).join('')}</tbody></table></div>
    <p class="note" id="mlT"></p>`,
    `<button class="btn pri" data-ok>${L('اربط المحدد', 'Link selected')}</button>`, f => {
      const rows = () => [...f.querySelectorAll('tr[data-i]')];
      const tot = () => { const t = {}; rows().filter(r => r.querySelector('[data-mk]').checked).forEach(r => { const k = `${r.querySelector('[data-mm]').value} (${r.querySelector('[data-mu]').value})`; t[k] = (t[k] || 0) + (+r.querySelector('[data-mq]').value || 0); }); f.querySelector('#mlT').innerHTML = Object.entries(t).map(([k, v]) => `${esc(k)}: <b>${NQ(v)}</b>`).join(' · '); };
      f.addEventListener('input', tot); f.addEventListener('change', tot); tot();
      f.querySelector('[data-ok]').onclick = async () => {
        const sel = rows().filter(r => r.querySelector('[data-mk]').checked).map(r => ({ c: C[+r.dataset.i].c, mat: r.querySelector('[data-mm]').value, mq: +r.querySelector('[data-mq]').value || 0, mu: r.querySelector('[data-mu]').value.trim(), est: C[+r.dataset.i].g.est }));
        if (!sel.length) return toast(L('مفيش سطور متعلّم عليها', 'Nothing selected'));
        if (sel.some(x => !(x.mq > 0))) return toast(L('في سطر كميته صفر — صححه أو شيل علامته', 'A selected line has zero quantity'));
        const b = f.querySelector('[data-ok]'); b.disabled = true; let n = 0; S.__bulk = 1;
        try { for (const x of sel) { const { id, by: _b, at: _a, ...d } = x.c; if (await save('certs', id, { ...d, mat: x.mat, mq: x.mq, mu: x.mu, ...(x.est ? { mqEst: 1 } : {}) }, 'mat-link')) n++; } }
        finally { delete S.__bulk; }
        dlg().close(); toast(L(`اتربط ${n} مستخلص بالمخزن ✓`, `${n} certificates linked ✓`)); render();
      };
    });
};
{ const base = VIEWS.stock.render; VIEWS.stock.render = function () {
  const h = base.apply(this, arguments), ps = list('projects'), pid = Q.skP && get('projects', Q.skP) ? Q.skP : ps.find(p => p.sector === 'res')?.id || ps[0]?.id || '';
  if (!(ACCESS.base || CAN).owner) return h;
  const n = mlCands(pid).length, all = mlCands('').length;
  return (all ? `<div class="alert" style="margin-bottom:10px">${L(`فيه ${N(all)} مستخلص قديم فيهم خامات (حديد، أسمنت، طوب…) مكتوبة في الوصف ومش مربوطة بالمخزن${pid ? ` — منهم ${N(n)} في ${pid}` : ''}.`, `${all} old certificates mention materials but aren't linked.`)} <button class="btn sm pri" data-act="matLink" data-p="${esc(pid)}" ${n ? '' : 'disabled'}>${L('راجع واربط المشروع ده', 'Review this project')}</button> <button class="btn sm ghost" data-act="matLink" data-p="">${L('كل المشاريع', 'All projects')}</button></div>` : '') + h;
}; }
