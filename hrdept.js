'use strict';
/* ================= مواعيد الحضور حسب القسم =================
   Each department (المبيعات، الإدارة، الأوفيس …) can have its own start / end, grace and days off. An employee follows
   his department's schedule (by the «القسم» on his card); his own start / end, if filled, still wins; anyone whose
   department has no schedule follows the general policy. Saved in settings hr.depts. */
const hdDepts = () => [...new Set(list('employees').map(e => String(e.dept || '').trim()).filter(Boolean))];
const hdRow = (d, i) => `<tr data-hd="${i}">${td(`<input data-k="name" value="${esc(d.name || '')}" list="hdNames" placeholder="${L('اسم القسم', 'Department')}" style="min-width:140px">`)}${td(`<input type="time" data-k="start" value="${esc(d.start || '')}">`)}${td(`<input type="time" data-k="end" value="${esc(d.end || '')}">`)}${td(`<input type="number" data-k="grace" value="${esc(d.grace ?? '')}" style="max-width:80px">`)}
  ${td(`<div style="display:flex;gap:6px;flex-wrap:wrap">${DOW.map((n, k) => `<label style="display:flex;gap:3px;align-items:center;white-space:nowrap"><input type="checkbox" data-off="${k}" ${(Array.isArray(d.off) ? d.off : HRS().off || []).map(Number).includes(k) ? 'checked' : ''} style="width:auto">${n}</label>`).join('')}</div>`)}${td(`<span class="note">${N(list('employees').filter(e => e.active !== false && deptKey(e.dept) === deptKey(d.name)).length)}</span>`)}${td(`<button type="button" class="btn sm ghost" data-hdx="${i}">✕</button>`)}</tr>`;
function hdCard() {
  const P = HRS(), ds = P.depts || [];
  return `<div class="card"><h2>${L('مواعيد الحضور حسب القسم', 'Schedules by department')}</h2><p class="note">${L('كل قسم ليه ميعاد حضور وانصراف وسماح وأيام راحة. الموظف بيمشي على مواعيد القسم المكتوب في كارته («القسم / المشروع»)، ولو كاتب في كارته مواعيد خاصة بيه بتتقدّم. القسم اللي مالوش مواعيد هنا بيمشي على اللايحة العامة اللي فوق.', 'Employees follow their department’s schedule.')}</p>
    <datalist id="hdNames">${hdDepts().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <div id="hdBox">${table([{ h: L('القسم', 'Department') }, { h: L('الحضور', 'Start') }, { h: L('الانصراف', 'End') }, { h: L('سماح (دقيقة)', 'Grace') }, { h: L('أيام الراحة', 'Days off') }, { h: L('موظفين', 'Staff') }, { h: '' }], ds.map(hdRow))}</div>
    <div class="bar"><button type="button" class="btn sm" data-act="hdAdd">${L('+ قسم', '+ Department')}</button><span class="grow"></span><button type="button" class="btn pri" data-act="hdSave">${L('حفظ مواعيد الأقسام', 'Save schedules')}</button></div>
    ${(n => n.length ? `<p class="note">${L('أقسام عليها موظفين ومالهاش مواعيد (بتمشي على اللايحة العامة)', 'Departments without a schedule')}: ${n.map(esc).join('، ')}</p>` : '')(hdDepts().filter(n => !deptPol(n)))}</div>`;
}
const hdRead = () => [...document.querySelectorAll('#hdBox tr[data-hd]')].map(r => ({ name: r.querySelector('[data-k=name]').value.trim(), start: r.querySelector('[data-k=start]').value, end: r.querySelector('[data-k=end]').value, grace: r.querySelector('[data-k=grace]').value === '' ? '' : +r.querySelector('[data-k=grace]').value, off: [...r.querySelectorAll('[data-off]:checked')].map(c => +c.dataset.off) }));
ACT.hdAdd = () => { const ds = [...hdRead(), { name: '', start: HRS().start, end: HRS().end, grace: HRS().grace, off: HRS().off }]; document.querySelector('#hdBox').innerHTML = table([{ h: L('القسم', 'Department') }, { h: L('الحضور', 'Start') }, { h: L('الانصراف', 'End') }, { h: L('سماح (دقيقة)', 'Grace') }, { h: L('أيام الراحة', 'Days off') }, { h: L('موظفين', 'Staff') }, { h: '' }], ds.map(hdRow)); };
document.addEventListener('click', e => { const b = e.target.closest('[data-hdx]'); if (b) b.closest('tr').remove(); });
ACT.hdSave = async () => {
  const ds = hdRead().filter(d => d.name); if (new Set(ds.map(d => deptKey(d.name))).size !== ds.length) return toast(L('فيه قسم متكرر', 'Repeated department'));
  if (ds.some(d => !d.start || !d.end)) return toast(L('اكتب ميعاد الحضور والانصراف لكل قسم', 'Start and end for every department'));
  const cur = S.settings?.hr || {}, { id: _i, by: _b, at: _a, ...keep } = cur; if (await save('settings', 'hr', { ...HR0, ...keep, depts: ds }, 'hr-depts')) { toast(L('اتحفظت مواعيد الأقسام ✓', 'Saved ✓')); render(); }
};
{ const base = VIEWS.hr.set; VIEWS.hr.set = function () { const h = base.apply(this, arguments), i = h.indexOf('<div class="card"', 10); return i > 0 ? h.slice(0, i) + hdCard() + h.slice(i) : h + hdCard(); }; }
// the department field on the employee card suggests the departments that have schedules
{ const base = ACT.empEdit; ACT.empEdit = el => { base(el); const inp = document.querySelector('dialog[open] [name=dept]'); if (!inp) return; inp.setAttribute('list', 'hdNamesE');
  inp.insertAdjacentHTML('afterend', `<datalist id="hdNamesE">${[...new Set([...(HRS().depts || []).map(d => d.name), ...hdDepts()])].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`); }; }
