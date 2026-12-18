'use strict';
/* ================= partners: share of the project balance, what each took, what is left =================
   Crown's rule (owner): project balance = everything that came into the project (customer collections, partner deposits, other)
   − everything spent on it (land, construction, admin, …) — partner withdrawals are NOT project spending.
   partner share = his % × project balance; still due to him = share − what he withdrew.
   One index per render keeps the screen fast (thousands of vouchers × dozens of partners). */
let _pstI = null, _pstAt = 0;
// a project that belongs to a portfolio (project.parent) counts in its portfolio's balance for the partners
const pstRoot = pid => { const p = pid && get('projects', pid); return p?.parent && get('projects', p.parent) ? p.parent : (pid || ''); };
function pstIdx() {
  if (_pstI && Date.now() - _pstAt < 1500) return _pstI;
  const P0 = {}, draws = {}, sales = {};
  const pp = pid => P0[pid] || (P0[pid] = { inn: 0, sales: 0, pin: 0, oin: 0, out: 0, land: 0, oth: 0, pout: 0 });
  PTX().forEach(t => {
    if (t.cat === 'xfer' || t.cat === 'ico') return;
    const a = egp(t), r = pp(pstRoot(t.pid));
    if (t.cat === 'partners') { (draws[t.partner || ''] = draws[t.partner || ''] || []).push(t); if (t.dir === 'in') { r.inn += a; r.pin += a; } else r.pout += a; return; }
    if (t.cat === 'sales') { (sales[pstRoot(t.pid)] = sales[pstRoot(t.pid)] || []).push(t); if (t.dir === 'in') { r.inn += a; r.sales += a; } else { r.inn -= a; r.sales -= a; } return; }
    if (t.dir === 'in') { r.inn += a; r.oin += a; } else { r.out += a; if (t.cat === 'land') r.land += a; else r.oth += a; }
  });
  Object.values(P0).forEach(r => { r.bal = r.inn - r.out; });
  _pstAt = Date.now(); _pstCN = null;
  return (_pstI = { P: P0, draws, sales });
}
const pstProj = pid => pstIdx().P[pid] || { inn: 0, sales: 0, pin: 0, oin: 0, out: 0, land: 0, oth: 0, pout: 0, bal: 0 };
const pstColl = pid => pstProj(pid).sales;
function pstData(who) {
  const I = pstIdx(), mine = I.draws[who] || [];
  const pids = [...new Set([...list('projects').filter(p => (p.shares || []).some(s => s.partner === who)).map(p => p.id), ...mine.map(t => pstRoot(t.pid))])];
  const per = pids.map(pid => {
    const pct = +((get('projects', pid)?.shares || []).find(s => s.partner === who)?.pct || 0), pr = pstProj(pid), m = mine.filter(t => pstRoot(t.pid) === pid);
    const wd = sum(m.filter(t => t.dir === 'out'), egp), dep = sum(m.filter(t => t.dir === 'in'), egp), fc = sum(m.filter(t => t.dir === 'out' && pstFromColl(t)), egp);
    const share = pr.bal * pct / 100;
    return { pid, name: get('projects', pid)?.name || pid, pct, pr, coll: pr.sales, base: pr.bal, share, wd, dep, fc, oth: wd - fc, due: share - wd };
  }).sort((a, b) => a.pid.localeCompare(b.pid));
  return { per, mv: [...mine].sort((a, b) => (b.date || '').localeCompare(a.date || '')) };
}
const pstTot = (per, k) => sum(per, r => r[k]);
const pstNeg = v => `<span class="num ${v < 0 ? 'bad' : ''}">${N(v)}</span>`;
const pstKpi = (lab, v, strong) => `<div class="card" style="margin:0"><div class="sub">${lab}</div><b class="num ${v < 0 ? 'bad' : ''}" style="${strong ? 'font-size:20px' : ''}">${N(v)}</b></div>`;
const pstRule = () => `<p class="sub">${L('رصيد المشروع = كل الإضافات (تحصيلات العملاء + إيداعات الشركاء + أي داخل تاني) − كل الصرف (ثمن الأرض + باقي المصروفات). مسحوبات الشركاء مش من مصروفات المشروع. نصيب الشريك = نسبته × رصيد المشروع، والرصيد له = نصيبه − استلاماته. بالسالب = هو اللي عليه.', 'Project balance = all money in − all spending. Share = % × balance; due = share − withdrawals.')}</p>`;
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


/* the partner in every project (opened by clicking his name) */
ACT.partnerStmt = el => {
  const id = el.dataset.p, who = pstName(id), { per, mv } = pstData(id), T = k => pstTot(per, k);
  const accN = t => S.accounts?.[t.acc]?.name || t.acc || '';
  const body = `${pstRule()}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:10px 0">
      ${pstKpi(L('نصيبه من رصيد المشروعات', 'His share'), T('share'))}${pstKpi(L('استلاماته', 'Withdrawn'), T('wd'))}${pstKpi(L('الرصيد له / (عليه)', 'Due to him'), T('due'), 1)}</div>
    ${table([{ h: L('المشروع', 'Project') }, { h: L('رصيد المشروع', 'Project balance'), n: 1 }, { h: '%', n: 1 }, { h: L('نصيبه', 'Share'), n: 1 }, { h: L('استلاماته', 'Withdrawn'), n: 1 }, { h: L('الرصيد له', 'Due'), n: 1 }],
      per.map(r => `<tr>${td(`<b>${esc(r.pid || '—')}</b>`)}${td(pstNeg(r.base), 1)}${td(`<span class="num">${P(r.pct)}</span>`, 1)}${td(pstNeg(r.share), 1)}${td(M(r.wd), 1)}${td(`<b>${pstNeg(r.due)}</b>`, 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td(pstNeg(T('share')), 1)}${td(M(T('wd')), 1)}${td(`<b>${pstNeg(T('due'))}</b>`, 1)}`, 'stack')}
    <h3 style="margin-top:14px">${L('كل الاستلامات والإيداعات', 'All movements')} <small>${N(mv.length)}</small></h3>
    ${mv.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('المشروع', 'Project') }, { h: L('النوع', 'Type') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L('الخزينة / البنك', 'Account') }, { h: L('البيان', 'Note') }],
      mv.map(t => `<tr style="${pstFromColl(t) ? 'background:#e3f5e1;color:#1b3a1b' : ''}">${td(D(t.date))}${td(esc(t.pid || ''))}${td(t.dir === 'out' ? L('استلم', 'Took') : L('إيداع', 'Deposit'))}${td(M(egp(t)), 1)}${td(esc(accN(t)))}${td(esc([t.sub, t.note].filter(Boolean).join(' — ')))}</tr>`), '', 'stack') : ''}`;
  modal(L('كشف حساب الشريك: ', 'Partner statement: ') + esc(who), body, `<button class="btn" type="button" data-xl>${L('تنزيل Excel', 'Download Excel')}</button>`, f => {
    dlg().classList.add('wide');
    f.querySelector('[data-xl]').onclick = () => { try {
      const R = Math.round, wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['المشروع', 'رصيد المشروع', 'النسبة %', 'نصيبه', 'استلاماته', 'الرصيد له'], ...per.map(r => [r.pid, R(r.base), r.pct, R(r.share), R(r.wd), R(r.due)]), ['الإجمالي', '', '', R(T('share')), R(T('wd')), R(T('due'))]]), 'الرصيد');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['التاريخ', 'المشروع', 'النوع', 'المبلغ', 'الخزينة', 'البيان'], ...mv.map(t => [t.date || '', t.pid || '', t.dir === 'out' ? 'استلم' : 'إيداع', R(egp(t)), accN(t), [t.sub, t.note].filter(Boolean).join(' — ')])]), 'الحركات');
      wb.Workbook = { Views: [{ RTL: true }] }; XLSX.writeFile(wb, `كشف شريك - ${who}.xlsx`);
    } catch (e) { toast(L('تعذر التنزيل', 'Download failed')); } };
  });
};

/* report 1: «إقرار مراجعة كشف حساب» — one partner in one project, with the project's actual collections */
function pstAck(pid, who) {
  const r = pstData(who).per.find(x => x.pid === pid) || { pct: 0, pr: pstProj(pid), base: pstProj(pid).bal, share: 0, wd: 0, dep: 0, due: 0 }, pr = r.pr;
  const mv = (pstIdx().draws[who] || []).filter(t => pstRoot(t.pid) === pid).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const sl = (pstIdx().sales[pid] || []).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const line = (lab, v, cls = '', bold) => `<tr><td>${bold ? `<b>${lab}</b>` : lab}</td><td class="n"><b class="num ${cls}">${N(v)}</b></td></tr>`;
  return `${pstBack()}<div class="card"><h2 style="text-align:center">${L('إقرار مراجعة كشف الحساب واستلام المبالغ', 'Statement review & receipt acknowledgement')}</h2>
    <div class="bar" style="justify-content:space-between"><span>${L('المشروع', 'Project')}: <b>${esc(pid)}</b></span><span>${L('الشريك', 'Partner')}: <b>${esc(pstName(who))}</b></span><span>${L('حتى تاريخ', 'As of')}: <b>${D(TODAY)}</b></span></div>
    ${pstRule()}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-top:6px">
      <div class="tw"><table data-nf>${line(L('تحصيلات العملاء', 'Customer collections'), pr.sales)}${pr.pin ? line(L('إيداعات الشركاء', 'Partner deposits'), pr.pin) : ''}${pr.oin ? line(L('إضافات أخرى', 'Other money in'), pr.oin) : ''}${line(L('إجمالي الإضافات', 'Total in'), pr.inn, '', 1)}
        ${line(L('ثمن الأرض', 'Land'), -pr.land)}${line(L('باقي المصروفات', 'Other spending'), -pr.oth)}${line(L('رصيد المشروع', 'Project balance'), pr.bal, pr.bal < 0 ? 'bad' : 'br', 1)}</table></div>
      <div class="tw"><table data-nf>${line(L(`نصيب الشريك ${P(r.pct)}`, `Share ${P(r.pct)}`), r.share)}${line(L('إجمالي استلاماته', 'Total withdrawn'), -r.wd)}${line(L('الرصيد له / (عليه)', 'Due to him / (he owes)'), r.due, r.due < 0 ? 'bad' : 'br', 1)}</table></div></div>
    <h3 style="margin-top:14px">${L('استلامات الشريك', 'Partner withdrawals')} <small>${N(mv.filter(t => t.dir === 'out').length)}</small> <span class="pill ok">${L('الأخضر = من تحصيل عميل', 'green = from a customer collection')}</span></h3>
    ${table([{ h: L('التاريخ', 'Date') }, { h: L('البيان', 'Description') }, { h: L('استلم', 'Withdrawn'), n: 1 }, { h: L('إيداع (داخل في رصيد المشروع)', 'Deposit (in project balance)'), n: 1 }],
      mv.map(t => `<tr style="${pstFromColl(t) ? 'background:#e3f5e1;color:#1b3a1b' : ''}">${td(D(t.date))}${td(esc([t.sub, t.note].filter(Boolean).join(' — ')))}${td(t.dir === 'out' ? M(egp(t)) : '', 1)}${td(t.dir === 'in' ? M(egp(t)) : '', 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td('')}${td(M(r.wd), 1)}${td(M(r.dep), 1)}`)}
    <details style="margin-top:14px"><summary style="cursor:pointer"><b>${L('تحصيلات العملاء الفعلية في المشروع', 'Actual customer collections')}</b> — ${N(sl.length)} ${L('حركة', 'entries')} · ${N(pr.sales)} <span class="note">${L('(دوس للتفاصيل)', '(click)')}</span></summary>
      ${table([{ h: L('التاريخ', 'Date') }, { h: L('العميل', 'Customer') }, { h: L('البند', 'Item') }, { h: L('المبلغ', 'Amount'), n: 1 }, { h: L(`نصيبه ${P(r.pct)}`, `His ${P(r.pct)}`), n: 1 }],
        sl.map(t => { const a = (t.dir === 'in' ? 1 : -1) * egp(t); return `<tr>${td(D(t.date))}${td(esc(t.party || get('customers', t.cust)?.name || ''))}${td(esc(t.sub || ''))}${td(pstNeg(a), 1)}${td(pstNeg(a * r.pct / 100), 1)}</tr>`; }),
        `${td(L('الإجمالي', 'Total'))}${td('')}${td('')}${td(M(pr.sales), 1)}${td(M(pr.sales * r.pct / 100), 1)}`, 'stack')}</details>
    ${pstSign([pstName(who)])}</div>`;
}

function pstColls(pid) {
  const sh = (get('projects', pid)?.shares || []).filter(x => x.partner), pIds = [...new Set([...sh.map(x => x.partner), ...PTX().filter(t => pstRoot(t.pid) === pid && pstFromColl(t)).map(t => t.partner)])];
  const g = {}; PTX().filter(t => pstRoot(t.pid) === pid && pstFromColl(t)).forEach(t => { const k = pstCollKey(t); (g[k] = g[k] || { k, date: t.date, ...pstCollLabel(t), by: {} }).by[t.partner] = (g[k].by[t.partner] || 0) + egp(t); });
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

/* report 3: every partner at once + monthly split of the collections they took (like the pivot) */
function pstBal(pf) {
  const I = pstIdx(), ids = [...new Set([...list('projects').filter(p => !pf || p.id === pf).flatMap(p => (p.shares || []).map(s => s.partner)), ...Object.keys(I.draws).filter(k => k && (!pf || I.draws[k].some(t => t.pid === pf)))])].filter(Boolean);
  const lines = ids.flatMap(id => pstData(id).per.filter(x => !pf || x.pid === pf).map(x => ({ id, ...x })));
  const per = ids.map(id => { const L0 = lines.filter(x => x.id === id), T = k => sum(L0, x => x[k]); return { id, L0, share: T('share'), fc: T('fc'), oth: T('oth'), wd: T('wd'), due: T('due') }; }).filter(r => r.L0.length).sort((a, b) => b.share - a.share);
  const TT = k => sum(per, x => x[k]);
  const fcT = Object.values(I.draws).flat().filter(t => t.dir === 'out' && (!pf || pstRoot(t.pid) === pf) && pstFromColl(t));
  const cols = [...new Set(fcT.map(t => t.partner))].sort((a, b) => sum(fcT.filter(t => t.partner === b), egp) - sum(fcT.filter(t => t.partner === a), egp));
  const months = [...new Set(fcT.map(t => (t.date || '').slice(0, 7)))].filter(Boolean).sort().reverse();
  const cell = (arr, id) => { const v = sum(arr.filter(t => t.partner === id), egp); return td(v ? M(v) : '', 1); };
  const mrow = m => { const a = fcT.filter(t => (t.date || '').slice(0, 7) === m), g = {}; a.forEach(t => { const k = `${t.pid}|${pstCollLabel(t).cust}`; (g[k] = g[k] || []).push(t); });
    return `<details class="pst-m"><summary style="cursor:pointer;display:flex;gap:10px;align-items:center"><b style="min-width:80px">${esc(m)}</b><span class="num">${N(sum(a, egp))}</span><span class="note">${N(Object.keys(g).length)} ${L('تحصيل', 'collections')}</span></summary>
      ${table([{ h: L('المشروع', 'Project') }, { h: L('العميل', 'Customer') }, ...cols.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: L('الإجمالي', 'Total'), n: 1 }],
        Object.values(g).map(x => `<tr style="background:#e3f5e1;color:#1b3a1b">${td(esc(x[0].pid || ''))}${td(esc(pstCollLabel(x[0]).cust || '—'))}${cols.map(id => cell(x, id)).join('')}${td(`<b>${M(sum(x, egp))}</b>`, 1)}</tr>`), '', 'stack')}</details>`; };
  return `${pstBack()}<div class="card"><h2 style="text-align:center">${L('رصيد الشركاء', 'Partners’ balances')}</h2>
    <div class="bar" style="justify-content:space-between"><span>${L('المشروع', 'Project')}: <b>${pf ? esc(pf) : L('كل المشروعات', 'All projects')}</b></span><span>${L('حتى تاريخ', 'As of')}: <b>${D(TODAY)}</b></span></div>
    ${pstRule()}
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('نصيبه', 'Share'), n: 1 }, { h: L('استلم من التحصيلات', 'From collections'), n: 1 }, { h: L('استلامات تانية', 'Other withdrawals'), n: 1 }, { h: L('الرصيد له / (عليه)', 'Due'), n: 1 }],
      per.map(r => `<tr>${td(`<a href="#" class="drill" data-act="partnerStmt" data-p="${esc(r.id)}"><b>${esc(pstName(r.id))}</b></a>`)}${td(pstNeg(r.share), 1)}${td(M(r.fc), 1)}${td(M(r.oth), 1)}${td(`<b>${pstNeg(r.due)}</b>`, 1)}</tr>`),
      `${td(L('الإجمالي', 'Total'))}${td(pstNeg(TT('share')), 1)}${td(M(TT('fc')), 1)}${td(M(TT('oth')), 1)}${td(`<b>${pstNeg(TT('due'))}</b>`, 1)}`, 'stack')}
    <h3 style="margin-top:14px">${L('تفصيل كل شريك حسب المشروع', 'Per partner, per project')}</h3>
    ${table([{ h: L('الشريك', 'Partner') }, { h: L('المشروع', 'Project') }, { h: L('رصيد المشروع', 'Project balance'), n: 1 }, { h: '%', n: 1 }, { h: L('نصيبه', 'Share'), n: 1 }, { h: L('استلاماته', 'Withdrawn'), n: 1 }, { h: L('الرصيد له', 'Due'), n: 1 }],
      per.flatMap(r => r.L0.map(x => `<tr>${td(esc(pstName(r.id)))}${td(esc(x.pid || '—'))}${td(pstNeg(x.base), 1)}${td(`<span class="num">${P(x.pct)}</span>`, 1)}${td(pstNeg(x.share), 1)}${td(M(x.wd), 1)}${td(pstNeg(x.due), 1)}</tr>`)), '', 'stack')}
    <h3 style="margin-top:14px">${L('التحصيلات اللي الشركاء استلموها — شهرياً', 'Collections taken by partners — monthly')} <span class="pill ok">${L('دوس على الشهر يفتح التفاصيل', 'click a month')}</span></h3>
    ${months.length ? `${table([{ h: L('الشهر', 'Month') }, ...cols.map(id => ({ h: esc(pstName(id)), n: 1 })), { h: L('الإجمالي', 'Total'), n: 1 }],
        months.map(m => { const a = fcT.filter(t => (t.date || '').slice(0, 7) === m); return `<tr>${td(`<b>${esc(m)}</b>`)}${cols.map(id => cell(a, id)).join('')}${td(`<b>${M(sum(a, egp))}</b>`, 1)}</tr>`; }),
        `${td(L('الإجمالي', 'Total'))}${cols.map(id => cell(fcT, id)).join('')}${td(`<b>${M(sum(fcT, egp))}</b>`, 1)}`, 'stack')}
      <div style="margin-top:10px">${months.map(mrow).join('')}</div>` : `<p class="mut">${L('مفيش تحصيلات مسجلة إن الشركاء استلموها بنفسهم.', 'None recorded.')}</p>`}</div>`;
}
function pstTop() {
  const ps = list('projects').filter(p => (p.shares || []).length).sort((a, b) => a.id.localeCompare(b.id));
  return `<div class="card"><h2>${L('تقارير الشركاء', 'Partner reports')}</h2>
    <div class="bar" style="flex-wrap:wrap;gap:8px"><select name="rpid" data-chg="pstPid" style="max-width:240px"><option value="">${L('— المشروع (القطعة) —', '— project —')}</option>${ps.map(p => `<option value="${esc(p.id)}">${esc(p.id)}${p.name && p.name !== p.id ? ' — ' + esc(p.name) : ''}</option>`).join('')}</select>
      <select name="rp" style="max-width:240px">${opt([['', L('— الشريك —', '— partner —')], ...list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar')).map(p => [p.id, p.name])])}</select>
      <button class="btn pri" data-act="pstRep" data-k="ack">${L('كشف حساب الشريك في القطعة', 'Partner statement for the project')}</button>
      <button class="btn" data-act="pstRep" data-k="bal" style="border-color:#2e7d32;color:#2e7d32">${L('رصيد كل الشركاء', 'All partners’ balances')}</button>
      <button class="btn" data-act="pstRep" data-k="coll">${L('تحصيلات استلمها الشركاء', 'Collections taken by partners')}</button>
      <button class="btn" data-act="pstRep" data-k="all">${L('الشريك في كل المشروعات', 'Partner across all projects')}</button></div>
    <p class="note">${L('١) اختار القطعة والشريك ← «كشف حساب الشريك في القطعة»: رصيد المشروع ونصيبه واستلاماته والرصيد له، وتحتها التحصيلات الفعلية (للطباعة والتوقيع). ٢) «رصيد كل الشركاء»: كلهم مرة واحدة + توزيع التحصيلات شهرياً — اختار قطعة لو عايزه لمشروع واحد. ٣) اختار القطعة ← «تحصيلات استلمها الشركاء»: تسوية التحصيلات اللي الشركاء أخدوها بنفسهم. ٤) اختار الشريك ← «في كل المشروعات».', 'Pick project + partner, or project only, or partner only.')}</p></div>`;
}
if (VIEWS.partners) { const base = VIEWS.partners.render; VIEWS.partners.render = function () {
  _pstI = null; const R = Q.prep;
  if (R?.k === 'ack') return pstAck(R.pid, R.p);
  if (R?.k === 'coll') return pstColls(R.pid);
  if (R?.k === 'bal') return pstBal(R.pid);
  if (R?.k === 'all') { setTimeout(() => ACT.partnerStmt({ dataset: { p: R.p } }), 0); Q.prep = null; }
  return base.apply(this, arguments);
}; }
