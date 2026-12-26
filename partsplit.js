'use strict';
/* ================= «تقسيم شريك مشترك» — the inverse of «دمج شريكين» =================
   A joint partner («علي صالح وعصام عزت (حساب مشترك)») becomes 2+ separate partners by percentages (default equal):
   every voucher of the joint partner is split into one voucher per partner (same date/account/project; doc gets /1 /2),
   and its share in every project is divided between them. One batch in «الاستيرادات السابقة» with full undo. Owner only. */
['partner-split', 'partner-split-undo'].forEach(a => { if (!LOCK_OK.includes(a)) LOCK_OK.push(a); });
const psTx = id => { const nm = nS(get('partners', id)?.name || '#'); return list('txns').filter(t => t.partner === id || (!t.partner && t.cat === 'partners' && nS(t.party || '') === nm)); };
const psAmt = (a, tg) => { const out = tg.map(x => Math.round(a * x.pct) / 100); out[out.length - 1] = Math.round((a - sum(out.slice(0, -1), v => v)) * 100) / 100; return out; };
ACT.partSplit = () => {
  if (!CAN.owner) return toast(L('للمالك بس', 'Owner only'));
  const ps = list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const po = v => opt([['', L('— اختر —', '—')], ...ps.map(p => [p.id, p.name])], v);
  const row = () => `<div class="pss" style="display:flex;gap:8px;align-items:center;margin:6px 0"><select name="pt" style="flex:1">${po('')}</select><input name="pp" type="number" step="0.01" min="0" max="100" style="max-width:110px" placeholder="%"><button type="button" class="btn sm ghost" data-rm>✕</button></div>`;
  modal(L('تقسيم شريك مشترك لشركاء منفصلين', 'Split a joint partner'), `<div class="fg">${fld('src', L('الشريك المشترك (اللي هيتقسم)', 'Joint partner'), po(''), 'select', 'wide')}</div>
    <p class="sub">${L('يتقسم على:', 'Split into:')}</p><div id="psRows">${row()}${row()}</div>
    <div class="bar"><button type="button" class="btn sm" data-add>${L('+ شريك', '+ Partner')}</button><button type="button" class="btn sm ghost" data-eq>${L('نسب متساوية', 'Equal')}</button><span class="grow"></span><b>${L('الإجمالي', 'Total')}: <span id="psTot" class="num"></span></b></div>
    <div id="psInfo" class="note"></div>
    <p class="note">${L('كل سند للشريك المشترك هيتقسم لسند لكل شريك بنفس التاريخ والخزنة والمشروع (رقم المستند + /1 /2). ونسبته في كل مشروع هتتقسم عليهم. لو الشريك الجديد مش موجود، ضيفه الأول من «+ شريك». العملية تتسجل في «الاستيرادات السابقة» وتقدر تتراجع عنها.', 'Each voucher is split; project shares divided. Undoable.')}</p>`,
    `<button class="btn pri" data-ok>${L('تقسيم', 'Split')}</button>`, f => {
      const box = f.querySelector('#psRows');
      const read = () => [...box.querySelectorAll('.pss')].map(r => ({ partner: r.querySelector('[name=pt]').value, pct: +r.querySelector('[name=pp]').value || 0 })).filter(x => x.partner || x.pct);
      const upd = () => { const t = sum(read(), x => x.pct), e = f.querySelector('#psTot'); e.textContent = P(t); e.className = 'num ' + (Math.abs(t - 100) > .01 ? 'bad' : '');
        const src = $n(f, 'src').value, txs = src ? psTx(src) : [], prj = src ? list('projects').filter(p => (p.shares || []).some(s => s.partner === src)) : [];
        f.querySelector('#psInfo').innerHTML = src ? L(`عليه <b>${N(txs.length)}</b> سند بإجمالي <b>${M(sum(txs, x => +x.amount || 0))}</b>، وله نسبة في <b>${N(prj.length)}</b> مشروع${prj.length ? ': ' + prj.map(p => esc(p.id)).join('، ') : ''}.`, `${txs.length} vouchers, ${prj.length} projects.`) : ''; };
      const eq = () => { const rs = [...box.querySelectorAll('[name=pp]')], n = rs.length; rs.forEach((r, i) => r.value = i < n - 1 ? Math.round(10000 / n) / 100 : Math.round((100 - Math.round(10000 / n) / 100 * (n - 1)) * 100) / 100); upd(); };
      box.addEventListener('click', e => { if (e.target.closest('[data-rm]') && box.children.length > 2) { e.target.closest('.pss').remove(); upd(); } });
      f.querySelector('[data-add]').onclick = () => { box.insertAdjacentHTML('beforeend', row()); eq(); };
      f.querySelector('[data-eq]').onclick = eq; f.addEventListener('input', upd); f.addEventListener('change', upd); eq();
      f.querySelector('[data-ok]').onclick = async () => {
        const src = $n(f, 'src').value, tg = read();
        if (!src) return toast(L('اختار الشريك المشترك', 'Choose the joint partner'));
        if (tg.length < 2 || tg.some(x => !x.partner || !(x.pct > 0))) return toast(L('اختار شريكين على الأقل ونسبة لكل واحد', 'Two partners with shares'));
        if (tg.some(x => x.partner === src)) return toast(L('الشريك المشترك نفسه مينفعش يبقى في القايمة', 'Joint partner cannot be a target'));
        if (new Set(tg.map(x => x.partner)).size !== tg.length) return toast(L('شريك متكرر', 'Repeated partner'));
        if (Math.abs(sum(tg, x => x.pct) - 100) > .01) return toast(L('مجموع النسب لازم 100%', 'Must total 100%'));
        const txs = psTx(src), prj = list('projects').filter(p => (p.shares || []).some(s => s.partner === src));
        if (!txs.length && !prj.length) return toast(L('الشريك ده ملوش سندات ولا نسب', 'Nothing to split'));
        const nm = id => get('partners', id)?.name || id;
        if (!(await askYesNo(L(`هيتقسم «${esc(nm(src))}» على: ${tg.map(x => `${esc(nm(x.partner))} ${P(x.pct)}`).join(' + ')}<br>• ${N(txs.length)} سند هيبقوا ${N(txs.length * tg.length)} سند (الإجمالي زي ما هو)<br>• نسبته في ${N(prj.length)} مشروع هتتقسم<br>متأكد؟`, 'Split?')))) return;
        const moves = [], made = []; S.__bulk = 1; const bid = 'ips' + Date.now().toString(36);
        try {
          for (const t of txs) { const { id, by: _b, at: _a, ...d } = t, parts = psAmt(+t.amount || 0, tg);
            if (!(await save0('txns', id, { ...d, partner: tg[0].partner, party: nm(tg[0].partner), amount: parts[0], doc: d.doc ? d.doc + '/1' : '', psplit: bid }, 'partner-split'))) continue;
            moves.push({ id, old: { partner: t.partner || '', party: t.party || '', amount: t.amount, doc: t.doc || '' } });
            for (let i = 1; i < tg.length; i++) { const nid = uid('t'); if (await save0('txns', nid, { ...d, partner: tg[i].partner, party: nm(tg[i].partner), amount: parts[i], doc: d.doc ? `${d.doc}/${i + 1}` : '', psplit: bid, splitOf: id }, 'partner-split')) made.push(nid); }
          }
          const pm = [];
          for (const p of prj) { const { id, by: _b, at: _a, ...d } = p, old = p.shares || [], s0 = old.find(s => s.partner === src); const sh = old.filter(s => s.partner !== src).map(s => ({ ...s }));
            tg.forEach(x => { const v = Math.round(s0.pct * x.pct) / 100, e = sh.find(s => s.partner === x.partner); if (e) e.pct = Math.round((e.pct + v) * 100) / 100; else sh.push({ partner: x.partner, pct: v }); });
            const df = Math.round((sum(old, s => +s.pct) - sum(sh, s => +s.pct)) * 100) / 100; if (df) { const e = sh.find(s => s.partner === tg[tg.length - 1].partner); e.pct = Math.round((e.pct + df) * 100) / 100; }
            const shareHist = [...(p.shareHist || []), { from: p.sharesFrom || '', to: p.sharesFrom || '', shares: old, why: L('تقسيم شريك مشترك: ', 'Joint partner split: ') + nm(src), by: ME.id || '', at: new Date().toISOString() }];
            if (await save0('projects', id, { ...d, shares: sh, shareHist }, 'partner-split')) pm.push({ id, old }); }
          await db.collection('imports').doc(bid).set({ at: new Date().toISOString(), by: ME.id || '', type: 'psplit', file: L('تقسيم شريك مشترك: ', 'Partner split: ') + nm(src), count: moves.length + made.length, src, moves, made, pm, ids: [] });
        } finally { delete S.__bulk; schedule(); }
        dlg().close(); toast(L(`اتقسم ✓ — ${N(moves.length)} سند بقوا ${N(moves.length + made.length)}، و${N(prj.length)} مشروع`, 'Split ✓')); render();
      };
    });
};
async function psUndo(bid) {
  const b = get('imports', bid); if (!b || b.undone) return;
  if (!(await askYesNo(L(`ترجيع تقسيم الشريك؟ السندات الجديدة (${N((b.made || []).length)}) هتتمسح والأصلية ترجع لمبلغها، ونسب المشروعات ترجع.`, 'Undo split?')))) return;
  S.__bulk = 1; let n = 0;
  try {
    for (const id of b.made || []) { try { await db.collection('txns').doc(id).delete(); const m = { ...S.txns }; delete m[id]; S.txns = m; n++; } catch (e) {} }
    for (const m of b.moves || []) { const t = get('txns', m.id); if (!t) continue; const { id, by: _b, at: _a, psplit: _p, pmove: _m, ...d } = t; if (await save0('txns', id, { ...d, ...m.old }, 'partner-split-undo')) n++; }
    for (const m of b.pm || []) { const p = get('projects', m.id); if (!p) continue; const { id, by: _b, at: _a, ...d } = p; await save0('projects', id, { ...d, shares: m.old, shareHist: (p.shareHist || []).slice(0, -1) }, 'partner-split-undo'); }
    const { id, by: _b, at: _a, ...bd } = b; await save('imports', id, { ...bd, undone: TODAY }, 'partner-split-undo');
  } finally { delete S.__bulk; schedule(); }
  toast(L('رجع زي ما كان ✓', 'Undone ✓')); render();
}
ACT.psUndo = el => psUndo(el.dataset.id);
{ const base = VIEWS.partners.render; VIEWS.partners.render = function () { const h = base.apply(this, arguments);
  const last = list('imports').filter(b => b.type === 'psplit' && !b.undone).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  return !CAN.owner ? h : h.replace(/(data-act="mergePartners">[^<]*<\/button>)/, `$1<button class="btn" data-act="partSplit">${L('تقسيم شريك مشترك', 'Split joint partner')}</button>${last ? `<button class="btn ghost" data-act="psUndo" data-id="${esc(last.id)}" title="${esc(last.file)}">${L('تراجع عن آخر تقسيم', 'Undo last split')}</button>` : ''}`); }; }
/* ---------- «نقل حركات شريك لشريك» — e.g. after a split, what landed on عصام in C157 really belongs to علي ----------
   Pick project + from-partner + to-partner, tick the vouchers (all ticked by default) → they move as they are (amount, date, box unchanged).
   Same batch log as the split, so «تراجع عن آخر تقسيم / نقل» puts them back. */
ACT.partMove = () => {
  if (!CAN.owner) return toast(L('للمالك بس', 'Owner only'));
  const ps = list('partners').sort((a, b) => a.name.localeCompare(b.name, 'ar')), po = v => opt([['', L('— اختر —', '—')], ...ps.map(p => [p.id, p.name])], v);
  modal(L('نقل حركات شريك لشريك تاني في مشروع', 'Move a partner’s vouchers to another partner'), `<div class="fg">
    ${fld('pid', L('المشروع', 'Project'), projOpts2(), 'select')}${fld('from', L('من الشريك', 'From partner'), po(''), 'select')}${fld('to', L('إلى الشريك', 'To partner'), po(''), 'select')}</div>
    <div id="pmList" class="note">${L('اختار المشروع والشريك اللي الحركات عليه دلوقتي', 'Pick the project and partner')}</div>
    <p class="note">${L('الحركات بتتنقل زي ما هي (نفس المبلغ والتاريخ والخزنة) — بيتغيّر اسم الشريك بس. نسب المشروع مش بتتغيّر؛ عدّلها من «تعديل النسب» لو محتاج. تقدر تتراجع من «تراجع عن آخر تقسيم / نقل».', 'Vouchers move as they are; shares unchanged. Undoable.')}</p>`,
    `<button class="btn pri" data-ok>${L('نقل المحدد', 'Move selected')}</button>`, f => {
      const txs = () => { const pid = $n(f, 'pid').value, fr = $n(f, 'from').value; return pid && fr ? psTx(fr).filter(t => t.pid === pid).sort((a, b) => String(a.date).localeCompare(String(b.date))) : []; };
      const draw = () => { const xs = txs(), box = f.querySelector('#pmList');
        box.innerHTML = !xs.length ? L('مفيش حركات للشريك ده في المشروع ده', 'No vouchers') : `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-all checked style="width:auto"> <b>${L('الكل', 'All')} (${N(xs.length)}) — ${L('إيداعات', 'in')} ${M(sum(xs.filter(t => t.dir === 'in'), t => +t.amount))} · ${L('مسحوبات', 'out')} ${M(sum(xs.filter(t => t.dir === 'out'), t => +t.amount))}</b></label>
          <div style="max-height:280px;overflow:auto;margin-top:6px">${xs.map(t => `<label style="display:flex;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid var(--line)"><input type="checkbox" data-t="${esc(t.id)}" checked style="width:auto"><span class="num">${D(t.date)}</span> · ${esc(t.sn || t.doc || '')} · ${t.dir === 'in' ? L('إيداع', 'in') : L('سحب', 'out')} <b class="num">${M(+t.amount)}</b> <span class="note">${esc(t.sub || '')}</span></label>`).join('')}</div>`;
        const all = box.querySelector('[data-all]'); if (all) all.onchange = () => box.querySelectorAll('[data-t]').forEach(c => c.checked = all.checked); };
      ['pid', 'from'].forEach(k => $n(f, k).addEventListener('change', draw));
      f.querySelector('[data-ok]').onclick = async () => {
        const pid = $n(f, 'pid').value, fr = $n(f, 'from').value, to = $n(f, 'to').value, ids = [...f.querySelectorAll('[data-t]:checked')].map(c => c.dataset.t);
        if (!pid || !fr || !to) return toast(L('اختار المشروع والشريكين', 'Pick project and partners')); if (fr === to) return toast(L('نفس الشريك', 'Same partner'));
        if (!ids.length) return toast(L('مفيش حركات محددة', 'Nothing selected'));
        const nm = id => get('partners', id)?.name || id, xs = ids.map(i => get('txns', i)).filter(Boolean);
        if (!(await askYesNo(L(`هيتنقل ${N(xs.length)} حركة في ${esc(pid)} من «${esc(nm(fr))}» إلى «${esc(nm(to))}» (إجمالي ${M(sum(xs, t => +t.amount))}). كمّل؟`, 'Move?')))) return;
        const bid = 'ipm' + Date.now().toString(36), moves = []; S.__bulk = 1;
        try { for (const t of xs) { const { id, by: _b, at: _a, ...d } = t;
            if (await save0('txns', id, { ...d, partner: to, party: nm(to), pmove: bid }, 'partner-split')) moves.push({ id, old: { partner: t.partner || '', party: t.party || '', amount: t.amount, doc: t.doc || '' } }); }
          await db.collection('imports').doc(bid).set({ at: new Date().toISOString(), by: ME.id || '', type: 'psplit', file: L(`نقل حركات ${nm(fr)} ← ${nm(to)} في ${pid}`, `Move ${nm(fr)} → ${nm(to)} in ${pid}`), count: moves.length, moves, made: [], pm: [], ids: [] });
        } finally { delete S.__bulk; schedule(); }
        dlg().close(); toast(L(`اتنقل ${N(moves.length)} حركة ✓`, 'Moved ✓')); render();
      };
    });
};
{ const base = VIEWS.partners.render; VIEWS.partners.render = function () { const h = base.apply(this, arguments);
  return !CAN.owner ? h : h.replace(/(data-act="partSplit">[^<]*<\/button>)/, `$1<button class="btn" data-act="partMove">${L('نقل حركات شريك لشريك', 'Move partner vouchers')}</button>`).replace(L('تراجع عن آخر تقسيم', 'Undo last split'), L('تراجع عن آخر تقسيم / نقل', 'Undo last split / move')); }; }
