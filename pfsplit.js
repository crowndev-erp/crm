'use strict';
/* ================= split a portfolio («محفظة مشروعات») into its own projects =================
   The portfolio's movements are grouped by counterparty (المتعامل: B24, B25, c7, أرض دهشور, مول …) like the pivot.
   Each group can stay in the portfolio, become a new project, or move to an existing project.
   New projects are made «تابع للمحفظة» (project.parent): they get their own card, numbers and screens, but for the
   partners they still count inside the portfolio — the partners' shares stay on the portfolio, so their statements
   don't change. Every split is logged and can be undone (movements go back to the portfolio). */
if (typeof LOCK_OK !== 'undefined') ['split-move', 'split-undo'].forEach(a => LOCK_OK.includes(a) || LOCK_OK.push(a));
const pfKey = t => sdNorm(t.party || '') || '—';
const pfKids = pid => list('projects').filter(p => p.parent === pid);
// the project a counterparty name points to (B24 → project B24), and the link already set on the group's movements
const pfMatch = name => { const n = sdNorm(name).replace(/\s+/g, ''); const p = list('projects').find(p => sdNorm(p.id).replace(/\s+/g, '') === n || sdNorm(p.name).replace(/\s+/g, '') === n); return p?.id || ''; };
const pfFundOf = g => { const f = [...new Set(g.ids.map(id => get('txns', id)?.fund).filter(Boolean))]; return f.length === 1 ? f[0] : ''; };
ACT.pfSplit = el => {
  if (!CAN.owner) return toast(L('للمالك بس', 'Owner only'));
  const pid = el.dataset.p, P = get('projects', pid); if (!P) return;
  const tx = list('txns').filter(t => t.pid === pid && t.cat !== 'xfer' && t.cat !== 'ico');
  const G = {}; tx.forEach(t => { const k = pfKey(t), g = G[k] = G[k] || { k, name: t.party || '—', ids: [], inn: 0, out: 0, cats: {} }; g.ids.push(t.id); const a = egp(t); t.dir === 'in' ? g.inn += a : g.out += a; g.cats[t.cat] = (g.cats[t.cat] || 0) + 1; });
  const gs = Object.values(G).sort((a, b) => (b.inn + b.out) - (a.inn + a.out));
  const isPartnerG = g => Object.keys(g.cats).every(c => c === 'partners');
  const codeOf = n => String(n || '').trim().replace(/[^\w\u0600-\u06FF\-]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  const last = list('imports').filter(b => b.type === 'pjsplit' && b.pid === pid && !b.undone).sort((a, b) => (b.at || '').localeCompare(a.at || ''))[0];
  const projSel = (i, cur) => `<select name="to_${i}" style="max-width:190px"><option value="__keep">${L('يفضل في المحفظة', 'Stay')}</option><option value="__new" ${cur === '__new' ? 'selected' : ''}>${L('مشروع جديد تابع ←', 'New project →')}</option>${list('projects').filter(p => p.id !== pid).sort((a, b) => a.id.localeCompare(b.id)).map(p => `<option value="f:${esc(p.id)}" ${cur === 'f:' + p.id ? 'selected' : ''}>${L('تمويل لمشروع', 'Funding for')} ${esc(p.id)}</option>`).join('')}</select>`;
  modal(L('تقسيم المحفظة لمشروعات', 'Split the portfolio') + ' — ' + esc(pid), `
    <p class="sub">${L('حركات المحفظة متجمّعة حسب المتعامل (زي الـ Pivot). اختار لكل مجموعة: تفضل في المحفظة، ولا تبقى مشروع جديد تابع للمحفظة، ولا تتنقل لمشروع موجود.', 'Grouped by counterparty. Choose for each group.')}</p>
    <div class="alert">${L('«تمويل لمشروع»: للقطع اللي موجودة أصلًا كمشروع ليه شركاء (B24، B25، c7…) — الحركات بتفضل في المحفظة ومحدش بيتنقل، بس بتتربط بالمشروع عشان تشوف المحفظة مموّلة كل قطعة بكام وراجعلها كام، وحصتها فيها. «مشروع جديد تابع»: للحاجات اللي مالهاش مشروع (أرض، حجز…) — بتبقى مشروع لوحدها لكن حساب شركاء المحفظة بيفضل شاملها.', 'Funding keeps movements in the portfolio and links them; new projects stay inside the partners\' balance.')}</div>
    ${last ? `<div class="bar"><span class="note">${L('آخر تقسيم', 'Last split')}: ${D(String(last.at).slice(0, 10))} · ${N((last.moves || []).length)} ${L('حركة', 'moves')}</span><span class="grow"></span><button class="btn sm" data-undo="${esc(last.id)}">${L('تراجع عنه', 'Undo it')}</button></div>` : ''}
    ${table([{ h: L('المتعامل', 'Counterparty') }, { h: L('حركات', 'Moves'), n: 1 }, { h: L('وارد', 'In'), n: 1 }, { h: L('صرف', 'Out'), n: 1 }, { h: L('الرصيد', 'Balance'), n: 1 }, { h: L('تروح فين', 'Goes to') }, { h: L('كود المشروع الجديد', 'New code') }],
      gs.map((g, i) => `<tr>${td(`<b>${esc(g.name)}</b>${isPartnerG(g) ? ` <span class="pill mut">${L('شركاء', 'partners')}</span>` : ''}${pfFundOf(g) ? ` <span class="pill ok">${L('مربوط بـ', 'linked to')} ${esc(pfFundOf(g))}</span>` : ''}`)}${td(N(g.ids.length), 1)}${td(N(g.inn), 1)}${td(N(g.out), 1)}${td(`<span class="num ${g.inn - g.out < 0 ? 'bad' : ''}">${N(g.inn - g.out)}</span>`, 1)}${td(projSel(i, pfFundOf(g) ? 'f:' + pfFundOf(g) : !isPartnerG(g) && pfMatch(g.name) ? 'f:' + pfMatch(g.name) : ''))}${td(`<input name="code_${i}" value="${esc(get('projects', codeOf(g.name)) ? '' : codeOf(g.name))}" placeholder="B24" style="max-width:120px" dir="auto">`)}</tr>`),
      `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td(N(tx.length), 1)}${td(N(sum(gs, g => g.inn)), 1)}${td(N(sum(gs, g => g.out)), 1)}${td(N(sum(gs, g => g.inn - g.out)), 1)}<td></td><td></td></tr>`, 'stack')}
    <p class="note">${L('حركات الشركاء (إيداعات ومسحوبات) سيبها في المحفظة. والقطعة اللي ليها نفس الكود في كذا سطر (مثلًا «B25» تحت المشاريع وتحت التحصيلات) بتتجمع لوحدها لأنها نفس المتعامل.', 'Keep partner movements in the portfolio.')}</p>`,
    `<button class="btn pri" data-ok>${L('معاينة وتنفيذ', 'Preview & run')}</button>`, f => {
      f.querySelector('[data-undo]')?.addEventListener('click', e => pfUndo(e.target.dataset.undo));
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), plan = [];
        for (const [i, g] of gs.entries()) { const to = o['to_' + i]; if (!to || to === '__keep') continue;
          if (to === '__new') { const c = codeOf(o['code_' + i]); if (!c) return toast(L(`اكتب كود المشروع الجديد لـ «${g.name}»`, 'Type the new code')); if (get('projects', c)) return toast(L(`الكود ${c} موجود — اختار «نقل إلى ${c}» أو كود تاني`, 'Code exists')); plan.push({ g, to: c, isNew: true }); }
          else if (to.startsWith('f:')) plan.push({ g, to: to.slice(2), fund: true });
          else plan.push({ g, to, isNew: false }); }
        if (!plan.length) return toast(L('مفيش مجموعة اتحدد لها مكان', 'Nothing chosen'));
        const dup = plan.filter(x => x.isNew).map(x => x.to); if (new Set(dup).size !== dup.length) return toast(L('فيه كودين متكررين', 'Duplicate codes'));
        const ext = plan.filter(x => !x.isNew && !x.fund && get('projects', x.to)?.parent !== pid);
        if (!(await askYesNo(`${L('هيتعمل', 'Will')}:<br>${plan.map(x => `• ${esc(x.g.name)} (${N(x.g.ids.length)} ${L('حركة', 'moves')}) → ${x.fund ? L('تفضل في المحفظة ومربوطة كتمويل لـ', 'stay, linked as funding for') + ' ' : x.isNew ? L('مشروع جديد', 'new project') + ' ' : ''}<b>${esc(x.to)}</b>`).join('<br>')}${ext.length ? `<br><br><b class="bad">⚠ ${L(`${ext.length} مجموعة رايحة لمشروع مش تابع للمحفظة — فلوسها هتطلع من حساب شركاء المحفظة وتدخل حساب شركاء المشروع ده.`, 'Moving to a non-linked project changes partner balances.')}</b>` : ''}<br><br>${L('متأكد؟', 'Sure?')}`))) return;
        const now = new Date().toISOString(), moves = []; S.__bulk = 1;
        try {
          for (const x of plan) {
            if (x.fund) { for (const id of x.g.ids) { const t = get('txns', id); if (!t || t.fund === x.to) continue; const { by: _b, at: _a, ...d } = t; if (await save0('txns', id, { ...d, fund: x.to }, 'split-move')) moves.push({ id, fund: x.to, fund0: t.fund || '' }); } continue; }
            if (x.isNew) await save('projects', x.to, { name: x.g.name, parent: pid, region: P.region || '', sector: P.sector || 'res', co: P.co || '', ptype: P.ptype || '', shares: [] }, 'split-new');
            for (const id of x.g.ids) { const t = get('txns', id); if (!t) continue; const { by: _b, at: _a, ...d } = t; if (await save0('txns', id, { ...d, pid: x.to }, 'split-move')) moves.push({ id, from: pid, to: x.to }); }
            for (const c of ['contracts', 'units', 'cheques']) for (const r of list(c).filter(r => r.pid === pid && pfKey(r.party ? r : { party: get('units', r.unit)?.code || r.code || '' }) === x.g.k)) { const { id, by: _b, at: _a, ...d } = r; if (await save0(c, id, { ...d, pid: x.to }, 'split-move')) moves.push({ c, id, from: pid, to: x.to }); }
          }
          await db.collection('imports').doc('isp' + Date.now().toString(36)).set({ at: now, by: ME.id || '', type: 'pjsplit', pid, file: L('تقسيم المحفظة', 'Portfolio split') + ' ' + pid, count: moves.length, moves, ids: [] });
        } finally { delete S.__bulk; schedule(); }
        dlg().close(); toast(L(`اتنقلت ${N(moves.length)} حركة ✓`, `${moves.length} moved ✓`)); render();
      };
    });
};
async function pfUndo(bid) {
  const b = get('imports', bid); if (!b) return;
  if (!(await askYesNo(L(`ترجيع ${N((b.moves || []).length)} حركة للمحفظة ${b.pid}؟ المشروعات الجديدة هتفضل موجودة فاضية وتقدر تمسحها.`, 'Undo the split?')))) return;
  S.__bulk = 1; let n = 0;
  try { for (const m of b.moves || []) { const c = m.c || 'txns', r = get(c, m.id);
      if (m.fund && r) { const { by: _b, at: _a, ...d } = r; if (await save0(c, m.id, { ...d, fund: m.fund0 || '' }, 'split-undo')) n++; continue; }
      if (!r || r.pid !== m.to) continue; const { by: _b, at: _a, ...d } = r; if (await save0(c, m.id, { ...d, pid: m.from }, 'split-undo')) n++; }
    const { id, by: _b, at: _a, ...bd } = b; await save('imports', id, { ...bd, undone: TODAY }, 'split-undo'); } finally { delete S.__bulk; schedule(); }
  dlg()?.close(); toast(L(`رجعت ${N(n)} حركة ✓`, 'Undone ✓')); render();
}
// project page: the split button (owner), and the «portfolio» line on linked projects
{ const base = VIEWS.projects.render; VIEWS.projects.render = function () {
  const h = base.apply(this, arguments), pid = Q.project; const p = pid && get('projects', pid);
  if (!p || !h.includes('data-act="phHome"')) return h;
  const kids = pfKids(pid);
  const extra = (CAN.owner ? ` <button class="btn" data-act="pfSplit" data-p="${esc(pid)}">${L('تقسيم لمشروعات', 'Split into projects')}</button>` : '')
    + (p.parent ? ` <span class="pill">${L('تابع لمحفظة', 'Part of portfolio')} <a href="#" data-act="phOpen" data-id="${esc(p.parent)}">${esc(p.parent)}</a></span>` : '')
    + (kids.length ? ` <span class="pill">${N(kids.length)} ${L('مشروع تابع', 'linked projects')}: ${kids.map(k => `<a href="#" data-act="phOpen" data-id="${esc(k.id)}">${esc(k.id)}</a>`).join(' · ')}</span>` : '');
  return h.replace('<span class="grow"></span>', extra + '<span class="grow"></span>');
}; }
/* ---------- the portfolio's funding of other projects, and its stake in them ---------- */
const pfCrown = () => list('partners').find(p => /كراون|crown/i.test(p.name || ''))?.id || '';
function pfFundCard(pid) {
  const P = get('projects', pid), tx = list('txns').filter(t => t.pid === pid && t.fund);
  if (!tx.length) return '';
  const who = P.fundPartner || pfCrown(), pd = who ? pstData(who) : { per: [] };
  const G = by(tx, t => t.fund);
  const rows = Object.entries(G).sort().map(([f, a]) => {
    const out = sum(a.filter(t => t.dir === 'out'), egp), inn = sum(a.filter(t => t.dir === 'in'), egp), r = pd.per.find(x => x.pid === f);
    return { f, out, inn, net: out - inn, dep: r ? r.dep - r.wd : 0, pct: r?.pct || 0, share: r?.share || 0, has: !!r };
  });
  const T = k => sum(rows, r => r[k]);
  return `<div class="card"><h2>${L('تمويل المحفظة للمشروعات', 'Portfolio funding of projects')}</h2>
    <p class="sub">${L('فلوس المحفظة اللي راحت لكل مشروع واللي رجعت منه، وقصادها الشريك اللي الفلوس دي دخلت باسمه في المشروع ده.', 'Money the portfolio put into each project and got back, against the partner it entered under.')}</p>
    <div class="bar"><label class="f" style="max-width:280px">${L('الفلوس دخلت المشروعات باسم الشريك', 'Entered the projects under partner')}<select data-chg="pfPartner" data-p="${esc(pid)}">${opt([['', '—'], ...list('partners').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar')).map(p => [p.id, p.name])], who)}</select></label></div>
    ${table([{ h: L('المشروع', 'Project') }, { h: L('المحفظة دفعت', 'Funded'), n: 1 }, { h: L('رجع للمحفظة', 'Returned'), n: 1 }, { h: L('صافي التمويل', 'Net funded'), n: 1 }, { h: L('صافي إيداعات الشريك في المشروع', 'Partner net deposits'), n: 1 }, { h: L('الفرق', 'Difference'), n: 1 }, { h: L('نسبته', 'Share %'), n: 1 }, { h: L('قيمة حصته من رصيد المشروع', 'Value of his share'), n: 1 }],
      rows.map(r => `<tr>${td(`<a href="#" data-act="phOpen" data-id="${esc(r.f)}"><b>${esc(r.f)}</b></a>`)}${td(N(r.out), 1)}${td(N(r.inn), 1)}${td(`<b>${N(r.net)}</b>`, 1)}${td(r.has ? N(r.dep) : `<span class="sub">${L('مش شريك فيه', 'not a partner')}</span>`, 1)}${td(r.has ? `<span class="num ${Math.abs(r.net - r.dep) > 1 ? 'bad' : 'ok'}">${N(r.net - r.dep)}</span>` : '—', 1)}${td(r.pct ? N(r.pct) + '%' : '—', 1)}${td(N(r.share), 1)}</tr>`),
      `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td(N(T('out')), 1)}${td(N(T('inn')), 1)}${td(`<b>${N(T('net'))}</b>`, 1)}${td(N(T('dep')), 1)}${td(N(T('net') - T('dep')), 1)}<td></td>${td(`<b>${N(T('share'))}</b>`, 1)}</tr>`, 'stack')}
    <p class="note">${L('«الفرق» لازم يبقى صفر: لو فيه فرق يبقى فيه تمويل اتسجل في المحفظة ومادخلش المشروع باسم الشريك ده (أو العكس) — راجعه. وقيمة الحصة = نسبة الشريك × رصيد المشروع النقدي.', 'Difference should be zero.')}</p></div>`;
}
ACT.pfPartner = async el => { const p = get('projects', el.dataset.p); if (!p) return; const { id, by: _b, at: _a, ...d } = p; if (await save('projects', id, { ...d, fundPartner: el.value }, 'portfolio-partner')) render(); };
{ const base = VIEWS.projects.render; VIEWS.projects.render = function () {
  const h = base.apply(this, arguments), pid = Q.project;
  if (!pid || !get('projects', pid) || !h.includes('data-act="phHome"')) return h;
  const c = pfFundCard(pid); if (!c) return h;
  const i = h.indexOf('<div class="grid2">'); return i < 0 ? h + c : h.slice(0, i) + c + h.slice(i);
}; }
