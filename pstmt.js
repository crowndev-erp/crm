'use strict';
/* ================= partners: what each partner received / paid in, and what is still due to him =================
   two ways side by side (owner asked for both):
   • from collections (the way the partners' signed statements are made): share% × customer collections of the project
   • from net cash (the system's way): share% × project operating net (after company fee, HQ share and landowner share)
   due = share + paid in − received (negative = he owes) */
const pstColl = pid => sum(PTX().filter(t => t.pid === pid && t.cat === 'sales'), t => (t.dir === 'in' ? 1 : -1) * egp(t));
function pstData(who) {
  const projs = list('projects').filter(p => (p.shares || []).some(s => s.partner === who) || PTX().some(t => t.pid === p.id && t.cat === 'partners' && t.partner === who));
  const per = projs.map(p => {
    const r = partnerRows(p.id).find(x => x.partner === who) || { pct: 0, dep: 0, wd: 0, share: 0, bal: 0 };
    const coll = pstColl(p.id), cShare = coll * (r.pct || 0) / 100;
    return { pid: p.id, name: p.name || p.id, ...r, coll, cShare, cBal: cShare + r.dep - r.wd };
  }).sort((a, b) => a.pid.localeCompare(b.pid));
  const mv = PTX().filter(t => t.cat === 'partners' && t.partner === who).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { per, mv };
}
const pstTot = (per, k) => sum(per, r => r[k]);
const pstNeg = v => `<span class="num ${v < 0 ? 'bad' : ''}">${N(v)}</span>`;
const pstKpi = (lab, v, strong) => `<div class="card" style="margin:0"><div class="sub">${lab}</div><b class="num ${v < 0 ? 'bad' : ''}" style="${strong ? 'font-size:20px' : ''}">${N(v)}</b></div>`;
ACT.partnerStmt = el => {
  const id = el.dataset.p, who = get('partners', id)?.name || id, { per, mv } = pstData(id), T = k => pstTot(per, k);
  const accN = t => S.accounts?.[t.acc]?.name || t.acc || '';
  const body = `<p class="sub">${L('«من التحصيلات» = نسبته × تحصيلات العملاء في المشروع (زي إقرارات الشركاء). «من الصافي» = نسبته × صافي المشروع بعد المصروفات وعمولة الشركة وحصة مالك الأرض. المتبقي له = نصيبه + اللي دفعه − اللي استلمه. رقم بالسالب = هو اللي عليه.', 'From collections = % × customer collections. From net = % × project net. Due = share + paid in − received.')}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:10px 0">
      ${pstKpi(L('استلم (مسحوبات)', 'Received'), T('wd'))}${pstKpi(L('دفع (إيداعات)', 'Paid in'), T('dep'))}
      ${pstKpi(L('المتبقي له — من التحصيلات', 'Due — from collections'), T('cBal'), 1)}${pstKpi(L('المتبقي له — من الصافي', 'Due — from net'), T('bal'), 1)}</div>
    <h3>${L('حسب المشروع', 'By project')}</h3>
    ${table([{ h: L('المشروع', 'Project') }, { h: '%', n: 1 }, { h: L('تحصيلات المشروع', 'Project collections'), n: 1 }, { h: L('نصيبه من التحصيلات', 'Share of collections'), n: 1 }, { h: L('نصيبه من الصافي', 'Share of net'), n: 1 }, { h: L('استلم', 'Received'), n: 1 }, { h: L('دفع', 'Paid in'), n: 1 }, { h: L('المتبقي — تحصيلات', 'Due — coll.'), n: 1 }, { h: L('المتبقي — صافي', 'Due — net'), n: 1 }],
      per.map(r => `<tr>${td(`<b>${esc(r.pid)}</b>`)}${td(`<span class="num">${P(r.pct)}</span>`, 1)}${td(M(r.coll), 1)}${td(M(r.cShare), 1)}${td(pstNeg(r.share), 1)}${td(M(r.wd), 1)}${td(M(r.dep), 1)}${td(pstNeg(r.cBal), 1)}${td(pstNeg(r.bal), 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td(M(T('coll')), 1)}${td(M(T('cShare')), 1)}${td(pstNeg(T('share')), 1)}${td(M(T('wd')), 1)}${td(M(T('dep')), 1)}${td(`<b>${pstNeg(T('cBal'))}</b>`, 1)}${td(`<b>${pstNeg(T('bal'))}</b>`, 1)}`, 'stack')}
    <h3 style="margin-top:14px">${L('كل المسحوبات والإيداعات', 'All draws & deposits')} <small>${N(mv.length)}</small></h3>
    ${mv.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('المشروع', 'Project') }, { h: L('النوع', 'Type') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الخزينة / البنك', 'Account') }, { h: L('مستند', 'Doc') }, { h: L('البيان', 'Note') }],
      mv.map(t => `<tr>${td(D(t.date))}${td(esc(t.pid || ''))}${td(t.dir === 'out' ? `<span class="pill">${L('استلم', 'Received')}</span>` : `<span class="pill ok">${L('دفع', 'Paid in')}</span>`)}${td(M(egp(t)), 1)}${td(esc(accN(t)))}${td(esc(t.doc || ''))}${td(esc([t.sub, t.note].filter(Boolean).join(' — ')))}</tr>`), '', 'stack')
      : `<p class="mut">${L('مفيش مسحوبات أو إيداعات مسجلة للشريك ده.', 'No draws or deposits recorded for this partner.')}</p>`}`;
  modal(L('كشف حساب الشريك: ', 'Partner statement: ') + esc(who), body, `<button class="btn" type="button" data-xl>${L('تنزيل Excel', 'Download Excel')}</button>`, f => {
    dlg().classList.add('wide');
    f.querySelector('[data-xl]').onclick = () => {
      try {
        const R = Math.round, wb = XLSX.utils.book_new();
        const a1 = [['المشروع', 'النسبة %', 'تحصيلات المشروع', 'نصيبه من التحصيلات', 'نصيبه من الصافي', 'استلم', 'دفع', 'المتبقي له - تحصيلات', 'المتبقي له - صافي'],
          ...per.map(r => [r.pid, r.pct, R(r.coll), R(r.cShare), R(r.share), R(r.wd), R(r.dep), R(r.cBal), R(r.bal)]),
          ['الإجمالي', '', R(T('coll')), R(T('cShare')), R(T('share')), R(T('wd')), R(T('dep')), R(T('cBal')), R(T('bal'))]];
        const a2 = [['التاريخ', 'المشروع', 'النوع', 'المبلغ', 'الخزينة / البنك', 'مستند', 'البيان'], ...mv.map(t => [t.date || '', t.pid || '', t.dir === 'out' ? 'استلم' : 'دفع', R(egp(t)), accN(t), t.doc || '', [t.sub, t.note].filter(Boolean).join(' — ')])];
        const s1 = XLSX.utils.aoa_to_sheet(a1), s2 = XLSX.utils.aoa_to_sheet(a2);
        wb.Workbook = { Views: [{ RTL: true }] };
        XLSX.utils.book_append_sheet(wb, s1, 'المتبقي له'); XLSX.utils.book_append_sheet(wb, s2, 'المسحوبات');
        XLSX.writeFile(wb, `كشف شريك - ${who}.xlsx`);
      } catch (e) { toast(L('تعذر التنزيل', 'Download failed')); }
    };
  });
};
/* ---------- a partner draw that is really his share of a customer collection (green in the old Excel) ---------- */
let _pstCN = null;
const pstCustNames = () => _pstCN || (_pstCN = new Set(list('customers').map(c => String(c.name || '').trim()).filter(x => x.length > 5)));
const pstFromColl = t => t.cat === 'partners' && t.dir === 'out' && (t.fromColl || !!t.cust || /Z-[A-Z]{2,}-/.test(t.note || '') || /تحصيل/.test((t.note || '') + (t.sub || '')) || pstCustNames().has(String(t.note || '').split('·')[0].trim()));
const pstCollKey = t => `${t.date || ''}|${String(t.note || '').split('·').slice(0, 2).join('·').trim()}`;
const pstCollLabel = t => { const [c, u] = String(t.note || '').split('·').map(x => x.trim()); return { cust: t.cust ? get('customers', t.cust)?.name || c : c, unit: u || '' }; };
const pstName = id => get('partners', id)?.name || id;
const pstSign = names => `<div style="display:grid;grid-template-columns:repeat(${Math.min(names.length, 3)},1fr);gap:24px;margin-top:28px">${names.map(n => `<div><div class="sub">${L('الاسم', 'Name')}: <b>${esc(n)}</b></div><div class="sub" style="margin-top:22px">${L('التوقيع', 'Signature')}: ............................</div></div>`).join('')}</div>`;
const pstBack = () => `<div class="bar noprint" style="margin-bottom:10px"><button class="btn" data-act="pstRep" data-k="">${L('→ رجوع للشركاء', '→ Back to partners')}</button><span class="grow"></span><span class="note">${L('للطباعة: زرار «طباعة PDF» فوق. للإكسيل: «تصدير Excel».', 'Use «Print PDF» or «Export Excel» above.')}</span></div>`;
ACT.pstRep = el => { const k = el.dataset.k; if (!k) { Q.prep = null; return render(); } const f = el.closest('.card'); Q.prep = { k, pid: f?.querySelector('[name=rpid]')?.value || '', p: f?.querySelector('[name=rp]')?.value || '' };
  if (k === 'ack' && (!Q.prep.pid || !Q.prep.p)) { Q.prep = null; return toast(L('اختار المشروع والشريك', 'Choose the project and the partner')); }
  if (k === 'coll' && !Q.prep.pid) { Q.prep = null; return toast(L('اختار المشروع', 'Choose the project')); }
  if (k === 'all' && !Q.prep.p) { Q.prep = null; return toast(L('اختار الشريك', 'Choose the partner')); }
  render(); scrollTo(0, 0); };
ACT.pstPid = el => { const f = el.closest('.card'), sel = f.querySelector('[name=rp]'), sh = get('projects', el.value)?.shares || [];
  sel.innerHTML = opt([['', L('— الشريك —', '— partner —')], ...(sh.length ? sh.map(x => [x.partner, `${pstName(x.partner)} (${P(x.pct)})`]) : list('partners').map(p => [p.id, p.name]))]); };

/* report 1: «إقرار مراجعة كشف حساب» — one partner in one project */
function pstAck(pid, who) {
  const pr = get('projects', pid) || { id: pid }, r = pstData(who).per.find(x => x.pid === pid) || { pct: 0, coll: pstColl(pid), cShare: 0, share: 0, wd: 0, dep: 0, cBal: 0, bal: 0 };
  const mv = PTX().filter(t => t.cat === 'partners' && t.partner === who && t.pid === pid).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const line = (lab, v, cls = '') => `<tr><td>${lab}</td><td class="n"><b class="num ${cls}">${N(v)}</b></td></tr>`;
  return `${pstBack()}<div class="card"><h2 style="text-align:center">${L('إقرار مراجعة كشف الحساب واستلام المبالغ', 'Statement review & receipt acknowledgement')}</h2>
    <div class="bar" style="justify-content:space-between"><span>${L('المشروع', 'Project')}: <b>${esc(pid)}</b> ${pr.name && pr.name !== pid ? esc(pr.name) : ''}</span><span>${L('الشريك', 'Partner')}: <b>${esc(pstName(who))}</b></span><span>${L('حتى تاريخ', 'As of')}: <b>${D(TODAY)}</b></span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:10px">
      <div class="tw"><table>${line(L('إجمالي تحصيلات المشروع', 'Project collections'), r.coll)}${line(L('نسبة الشريك', 'Share') + ` ${P(r.pct)}`, r.cShare)}${line(L('إجمالي مسحوباته', 'Total withdrawals'), r.wd)}${r.dep ? line(L('إجمالي إيداعاته', 'Total deposits'), r.dep) : ''}${line(L('الرصيد له / (عليه) — من التحصيلات', 'Balance — from collections'), r.cBal, r.cBal < 0 ? 'bad' : 'br')}</table></div>
      <div class="tw"><table>${line(L('نصيبه من صافي المشروع', 'Share of project net'), r.share)}${line(L('الرصيد له / (عليه) — من الصافي', 'Balance — from net'), r.bal, r.bal < 0 ? 'bad' : 'br')}</table></div></div>
    <h3 style="margin-top:14px">${L('تفاصيل المسحوبات والإيداعات', 'Withdrawals & deposits')} <small>${N(mv.length)}</small> <span class="pill ok">${L('الأخضر = من تحصيل عميل', 'green = from a customer collection')}</span></h3>
    ${table([{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Description') }, { h: L('مسحوبات', 'Withdrawn'), n: 1 }, { h: L('إيداع', 'Deposit'), n: 1 }],
      mv.map(t => `<tr style="${pstFromColl(t) ? 'background:#e3f5e1;color:#1b3a1b' : ''}">${td(D(t.date))}${td(esc([t.sub, t.note].filter(Boolean).join(' — ')))}${td(t.dir === 'out' ? M(egp(t)) : '', 1)}${td(t.dir === 'in' ? M(egp(t)) : '', 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td(M(r.wd), 1)}${td(M(r.dep), 1)}`)}
    ${pstSign([pstName(who)])}</div>`;
}
/* report 2: «تحصيلات استلمها الشركاء» — customer collections the partners took directly, split per partner */
function pstColls(pid) {
  const sh = (get('projects', pid)?.shares || []).filter(x => x.partner), pIds = [...new Set([...sh.map(x => x.partner), ...PTX().filter(t => t.pid === pid && pstFromColl(t)).map(t => t.partner)])];
  const g = {}; PTX().filter(t => t.pid === pid && pstFromColl(t)).forEach(t => { const k = pstCollKey(t); (g[k] = g[k] || { k, date: t.date, ...pstCollLabel(t), by: {} }).by[t.partner] = (g[k].by[t.partner] || 0) + egp(t); });
  const rows = Object.values(g).sort((a, b) => (a.date || '').localeCompare(b.date || '')), tot = sum(rows, r => sum(Object.values(r.by), x => x));
  const got = id => sum(rows, r => r.by[id] || 0), pct = id => +(sh.find(x => x.partner === id)?.pct || 0);
  return `${pstBack()}<div class="card"><h2 style="text-align:center">${L('إقرار مراجعة كشف الحساب واستلام المبالغ المحصلة', 'Collections taken by partners')}</h2>
    <div class="bar" style="justify-content:space-between"><span>${L('المشروع', 'Project')}: <b>${esc(pid)}</b></span><span>${L('حتى تاريخ', 'As of')}: <b>${D(TODAY)}</b></span></div>
    <p class="sub">${L('كل تحصيل عميل استلمه الشركاء بنفسهم (اللي كان بالأخضر في الشيت)، ونصيب كل شريك منه. تحت: المفروض لكل شريك حسب نسبته مقابل اللي استلمه فعلاً.', 'Each customer collection the partners took themselves, and how much each took.')}</p>
    ${rows.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('العميل', 'Customer') }, { h: L('الوحدة', 'Unit') }, ...pIds.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: L('الإجمالي', 'Total'), n: 1 }],
      rows.map(r => `<tr style="background:#e3f5e1;color:#1b3a1b">${td(D(r.date))}${td(esc(r.cust || '—'))}${td(esc(r.unit || ''))}${pIds.map(id => td(r.by[id] ? M(r.by[id]) : '', 1)).join('')}${td(`<b>${M(sum(Object.values(r.by), x => x))}</b>`, 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${pIds.map(id => td(M(got(id)), 1)).join('')}${td(`<b>${M(tot)}</b>`, 1)}`, 'stack')
      : `<p class="mut">${L('مفيش تحصيلات مسجلة إن الشركاء استلموها بنفسهم في المشروع ده.', 'No collections taken by partners in this project.')}</p>`}
    ${rows.length ? `<h3 style="margin-top:14px">${L('التسوية بين الشركاء', 'Settlement between partners')}</h3>
    ${table([{ h: L('الشريك', 'Partner') }, { h: '%', n: 1 }, { h: L('المفروض من التحصيلات دي', 'Due from these'), n: 1 }, { h: L('استلم', 'Took'), n: 1 }, { h: L('الباقي له / (عليه)', 'Left to him / (he owes)'), n: 1 }],
      pIds.map(id => { const due = tot * pct(id) / 100, d = due - got(id); return `<tr>${td(`<b>${esc(pstName(id))}</b>`)}${td(`<span class="num">${P(pct(id))}</span>`, 1)}${td(M(due), 1)}${td(M(got(id)), 1)}${td(`<b class="num ${d < 0 ? 'bad' : 'br'}">${N(d)}</b>`, 1)}</tr>`; }), '', 'stack')}
    <p class="note">${L('«الباقي له» بالموجب = لسه ليه فلوس من التحصيلات دي، بالسالب = استلم أكتر من نسبته ولازم يرجّع الفرق للشركاء التانيين.', 'Positive = still due to him; negative = he took more than his share.')}</p>` : ''}
    ${pstSign(pIds.map(pstName))}</div>`;
}
/* how a project's partner share is worked out: from collections (like إقرار 157) or collections − expenses (like إقرار محمد أيمن D15) */
const pstBasis = pid => get('projects', pid)?.pbasis === 'net' ? 'net' : 'coll';
const pstExp = pid => { const f = projectFlows(pid), r = k => f.rows.find(x => x.cat === k) || { in: 0, out: 0 }; return f.out - r('partners').out - r('sales').out; };
const pstBaseAmt = pid => pstBasis(pid) === 'net' ? pstColl(pid) - pstExp(pid) : pstColl(pid);
ACT.pstBasis = async el => { const p = get('projects', el.dataset.pid); if (!p) return; const { by: _b, at: _a, ...d } = p; if (await save('projects', p.id, { ...d, pbasis: el.value }, 'partner-basis')) render(); };
/* report 3: «رصيد الشركاء من التحصيلات» — every partner: his share of collections vs what he took, + monthly split (like the pivot) */
function pstBal(pf) {
  const inP = t => !pf || t.pid === pf;
  const projs = list('projects').filter(p => (p.shares || []).length && (!pf || p.id === pf));
  const draws = PTX().filter(t => t.cat === 'partners' && t.partner && inP(t));
  const ids = [...new Set([...projs.flatMap(p => p.shares.map(s => s.partner)), ...draws.map(t => t.partner)])].filter(Boolean);
  const lines = []; // partner × project
  ids.forEach(id => {
    const pids = [...new Set([...projs.filter(p => p.shares.some(s => s.partner === id)).map(p => p.id), ...draws.filter(t => t.partner === id).map(t => t.pid || '')])];
    pids.forEach(pid => {
      const pct = +(get('projects', pid)?.shares || []).find(s => s.partner === id)?.pct || 0, coll = pid ? pstBaseAmt(pid) : 0, mine = draws.filter(t => t.partner === id && (t.pid || '') === pid);
      const fc = sum(mine.filter(t => t.dir === 'out' && pstFromColl(t)), egp), oth = sum(mine.filter(t => t.dir === 'out' && !pstFromColl(t)), egp), dep = sum(mine.filter(t => t.dir === 'in'), egp);
      const share = coll * pct / 100;
      lines.push({ id, pid, pct, coll, share, fc, oth, dep, bal: share + dep - fc - oth });
    });
  });
  const per = ids.map(id => { const L0 = lines.filter(x => x.id === id), T = k => sum(L0, x => x[k]); return { id, n: L0.length, share: T('share'), fc: T('fc'), oth: T('oth'), dep: T('dep'), bal: T('bal'), L0 }; }).sort((a, b) => b.share - a.share);
  const TT = k => sum(per, x => x[k]);
  // monthly pivot of the collections the partners took
  const fcT = draws.filter(t => t.dir === 'out' && pstFromColl(t)), cols = [...new Set(fcT.map(t => t.partner))].sort((a, b) => sum(fcT.filter(t => t.partner === b), egp) - sum(fcT.filter(t => t.partner === a), egp));
  const months = [...new Set(fcT.map(t => (t.date || '').slice(0, 7)))].filter(Boolean).sort().reverse();
  const cell = (arr, id) => { const v = sum(arr.filter(t => t.partner === id), egp); return td(v ? M(v) : '', 1); };
  const mrow = m => { const a = fcT.filter(t => (t.date || '').slice(0, 7) === m), g = {}; a.forEach(t => { const k = `${t.pid}|${pstCollLabel(t).cust}`; (g[k] = g[k] || []).push(t); });
    return `<details class="pst-m"><summary style="cursor:pointer;display:flex;gap:10px;align-items:center"><b style="min-width:80px">${esc(m)}</b><span class="num">${N(sum(a, egp))}</span><span class="note">${N(Object.keys(g).length)} ${L('تحصيل', 'collections')}</span></summary>
      ${table([{ h: L('المشروع', 'Project') }, { h: L('العميل', 'Customer') }, ...cols.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: L('الإجمالي', 'Total'), n: 1 }],
        Object.values(g).map(x => `<tr style="background:#e3f5e1;color:#1b3a1b">${td(esc(x[0].pid || ''))}${td(esc(pstCollLabel(x[0]).cust || '—'))}${cols.map(id => cell(x, id)).join('')}${td(`<b>${M(sum(x, egp))}</b>`, 1)}</tr>`), '', 'stack')}</details>`; };
  return `${pstBack()}<div class="card"><h2 style="text-align:center">${L('رصيد الشركاء من التحصيلات', 'Partners’ balance from collections')}</h2>
    <div class="bar" style="justify-content:space-between"><span>${L('المشروع', 'Project')}: <b>${pf ? esc(pf) : L('كل المشروعات', 'All projects')}</b></span><span>${L('حتى تاريخ', 'As of')}: <b>${D(TODAY)}</b></span></div>
    <p class="sub">${L('نصيب الشريك = نسبته × المبلغ اللي بيتوزع في كل مشروع: التحصيلات (زي إقرار 157)، أو التحصيلات ناقص المصروفات (زي إقرار محمد أيمن) — بتختار لكل مشروع من الجدول التاني. اللي استلمه = اللي أخده من التحصيلات بنفسه (الأخضر) + أي مسحوبات تانية. الرصيد = نصيبه + إيداعاته − اللي استلمه. بالموجب له، بالسالب عليه.', 'Share = % × customer collections. Balance = share + deposits − taken.')}</p>
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('نصيبه من التحصيلات', 'Share of collections'), n: 1 }, { h: L('استلم من التحصيلات', 'Took from collections'), n: 1 }, { h: L('مسحوبات تانية', 'Other draws'), n: 1 }, { h: L('إيداعات', 'Deposits'), n: 1 }, { h: L('الرصيد له / (عليه)', 'Balance'), n: 1 }],
      per.map(r => `<tr>${td(`<a href="#" class="drill" data-act="partnerStmt" data-p="${esc(r.id)}"><b>${esc(pstName(r.id))}</b></a>`)}${td(M(r.share), 1)}${td(M(r.fc), 1)}${td(M(r.oth), 1)}${td(M(r.dep), 1)}${td(`<b class="num ${r.bal < 0 ? 'bad' : 'br'}">${N(r.bal)}</b>`, 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td(M(TT('share')), 1)}${td(M(TT('fc')), 1)}${td(M(TT('oth')), 1)}${td(M(TT('dep')), 1)}${td(`<b>${pstNeg(TT('bal'))}</b>`, 1)}`, 'stack')}
    <h3 style="margin-top:14px">${L('تفصيل كل شريك حسب المشروع', 'Per partner, per project')}</h3>
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('المشروع', 'Project') }, { h: L('النصيب بيتحسب من', 'Share basis') }, { h: '%', n: 1 }, { h: L('المبلغ اللي بيتوزع', 'Amount shared'), n: 1 }, { h: L('نصيبه', 'Share'), n: 1 }, { h: L('استلم من التحصيلات', 'From collections'), n: 1 }, { h: L('مسحوبات تانية', 'Other'), n: 1 }, { h: L('إيداعات', 'Deposits'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }],
      per.flatMap(r => r.L0.sort((a, b) => a.pid.localeCompare(b.pid)).map(x => `<tr>${td(esc(pstName(x.id)))}${td(esc(x.pid || '—'))}${td(x.pid ? (opsFin() ? `<select data-chg="pstBasis" data-pid="${esc(x.pid)}" style="max-width:190px">${opt([['coll', L('التحصيلات', 'Collections')], ['net', L('التحصيلات − المصروفات', 'Collections − expenses')]], pstBasis(x.pid))}</select>` : (pstBasis(x.pid) === 'net' ? L('التحصيلات − المصروفات', 'Collections − expenses') : L('التحصيلات', 'Collections'))) : '')}${td(`<span class="num">${P(x.pct)}</span>`, 1)}${td(M(x.coll), 1)}${td(M(x.share), 1)}${td(M(x.fc), 1)}${td(M(x.oth), 1)}${td(M(x.dep), 1)}${td(pstNeg(x.bal), 1)}</tr>`)), '', 'stack')}
    <h3 style="margin-top:14px">${L('التحصيلات اللي الشركاء استلموها — شهرياً', 'Collections taken by partners — monthly')} <span class="pill ok">${L('دوس على الشهر يفتح التفاصيل', 'click a month')}</span></h3>
    ${months.length ? `${table([{ h: L('الشهر', 'Month') }, ...cols.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: L('الإجمالي', 'Total'), n: 1 }],
        months.map(m => { const a = fcT.filter(t => (t.date || '').slice(0, 7) === m); return `<tr>${td(`<b>${esc(m)}</b>`)}${cols.map(id => cell(a, id)).join('')}${td(`<b>${M(sum(a, egp))}</b>`, 1)}</tr>`; }),
        `${td(L('الإجمالي', 'Total'))}${cols.map(id => cell(fcT, id)).join('')}${td(`<b>${M(sum(fcT, egp))}</b>`, 1)}`, 'stack')}
      <div style="margin-top:10px">${months.map(mrow).join('')}</div>` : `<p class="mut">${L('مفيش تحصيلات مسجلة إن الشركاء استلموها بنفسهم.', 'None recorded.')}</p>`}</div>`;
}
function pstTop() {
  const ps = list('projects').filter(p => (p.shares || []).length).sort((a, b) => a.id.localeCompare(b.id));
  const rows = list('partners').map(p => { const { per } = pstData(p.id); return { p, n: per.length, wd: pstTot(per, 'wd'), dep: pstTot(per, 'dep'), cBal: pstTot(per, 'cBal'), bal: pstTot(per, 'bal') }; }).filter(r => r.n || r.wd || r.dep).sort((a, b) => a.p.name.localeCompare(b.p.name, 'ar'));
  return `<div class="card"><h2>${L('تقارير الشركاء', 'Partner reports')}</h2>
    <div class="bar" style="flex-wrap:wrap;gap:8px"><select name="rpid" data-chg="pstPid" style="max-width:240px"><option value="">${L('— المشروع (القطعة) —', '— project —')}</option>${ps.map(p => `<option value="${esc(p.id)}">${esc(p.id)}${p.name && p.name !== p.id ? ' — ' + esc(p.name) : ''}</option>`).join('')}</select>
      <select name="rp" style="max-width:240px">${opt([['', L('— الشريك —', '— partner —')], ...list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(p => [p.id, p.name])])}</select>
      <button class="btn pri" data-act="pstRep" data-k="ack">${L('إقرار كشف حساب الشريك في القطعة', 'Partner statement for the project')}</button>
      <button class="btn" data-act="pstRep" data-k="coll" style="border-color:#2e7d32;color:#2e7d32">${L('تحصيلات استلمها الشركاء', 'Collections taken by partners')}</button>
      <button class="btn" data-act="pstRep" data-k="bal" style="border-color:#2e7d32;color:#2e7d32">${L('رصيد الشركاء من التحصيلات', 'Partners’ balance from collections')}</button>
      <button class="btn" data-act="pstRep" data-k="all">${L('الشريك في كل المشروعات', 'Partner across all projects')}</button></div>
    <p class="note">${L('١) اختار القطعة والشريك ← «إقرار كشف حساب»: الرصيد ونسبته ومسحوباته بالتفصيل (زي إقرار محمد أيمن). ٢) اختار القطعة ← «تحصيلات استلمها الشركاء»: التحصيلات اللي الشركاء أخدوها بنفسهم وتسويتها (زي إقرار 157). ٣) «رصيد الشركاء من التحصيلات»: كل الشركاء مرة واحدة — نصيبه واللي استلمه والرصيد، وتوزيع التحصيلات شهرياً (زي الـ Pivot). اختار قطعة لو عايزه لمشروع واحد. ٤) اختار الشريك ← «في كل المشروعات».', 'Pick project + partner, or project only, or partner only.')}</p></div>
    ${rows.length ? `<div class="card"><h2>${L('ملخص كل الشركاء', 'All partners')}</h2><p class="sub">${L('دوس على اسم الشريك تشوف كشفه في كل المشروعات.', 'Click a name for the full statement.')}</p>
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('مشروعات', 'Projects'), n: 1 }, { h: L('استلم', 'Received'), n: 1 }, { h: L('دفع', 'Paid in'), n: 1 }, { h: L('المتبقي له — تحصيلات', 'Due — collections'), n: 1 }, { h: L('المتبقي له — صافي', 'Due — net'), n: 1 }],
      rows.map(r => `<tr>${td(`<a href="#" class="drill" data-act="partnerStmt" data-p="${esc(r.p.id)}"><b>${esc(r.p.name)}</b></a>`)}${td(N(r.n), 1)}${td(M(r.wd), 1)}${td(M(r.dep), 1)}${td(pstNeg(r.cBal), 1)}${td(pstNeg(r.bal), 1)}</tr>`), '', 'stack')}</div>` : ''}`;
}
if (VIEWS.partners) { const base = VIEWS.partners.render; VIEWS.partners.render = function () {
  _pstCN = null; const R = Q.prep;
  if (R?.k === 'ack') return pstAck(R.pid, R.p);
  if (R?.k === 'coll') return pstColls(R.pid);
  if (R?.k === 'bal') return pstBal(R.pid);
  if (R?.k === 'all') { setTimeout(() => ACT.partnerStmt({ dataset: { p: R.p } }), 0); Q.prep = null; }
  return base.apply(this, arguments);
}; }
