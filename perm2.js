'use strict';
/* ================= screen-level permissions + user groups =================
   Each role has a sensible list of screens (ROLE_SCR). Full-access roles have none = every screen their modules allow.
   members.scr {"group/screen": true|false} overrides the role list for that one person.
   settings.ugroups.list [{id, name, role, perm, scr}] = saved groups you can apply to any user. */
const ROLE_SCR = {
  sales: ['sales/crm', 'sales/units', 'me/main'],
  cons: ['projects/proj', 'projects/phases', 'projects/boq', 'projects/stock', 'projects/amana', 'projects/purch', 'projects/certs', 'me/main'],
  site: ['projects/stock', 'projects/purch', 'projects/certs', 'finance/tx', 'finance/acc', 'me/main'],
  cash: ['finance/tx', 'finance/acc', 'finance/day', 'finance/chq', 'sales/inst', 'me/main'],
  pm: ['dash/main', 'finance/appr', 'projects/proj', 'projects/cost', 'projects/vendors', 'projects/purch', 'projects/certs', 'projects/phases', 'projects/boq', 'projects/stock', 'projects/amana', 'sales/units', 'reports/mv', 'me/main'],
  hr: ['hr/main', 'finance/payroll', 'me/main'],
  emp: ['me/main']
};
const ROLE_SCR_MGR = { sales: ['sales/crm', 'sales/units', 'sales/contracts', 'sales/inst', 'sales/late', 'sales/stmt', 'me/main'] };
function scrDefault(m, key) {
  const list = (m.crmMgr && ROLE_SCR_MGR[m.role]) || ROLE_SCR[m.role];
  return list ? list.includes(key) : true;
}
function canScr(g, s) {
  const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner || !window.ACCESS || !ACCESS.on()) return true;
  const m = ACCESS.me(); if (!m) return true; const k = g + '/' + s;
  if (m.scr && typeof m.scr[k] === 'boolean') return m.scr[k];
  return scrDefault(m, k);
}
// the editor: screens grouped by menu, ticked = visible
function scrGrid(m, role) {
  const mm = { ...m, role }, mods = new Set(MODS.map(x => x[0]));
  return `<div class="f wide"><span>${L('الشاشات اللي تظهر له (الدور بيحدد الافتراضي — تقدر تشيل أو تضيف أي شاشة)', 'Screens shown (the role sets the default — tick or untick any screen)')}</span>
    <div id="scrGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:6px">${(window.SCR_ALL || []).map(g => `<div style="border:1px solid var(--line);border-radius:10px;padding:8px 10px"><b>${L(g.ar, g.en)}</b>${g.s.map(x => { const k = g.k + '/' + x[0], on = mm.scr && typeof mm.scr[k] === 'boolean' ? mm.scr[k] : scrDefault(mm, k); return `<label style="display:flex;gap:6px;align-items:center;margin-top:3px"><input type="checkbox" data-scr="${esc(k)}" ${on ? 'checked' : ''}> ${L(x[1], x[2])}</label>`; }).join('')}</div>`).join('')}</div>
    <p class="note">${L('الشاشة بتظهر لو متعلّم عليها هنا وكمان صلاحية الجزء بتاعها في الجدول تحت مش «ممنوع».', 'A screen shows when ticked here and its module is not “No access” below.')}</p></div>`;
}
function scrRead(f) {
  const role = f.querySelector('[name=role]')?.value || 'custom', m = { role, crmMgr: !!f.querySelector('[name=crmMgr]')?.checked }, out = {};
  f.querySelectorAll('[data-scr]').forEach(i => { const k = i.dataset.scr; if (i.checked !== scrDefault(m, k)) out[k] = i.checked; });
  return out;
}
{ const base = ACT.userEdit; ACT.userEdit = el => {
  base(el); const f = dlg()?.querySelector('form') || dlg(), id0 = el?.dataset?.id, m = (id0 && S.members?.[id0]) || {}; if (!f) return;
  const pg = f.querySelector('#pgrid'); if (!pg) return;
  pg.insertAdjacentHTML('beforebegin', `<div id="scrBox" class="wide" style="grid-column:1/-1">${scrGrid(m, f.querySelector('[name=role]').value)}</div>`);
  const gs = S.settings?.ugroups?.list || [];
  f.querySelector('[name=role]')?.closest('label')?.insertAdjacentHTML('beforebegin', `<div class="f wide"><span>${L('مجموعة صلاحيات جاهزة', 'Permission group')}</span><div class="bar" style="margin:4px 0 0"><select id="ugSel" style="max-width:260px"><option value="">${L('— اختار مجموعة لتطبيقها —', '— apply a group —')}</option>${gs.map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select><input id="ugName" placeholder="${L('اسم مجموعة جديدة', 'New group name')}" style="max-width:200px"><button class="btn sm ghost" type="button" id="ugSave">${L('احفظ الإعدادات دي كمجموعة', 'Save these settings as a group')}</button>${gs.length ? `<button class="btn sm ghost" type="button" id="ugDel">${L('حذف المجموعة المختارة', 'Delete the selected group')}</button>` : ''}</div></div>`);
  const roleSel = f.querySelector('[name=role]'), redraw = () => { f.querySelector('#scrBox').innerHTML = scrGrid({ ...m, scr: null, crmMgr: !!f.querySelector('[name=crmMgr]')?.checked }, roleSel.value); };
  roleSel.addEventListener('change', redraw); f.querySelector('[name=crmMgr]')?.addEventListener('change', redraw);
  f.querySelector('#ugSel').onchange = e => { const g = gs.find(x => x.id === e.target.value); if (!g) return; roleSel.value = g.role; f.querySelector('#pgrid').innerHTML = permGrid(g.perm || ROLES[g.role][2]()); f.querySelector('#scrBox').innerHTML = scrGrid({ scr: g.scr, crmMgr: g.crmMgr }, g.role); const cm = f.querySelector('[name=crmMgr]'); if (cm) cm.checked = !!g.crmMgr; toast(L(`اتطبقت مجموعة «${g.name}» — راجع ودوس حفظ`, 'Group applied — review and save')); };
  f.querySelector('#ugSave').onclick = async () => {
    const name = f.querySelector('#ugName').value.trim(); if (!name) return toast(L('اكتب اسم المجموعة (مثلاً: مندوب مبيعات)', 'Type a group name'));
    const perm = Object.fromEntries(MODS.map(([k]) => [k, +(f.querySelector(`[name="p_${k}"]:checked`)?.value || 0)])), role = roleSel.value;
    const it = { id: uid('ug'), name: name.trim(), role, perm, scr: scrRead(f), crmMgr: !!f.querySelector('[name=crmMgr]')?.checked };
    if (await save('settings', 'ugroups', { list: [...gs.filter(g => g.name !== it.name), it] }, 'user-group')) { toast(L('اتحفظت المجموعة ✓', 'Group saved ✓')); f.querySelector('#ugSel').insertAdjacentHTML('beforeend', `<option value="${esc(it.id)}">${esc(it.name)}</option>`); gs.push(it); }
  };
  const del = f.querySelector('#ugDel'); if (del) del.onclick = async () => { const v = f.querySelector('#ugSel').value; if (!v) return toast(L('اختار المجموعة الأول', 'Choose a group first')); await save('settings', 'ugroups', { list: gs.filter(g => g.id !== v) }, 'user-group'); f.querySelector(`#ugSel option[value="${CSS.escape(v)}"]`)?.remove(); };
}; }
// the users list shows how many screens each person sees
{ const base = VIEWS.users.render; VIEWS.users.render = function () {
  const h = base.apply(this, arguments);
  return h.replace(/(<button class="btn sm"[^>]*data-act="userEdit"[^>]*data-id=")([^"]+)(")/g, (all, a, id, c) => { const m = S.members?.[id]; if (!m || (ACCESS.base || CAN).owner && id === ME.id) return all; const n = (window.SCR_ALL || []).reduce((t, g) => t + g.s.filter(x => (m.scr && typeof m.scr[g.k + '/' + x[0]] === 'boolean' ? m.scr[g.k + '/' + x[0]] : scrDefault(m, g.k + '/' + x[0]))).length, 0); return `<span class="note">${N(n)} ${L('شاشة', 'screens')}</span> ` + all; });
}; }
