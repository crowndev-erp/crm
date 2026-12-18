'use strict';
/* ================= voucher sub-items (البنود الفرعية) the company adds itself =================
   «+ بند جديد» at the bottom of the sub-item list in any voucher adds it on the spot (finance / owner), under the same
   account as the other sub-items of that main item. «إدارة البنود» lists every main item with its sub-items: add,
   remove the ones you added (if no voucher uses them), hide the built-in ones you don't use. Saved in settings 'subs'. */
const SUBS0 = JSON.parse(JSON.stringify(SUBS));
const subsCfg = () => S.settings?.subs || {};
function subsSync() {
  const cfg = subsCfg(), add = cfg.add || {}, hide = cfg.hide || {};
  for (const k of Object.keys(SUBS)) {
    const extra = SUBS[k].filter(s => !SUBS0[k]?.some(b => b[0] === s[0]) && !(add[k] || []).some(a => a[0] === s[0]) && s.__coa);   // keep chart-of-accounts links
    SUBS[k] = [...(SUBS0[k] || []).filter(s => !(hide[k] || []).includes(s[0])), ...(add[k] || []).map(a => [...a]), ...extra];
  }
  for (const k of Object.keys(add)) if (!SUBS[k]) SUBS[k] = add[k].map(a => [...a]);
  if (typeof coaSync === 'function') try { coaSync(); } catch (e) {}
}
const subsCode = (k, dir) => { const xs = (SUBS0[k] || SUBS[k] || []).filter(s => !dir || !s[2] || s[2] === dir); const c = {}; xs.forEach(s => c[s[1]] = (c[s[1]] || 0) + 1); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
const subsCan = () => typeof canFin === 'function' ? canFin() : CAN.owner;
async function subsAdd(k, name, dir) {
  name = String(name || '').trim(); if (!k || !name) return false;
  if ((SUBS[k] || []).some(s => nS(s[0]) === nS(name))) { toast(L('البند ده موجود', 'Already exists')); return 'exists'; }
  const cfg = subsCfg(), { id: _i, by: _b, at: _a, ...keep } = cfg, add = { ...(cfg.add || {}) };
  add[k] = [...(add[k] || []), [name, subsCode(k, dir), ...(dir && (SUBS0[k] || []).some(s => s[2]) ? [dir] : [])]];
  const ok = await save('settings', 'subs', { ...keep, add }, 'sub-add'); if (ok) subsSync(); return ok;
}
{ const r0 = render; render = function () { try { subsSync(); } catch (e) {} return r0.apply(this, arguments); }; }
// «+ بند جديد» inside the voucher form
{ const base = ACT.newTx; ACT.newTx = el => {
  subsSync(); base(el);
  const f = document.querySelector('#dlg #mf'), sel = f && $n(f, 'sub'); if (!sel || !subsCan()) return;
  const dir = el?.dataset?.d;
  const ensure = () => { if (!sel.querySelector('option[value="__new"]') && $n(f, 'cat')?.value) sel.insertAdjacentHTML('beforeend', `<option value="__new">${L('+ بند جديد…', '+ New sub-item…')}</option>`); };
  new MutationObserver(ensure).observe(sel, { childList: true }); ensure();
  const box = document.createElement('div'); box.className = 'wide'; box.hidden = true; box.style.cssText = 'grid-column:1/-1';
  box.innerHTML = `<div class="bar"><input data-subnew placeholder="${L('اسم البند الجديد — مثلًا: مستلزمات نظافة', 'New sub-item name')}" style="max-width:320px"><button class="btn sm pri" type="button" data-subok>${L('إضافة', 'Add')}</button><button class="btn sm ghost" type="button" data-subx>${L('إلغاء', 'Cancel')}</button></div>`;
  sel.closest('label')?.after(box);
  sel.addEventListener('change', () => { box.hidden = sel.value !== '__new'; if (!box.hidden) box.querySelector('input').focus(); });
  box.querySelector('[data-subx]').onclick = () => { box.hidden = true; sel.value = ''; };
  box.querySelector('[data-subok]').onclick = async () => {
    const k = $n(f, 'cat')?.value, n = box.querySelector('input').value.trim(); if (!n) return toast(L('اكتب اسم البند', 'Type a name'));
    const r = await subsAdd(k, n, dir); if (!r) return;
    $n(f, 'cat').dispatchEvent(new Event('change', { bubbles: true })); setTimeout(() => { sel.value = (SUBS[k] || []).find(s => nS(s[0]) === nS(n))?.[0] || ''; sel.dispatchEvent(new Event('change', { bubbles: true })); box.hidden = true; box.querySelector('input').value = ''; }, 50);
    if (r !== 'exists') toast(L('اتضاف البند ✓', 'Sub-item added ✓'));
  };
}; }
// manage all sub-items
ACT.subsManage = () => {
  if (!subsCan()) return toast(L('للمدير المالي', 'Finance only'));
  subsSync(); const cfg = subsCfg(), used = new Set(list('txns').map(t => `${t.cat}|${t.sub}`));
  const keys = Object.keys(CATS).filter(k => SUBS0[k] || (cfg.add || {})[k]);
  const body = () => keys.map(k => { const c = subsCfg(), add = (c.add || {})[k] || [], hide = (c.hide || {})[k] || [];
    return `<details ${k === (Q.subsK || 'admin') ? 'open' : ''}><summary><b>${cat(k)}</b> <span class="sub">(${N((SUBS[k] || []).length)})</span></summary>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">${(SUBS0[k] || []).map(s => `<span class="pill ${hide.includes(s[0]) ? 'mut' : ''}" style="${hide.includes(s[0]) ? 'text-decoration:line-through' : ''}">${esc(s[0])} <a href="#" data-hide="${esc(k)}|${esc(s[0])}" title="${hide.includes(s[0]) ? L('إظهار', 'Show') : L('إخفاء', 'Hide')}">${hide.includes(s[0]) ? '↺' : '✕'}</a></span>`).join('')}
      ${add.map(a => `<span class="pill ok">${esc(a[0])} ${used.has(`${k}|${a[0]}`) ? '' : `<a href="#" data-del="${esc(k)}|${esc(a[0])}" title="${L('مسح', 'Remove')}">✕</a>`}</span>`).join('')}</div>
      <div class="bar"><input data-new="${esc(k)}" placeholder="${L('بند جديد…', 'New sub-item…')}" style="max-width:260px"><button class="btn sm" type="button" data-add="${esc(k)}">${L('+ إضافة', '+ Add')}</button></div></details>`; }).join('');
  modal(L('إدارة البنود الفرعية', 'Sub-items'), `<p class="sub">${L('البنود الأخضر انت اللي ضفتها (تتمسح لو مفيش سند عليها). البنود الأساسية تقدر تخفيها بس (✕) وترجّعها (↺). البند الجديد بيتقيّد على نفس حساب باقي بنود البند الرئيسي.', 'Green = added by you.')}</p><div data-sb>${body()}</div>`, '', f => {
    const re = () => { f.querySelector('[data-sb]').innerHTML = body(); };
    f.addEventListener('click', async e => {
      const a = e.target.closest('[data-add]'), h = e.target.closest('[data-hide]'), d = e.target.closest('[data-del]'); if (!a && !h && !d) return; e.preventDefault();
      if (a) { const k = a.dataset.add; Q.subsK = k; const inp = f.querySelector(`[data-new="${k}"]`); if (await subsAdd(k, inp.value)) re(); return; }
      const [k, n] = (h || d).dataset[h ? 'hide' : 'del'].split('|'); Q.subsK = k;
      const c = subsCfg(), { id: _i, by: _b, at: _a, ...keep } = c;
      if (h) { const hide = { ...(c.hide || {}) }, cur = hide[k] || []; hide[k] = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n]; await save('settings', 'subs', { ...keep, hide }, 'sub-hide'); }
      else { const add = { ...(c.add || {}) }; add[k] = (add[k] || []).filter(x => x[0] !== n); await save('settings', 'subs', { ...keep, add }, 'sub-del'); }
      subsSync(); re();
    });
  });
};
// button on the vouchers screen
{ const base = VIEWS.treasury.tx; if (base) VIEWS.treasury.tx = function () { const h = base.apply(this, arguments); return subsCan() ? h.replace('<span class="grow"></span>', `<span class="grow"></span><button class="btn" data-act="subsManage">${L('إدارة البنود', 'Sub-items')}</button>`) : h; }; }
