'use strict';
/* ---------- names of people: cached, filled once and re-rendered (the record keeps only the id) ---------- */
const NAMES = {}, NAMEQ = new Set(); let NAMET = 0;
function uname(id) {
  if (!id) return L('النظام', 'System');
  if (id === ME.id && ME.name) return esc(ME.name);
  if (NAMES[id] !== undefined) return esc(NAMES[id] || L('مستخدم', 'User') + ' ' + String(id).slice(-4));
  NAMEQ.add(id); clearTimeout(NAMET);
  NAMET = setTimeout(async () => { const ids = [...NAMEQ]; NAMEQ.clear(); let ps = {}; try { if (U) ps = (await U.profiles(ids)) || {}; } catch (e) {} ids.forEach(i => { NAMES[i] = ps?.[i]?.name || ps?.[i]?.email || ''; }); render(); }, 60);
  return '…';
}
/* ================= USERS & PERMISSIONS (in-app roles on top of the page's sharing) ================= */
const MODS = [['dash', 'لوحة المتابعة', 'Overview'], ['appr', 'الاعتمادات', 'Approvals'], ['crm', 'العملاء المحتملون (CRM)', 'Leads (CRM)'], ['sales', 'العقود والوحدات', 'Contracts & units'], ['collect', 'متابعة التحصيل والأقساط', 'Collections'], ['projects', 'المشروعات', 'Projects'], ['construction', 'المقاولات والموردين', 'Contractors'], ['malls', 'المولات والإيجارات', 'Malls & leases'], ['treasury', 'الخزينة والبنوك', 'Cash & banks'], ['liabs', 'الالتزامات والمدفوعات', 'Obligations'], ['payroll', 'المرتبات والعمولات', 'Payroll'], ['partners', 'الشركاء والأرباح', 'Partners'], ['summary', 'التقرير المجمع', 'Consolidated report'], ['reports', 'التقارير', 'Reports'], ['coa', 'دليل الحسابات والقيود', 'Ledger'], ['import', 'استيراد Excel', 'Import'], ['recon', 'مطابقة البيانات', 'Reconcile'], ['audit', 'سجل التدقيق', 'Audit'], ['backup', 'النسخ الاحتياطي', 'Backup'], ['stock', 'المخازن وتحويل الخامات', 'Site stores'], ['trade', 'التجارة وتمويل الخامات', 'Materials financing'], ['hr', 'الموارد البشرية والرواتب', 'HR & payroll'], ['me', 'صفحتي (بوابة الموظف)', 'My page']];
const MOD_ALIAS = { dues: 'collect', liabsList: 'liabs', vault: 'treasury' };
const LV = [['0', 'ممنوع', 'No access'], ['1', 'عرض', 'View'], ['2', 'إدخال', 'Enter'], ['3', 'اعتماد', 'Approve']];
const allL = v => Object.fromEntries(MODS.map(([k]) => [k, v]));
const ROLES = {
  owner: ['مالك (كل الصلاحيات زي صاحب النظام)', 'Co-owner (full access)', () => allL(3)],
  fin: ['مدير مالي', 'Finance manager', () => allL(3)],
  rev: ['مراجع ومعتمد (مالي)', 'Reviewer / approver', () => ({ ...allL(3), import: 1, backup: 1 })],
  acct: ['محاسب', 'Accountant', () => ({ ...allL(2), audit: 1, backup: 0 })],
  cash: ['أمين خزينة', 'Cashier', () => ({ ...allL(0), dash: 1, treasury: 2, collect: 2, liabs: 1, payroll: 2, projects: 1 })],
  sales: ['مبيعات', 'Sales', () => ({ ...allL(0), dash: 1, projects: 1, sales: 2, crm: 2, collect: 2 })],
  cons: ['مهندس / مسؤول مقاولات', 'Construction', () => ({ ...allL(0), dash: 1, projects: 1, construction: 2, stock: 2 })],
  hr: ['شؤون العاملين', 'HR / payroll', () => ({ ...allL(0), payroll: 2, hr: 2, me: 1 })],
  mgmt: ['إدارة عليا (عرض)', 'Management (view)', () => ({ ...allL(1), import: 0, backup: 0 })],
  pm: ['مدير مشروع', 'Project manager', () => ({ ...allL(0), dash: 1, appr: 3, projects: 2, construction: 3, stock: 3, sales: 1, summary: 1 })],
  site: ['محاسب موقع', 'Site accountant', () => ({ ...allL(0), treasury: 2, construction: 2, projects: 1, stock: 2 })],
  cacc: ['محاسب الشركة', 'Company accountant', () => ({ ...allL(2), appr: 1, users: 0, audit: 1, backup: 0, coa: 1 })],
  emp: ['موظف (صفحته الشخصية بس)', 'Employee (own page only)', () => ({ ...allL(0), me: 1 })],
  custom: ['مخصص', 'Custom', () => allL(0)]
};
// screens with company-wide money (balances, project analysis, ledger): finance manager only, unless the user is given «sees everything»
const FIN_ONLY = ['dash', 'summary', 'reports', 'coa', 'partners'];
const roleLab = k => ROLES[k] ? L(ROLES[k][0], ROLES[k][1]) : k;
window.ACCESS = {
  base: null,
  on() { return !!(db && (window.DOMAIN || Object.keys(S.members || {}).length)); },
  me() { return (S.members || {})[ME.id] || null; },
  admin() { const b = this.base || CAN; return !!b.owner || (!this.on() ? !!b.approve : this.me()?.role === 'fin' && !!b.approve); },
  lvl(mod) {
    const b = this.base || CAN; if (b.owner || !this.on()) return 3;
    if (mod === 'users') return this.admin() ? 3 : 0;
    if (mod === 'data') return Math.max(this.lvl('import'), this.lvl('recon'));
    if (mod === 'access') return this.admin() ? 3 : this.lvl('audit');
    mod = MOD_ALIAS[mod] || mod;
    if (FIN_ONLY.includes(mod) && !this.fullFin()) return 0;
    const m = this.me(); if (!m) return window.DOMAIN && mod === 'me' ? 1 : 0;   // domain: an activated account not yet given a role sees only «صفحتي»
    if (m.active === false) return 0;
    if (m.role === 'emp') return mod === 'me' ? 2 : 0;           // an employee sees his own page and nothing else
    if (mod === 'me') return m.emp ? 1 : 0;
    const p = m.perm || (ROLES[m.role] || ROLES.custom)[2](); return +(p[mod] ?? 0);
  },
  see(mod) { return this.lvl(mod) > 0; },
  // finance manager (or a user explicitly allowed): every treasury, every balance, every analysis
  fullFin() { const b = this.base || CAN; if (b.owner || !this.on()) return true; const m = this.me(); return !!m && m.active !== false && (m.role === 'fin' || !!m.seeAll); },
  // treasuries this user may see; null = all
  myAccs() { if (this.fullFin()) return null; return new Set(this.me()?.accs || []); },
  apply(mod) {
    if (!this.base && db && LOADED.size) this.base = { ...CAN, real: CAN.owner };
    const b = this.base; if (!b) return;
    // a second owner: a user the real owner gave the role «مالك», shared on the page as Editor
    const mm = this.me(); b.owner = !!b.real || !!(mm && mm.role === 'owner' && mm.active !== false && b.approve);
    const sub = VIEWS[mod]?.sub?.(), l = this.lvl(sub || mod);
    CAN.owner = b.owner; CAN.write = b.write && l >= 2; CAN.approve = b.approve && l >= 3;
  },
  label() {
    const b = this.base || CAN; if (b.owner) return L('المالك — كل الصلاحيات', 'Owner — full access');
    const m = this.on() && this.me(); return m ? roleLab(m.role) + (m.active === false ? ' · ' + L('موقوف', 'suspended') : '') : null;
  }
};
// who may take data out (Excel / PDF of screens / backup) and who may load Excel files in
const canExport = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner || !window.ACCESS || !ACCESS.on()) return true; const m = ACCESS.me(); return !!m && m.active !== false && (m.exp ?? m.role === 'fin'); };
const canImport = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner || !window.ACCESS || !ACCESS.on()) return true; const m = ACCESS.me(); return !!m && m.active !== false && (m.imp ?? m.role === 'fin'); };
// an employee (role emp) gets only his own HR records; everything else is empty for him
const EMP_OWN = { employees: x => x.id, attm: x => x.emp, leaves: x => x.emp, hrx: x => x.emp, slips: x => x.emp };
window.ACLF = (c, a) => {
  const mm = window.ACCESS && ACCESS.on() && !(ACCESS.base || CAN).owner ? ACCESS.me() : null;
  // domain: an activated account with no role yet sees no records at all (only the waiting page)
  if (!mm && window.DOMAIN && window.ACCESS && ACCESS.on() && !(ACCESS.base || CAN).owner) return c === 'settings' || c === 'members' ? a : [];
  // an employee sees his own HR records; a direct manager also sees his team's profile, attendance and requests
  const mine = c => { const f = EMP_OWN[c]; if (!f || !mm.emp) return []; const team = ['employees', 'attm', 'leaves'].includes(c) ? new Set([mm.emp, ...Object.entries(S.employees || {}).filter(([, e]) => e.mgr === mm.emp).map(([k]) => k)]) : new Set([mm.emp]); return a.filter(x => team.has(f(x)) && (c !== 'slips' || x.pub)); };
  if (mm && mm.role === 'emp') { if (c === 'settings' || c === 'members') return a; return mine(c); }
  if (mm && !ACCESS.see('hr') && ['employees', 'attm', 'leaves', 'hrx', 'payruns', 'slips'].includes(c)) return mine(c);
  if (c !== 'accounts' && c !== 'txns' && c !== 'cheques') return a;
  const s = ACCESS.myAccs(); if (!s) return a;
  if (c === 'accounts') return a.filter(x => s.has(x.id));
  if (c === 'cheques') return a.filter(x => s.has(x.acc));
  // vouchers: only the ones this user issued in his own boxes — plus construction vouchers waiting for (or approved by) him as project manager
  const me = ME.id, pm = typeof canPm === 'function' && canPm();
  const r = new Set(ACCESS.me()?.racc || []);
  return a.filter(x => (s.has(x.acc) && x.cby === me) || (r.has(x.acc) && x.dir === 'in' && x.cby === me) || (pm && (x.st === 'pending_pm' || x.ap?.pm?.by === me)));
};
// boxes / banks he may only RECEIVE into: no balance, no payments, no transfers out — the receipt waits for the finance manager
const raccPick = sel => `<div class="f wide"><span>${L('خزائن وبنوك يستلم عليها بس', 'Receive-only boxes & banks')}</span><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px">${Object.entries(S.accounts || {}).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name), 'ar')).map(([id, a]) => `<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" name="racc_${esc(id)}" ${sel.includes(id) ? 'checked' : ''}>${esc(a.name)}</label>`).join('')}</div>
  <p class="note">${L('يقدر يعمل عليها «سند قبض» بس (زي عميل دفع تحويل على البنك). مش بيشوف رصيدها ولا حركاتها، ومايقدرش يصرف أو يحوّل منها، والسند بيستنى اعتماد المدير المالي. لو الخزينة متعلّمة فوق كمان، اللي فوق هو اللي بيمشي.', 'Receipt vouchers only. No balance, no movements, no payments or transfers out; the receipt waits for the finance manager.')}</p></div>`;
const accPick = (sel, all) => `<div class="f wide"><span>${L('الخزائن والبنوك المخصصة له', 'Assigned cash boxes & banks')}</span><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px">${Object.entries(S.accounts || {}).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name), 'ar')).map(([id, a]) => `<label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" name="acc_${esc(id)}" ${sel.includes(id) ? 'checked' : ''}>${esc(a.name)} <span class="note">· ${esc(L(...COMPANIES[accCo(a)]))}</span></label>`).join('') || `<span class="note">${L('لا توجد خزائن', 'No accounts')}</span>`}</div>
  <p class="note">${L('المحاسب بيشوف الخزائن دي بس وأرصدتها وسنداتها. المدير المالي بيشوف الكل.', 'The user sees only these, their balances and vouchers. The finance manager sees all.')}</p></div>
  <label class="f wide" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="seeAll" ${all ? 'checked' : ''}> ${L('يشوف كل الخزائن والأرصدة وتحليل المشروعات (زي المدير المالي)', 'Sees every treasury, balance and project analysis (like the finance manager)')}</label>`;
const permGrid = p => `<div class="tblw"><table class="stack"><thead><tr><th>${L('الشاشة', 'Screen')}</th>${LV.map(([, a, e]) => `<th>${L(a, e)}</th>`).join('')}</tr></thead><tbody>${MODS.map(([k, a, e]) => `<tr><td>${L(a, e)}</td>${LV.map(([v]) => `<td style="text-align:center"><input type="radio" name="p_${k}" value="${v}" ${String(p[k] ?? 0) === v ? 'checked' : ''} aria-label="${L(a, e)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
VIEWS.users = {
  t: ['المستخدمون <b>والصلاحيات</b>', 'Users <b>& access</b>'],
  render() {
    const ms = Object.entries(S.members || {}).map(([id, m]) => ({ id, ...m }));
    const adm = ACCESS.admin();
    return `<div class="card"><h2>${L('إزاي تضيف مستخدم', 'How to add a user')}</h2><ol class="sub" style="line-height:2">
      <li>${L('دوس «+ مستخدم»، ابحث باسمه أو إيميله، واختار دوره (مدير مالي، محاسب، أمين خزينة، مبيعات، مقاولات…). تقدر تعدّل صلاحية كل شاشة لوحدها: ممنوع / عرض / إدخال / اعتماد.', 'Press “+ User”, search by name or email, choose a role, and fine-tune each screen: none / view / enter / approve.')}</li>
      ${window.DOMAIN ? `<li>${L('قبلها: ضيف إيميله في «الإيميلات المسموح لها تدخل السيستم» فوق، وهو يفتح لينك السيستم ويدوس «أول مرة؟ فعّل حسابك». بعد ما يفعّل، اسمه يظهر في البحث هنا.', 'First add his e-mail above; he activates from «First time?».')}</li><li>${L('أي حد فعّل حسابه ولسه ماحددتلوش دور هنا، بيشوف «صفحتي» بس ومش بيوصله أي بيانات.', 'Until you give him a role he sees only «My page».')}</li>` : `<li>${L('شارك الصفحة معاه من زرار المشاركة (Share) فوق: «Can edit» لأي حد هيدخل أو يعتمد بيانات، و«Can view» للعرض فقط.', 'Share the page with them from the Share button: “Can edit” for anyone entering or approving data, “Can view” for view only.')}</li>
      <li>${L('أول ما تضيف أول مستخدم هنا، أي حد مش في القائمة مش هيشوف أي بيانات حتى لو الصفحة متشاركة معاه. المالك دايماً عنده كل الصلاحيات.', 'Once the first user is added, anyone not on this list sees nothing even if the page is shared with them. The owner always has full access.')}</li>`}</ol></div>
      <div class="card"><div class="bar"><h2 class="grow">${L('المستخدمون', 'Users')} <small>${N(ms.length)}</small></h2>${(ACCESS.base || CAN).owner ? `<button class="btn" data-act="sysLock">${typeof LOCK === 'function' && LOCK().on ? L('🔓 فتح النظام', '🔓 Unlock system') : L('🔒 قفل النظام / صيانة', '🔒 Lock system')}</button> ` : ''}${adm ? `<button class="btn pri" data-act="userEdit">${L('+ مستخدم', '+ User')}</button>` : ''}</div>
      ${ms.length ? table([{ h: L('الاسم', 'Name') }, { h: L('الدور', 'Role') }, { h: L('الشاشات المسموحة', 'Screens') }, { h: L('الحالة', 'Status') }, { h: '' }],
        ms.map(m => { const p = m.perm || (ROLES[m.role] || ROLES.custom)[2](); const ok = MODS.filter(([k]) => +p[k] > 0);
          return `<tr>${td(`<b>${uname(m.id)}</b>${m.id === ME.id ? ` <span class="pill">${L('أنت', 'You')}</span>` : ''}`)}${td(roleLab(m.role) + `<br><span class="note">${(Array.isArray(m.cos) && m.cos.length === 1 ? L(...COMPANIES[m.cos[0]]) + ' · ' : '')}${m.role === 'fin' || m.seeAll ? L('كل الخزائن والأرصدة', 'All cash boxes') : (m.accs || []).length ? (m.accs || []).map(id => esc(S.accounts?.[id]?.name || id)).join('، ') : L('بدون خزينة', 'No cash box')}</span>`)}${td(`<span class="sub">${ok.length === MODS.length ? L('كل الشاشات', 'All screens') : ok.map(([, a, e]) => L(a, e)).join('، ') || '—'}</span>`)}${td(m.active === false ? `<span class="pill bad">${L('موقوف', 'Suspended')}</span>` : `<span class="pill ok">${L('نشط', 'Active')}</span>`)}${td(adm ? `<button class="btn sm" data-act="userEdit" data-id="${esc(m.id)}">${L('تعديل', 'Edit')}</button>` : '')}</tr>`; }), '', 'stack')
        : empty(L('لسه مفيش مستخدمين. لحد ما تضيف أول مستخدم، الصلاحيات ماشية بمستوى المشاركة بس.', 'No users yet. Until you add one, access follows the page sharing level only.'))}</div>
      ${adm ? visitorsCard() : ''}
      <p class="note">${L('الصلاحيات هنا بتتحكم في الشاشات والأزرار. لو حد عايز يتمنع نهائياً من البيانات، شيل المشاركة عنه من زر Share.', 'These permissions control screens and buttons. To cut someone off completely, also remove them from Share.')}</p>`;
  }
};
ACT.userEdit = el => {
  if (!ACCESS.admin()) return toast(L('إدارة المستخدمين للمالك / المدير المالي فقط', 'Only the owner / finance manager manages users'));
  const id0 = el.dataset.id && S.members?.[el.dataset.id] ? el.dataset.id : '', pick = el.dataset.pick || '', m = id0 ? { id: id0, ...S.members[id0] } : { role: 'acct', active: true };
  const p0 = m.perm || ROLES[m.role][2]();
  modal(id0 ? L('تعديل مستخدم', 'Edit user') : L('مستخدم جديد', 'New user'), `<div class="fg">
    ${id0 ? `<div class="f wide"><span>${L('المستخدم', 'User')}</span><b data-uname="${esc(id0)}">…</b></div>` : `<p class="note wide">${L('بيظهر هنا كل اللي اتشارك معاهم النظام من زرار Share. اختار الشخص من القايمة.', 'Everyone the page is shared with (Share button) is listed here. Pick the person.')}</p><label class="f wide"><span>${L('ابحث بالاسم أو الإيميل', 'Search by name or email')}</span><input name="q" autocomplete="off"></label><div class="wide" id="uhits"></div><input type="hidden" name="uid">`}
    ${fld('role', L('الدور', 'Role'), Object.entries(ROLES).filter(([k]) => k !== 'owner' || (ACCESS.base || CAN).real || m.role === 'owner').map(([k]) => `<option value="${k}" ${k === m.role ? 'selected' : ''}>${roleLab(k)}</option>`).join(''), 'select')}
    ${fld('emp', L('ربط بموظف (لبوابة الموظف)', 'Linked employee (for the employee page)'), opt([['', L('— مش موظف في الشؤون —', '— none —')], ...Object.entries(S.employees || {}).map(([k, e]) => [k, `${e.name}${e.code ? ' · ' + e.code : ''}`])], m.emp || ''), 'select')}
    ${fld('active', L('الحالة', 'Status'), `<option value="1" ${m.active !== false ? 'selected' : ''}>${L('نشط', 'Active')}</option><option value="0" ${m.active === false ? 'selected' : ''}>${L('موقوف', 'Suspended')}</option>`, 'select')}
    <div class="f wide"><span>${L('الشركات اللي يدخل عليها', 'Companies this user can open')}</span><div style="display:flex;gap:18px;margin-top:4px">${Object.entries(COMPANIES).map(([k, v]) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="co_${k}" ${!Array.isArray(m.cos) || !m.cos.length || m.cos.includes(k) ? 'checked' : ''}> ${L(...v)}</label>`).join('')}</div></div>
    <div class="f wide"><span>${L('الملفات', 'Files')}</span><div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:4px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="exp" ${(m.exp ?? m.role === 'fin') ? 'checked' : ''}> ${L('يقدر يصدّر (Excel / PDF الشاشات / نسخة احتياطية)', 'Can export (Excel / screen PDF / backup)')}</label><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="imp" ${(m.imp ?? m.role === 'fin') ? 'checked' : ''}> ${L('يقدر يستورد ملفات Excel', 'Can import Excel files')}</label></div><p class="note">${L('طباعة الإيصالات متاحة للكل.', 'Printing receipts stays available to everyone.')}</p></div>
    <div class="f wide"><span>${L('المشروعات اللي يشوفها (سيبها كلها فاضية = كل المشروعات)', 'Projects this user can see (none ticked = all)')}</span><div style="display:flex;gap:6px 16px;flex-wrap:wrap;margin-top:4px;max-height:160px;overflow:auto">${Object.entries(S.projects || {}).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([k, p]) => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" name="pj_${esc(k)}" ${(m.pids || []).includes(k) ? 'checked' : ''}> ${esc(k)}${p.name && p.name !== k ? ' · ' + esc(p.name) : ''}</label>`).join('')}</div></div>
    <div class="f wide"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="crmMgr" ${m.crmMgr ? 'checked' : ''}> ${L('مدير مبيعات (يشوف كل عملاء الفريق ويحوّلهم ويوافق على طلبات التحويل)', 'Sales manager (sees all leads, transfers them)')}</label></div>
    ${accPick(m.accs || [], !!m.seeAll)}
    ${raccPick(m.racc || [])}
    <div class="wide" id="pgrid">${permGrid(p0)}</div></div>`,
    `${id0 && id0 !== ME.id ? `<button class="btn" data-del>${L('حذف المستخدم', 'Remove user')}</button>` : ''}<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      $n(f, 'role').onchange = () => { f.querySelector('#pgrid').innerHTML = permGrid(ROLES[$n(f, 'role').value][2]()); };
      const q = $n(f, 'q');
      if (q) { let tm; const run = () => { clearTimeout(tm); tm = setTimeout(async () => {
        const box = f.querySelector('#uhits'); if (!U?.search) { box.textContent = L('البحث عن المستخدمين غير متاح هنا', 'User search is not available here'); return; }
        let hits = []; try { hits = await U.search(q.value.trim()); hits = (hits || []).filter(h => h.id !== ME.id); } catch (e) {}
        box.innerHTML = (hits || []).slice(0, 20).map(h => `<button type="button" class="btn sm" style="margin:2px" data-pick="${esc(h.id)}"></button>`).join('') || `<div class="note" style="line-height:1.9">${q.value.trim() ? L('مفيش حد بالاسم أو الإيميل ده ليه وصول للنظام.', 'Nobody with that name or email has access yet.') : L('لسه مفيش حد غيرك ليه وصول للنظام.', 'Nobody else has access yet.')}<br><b>${L('الشخص لازم يظهر هنا الأول:', 'The person must appear here first:')}</b><br>1) ${L('اقفل النافذة دي ودوس زرار Share فوق الصفحة.', 'Close this and press Share at the top of the page.')}<br>2) ${L('ادعُه بإيميله واختار «Can edit» (أو «Can view» للعرض بس).', 'Invite them by email with “Can edit” (or “Can view”).')}<br>3) ${L('هو يفتح الدعوة ويدخل بحساب Claude بنفس الإيميل.', 'They open the invite and sign in to Claude with that email.')}<br>4) ${L('ارجع هنا، هيظهر اسمه — اختاره وحدد دوره.', 'Come back here: pick their name and set the role.')}</div>`;
        (hits || []).slice(0, 20).forEach(h => { const b = box.querySelector(`[data-pick="${CSS.escape(h.id)}"]`); if (!b) return; b.textContent = (h.name || '') + (h.email ? ' · ' + h.email : '') + (S.members?.[h.id] ? ' ✓' : ''); b.onclick = () => { $n(f, 'uid').value = h.id; box.querySelectorAll('[data-pick]').forEach(x => x.classList.remove('pri')); b.classList.add('pri'); }; });
      }, 250); }; q.oninput = run; q.onfocus = run; run(); }
      const d = f.querySelector('[data-del]'); if (d) d.onclick = async () => { if (!confirm(L('حذف المستخدم ده من النظام؟', 'Remove this user?'))) return; try { await db.collection('members').doc(id0).delete(); const x = { ...S.members }; delete x[id0]; S.members = x; log('delete', 'members', id0, {}); dlg().close(); schedule(); } catch (e) { toast(L('لم يتم الحذف', 'Not removed')); } };
      f.querySelector('[data-ok]').onclick = async () => {
        const uid2 = id0 || $n(f, 'uid').value; if (!uid2) return toast(L('اختار المستخدم من نتايج البحث', 'Pick the user from the search results'));
        const perm = Object.fromEntries(MODS.map(([k]) => [k, +(f.querySelector(`[name="p_${k}"]:checked`)?.value || 0)]));
        const role = $n(f, 'role').value, active = $n(f, 'active').value === '1';
        if (uid2 === ME.id && !(ACCESS.base || CAN).owner && (role !== 'fin' || !active)) return toast(L('مينفعش تشيل صلاحية الإدارة من نفسك', "You can't remove your own admin role"));
        const accs = Object.keys(S.accounts || {}).filter(id => f.querySelector(`[name="acc_${CSS.escape(id)}"]`)?.checked), seeAll = !!f.querySelector('[name=seeAll]')?.checked, cos = Object.keys(COMPANIES).filter(k => f.querySelector(`[name="co_${k}"]`)?.checked);
        if (!cos.length) return toast(L('اختار شركة واحدة على الأقل', 'Choose at least one company'));
        const offCo = accs.filter(id => !cos.includes(accCo(S.accounts[id]))).map(id => S.accounts[id].name);
        if (offCo.length) setTimeout(() => toast(L(`ملحوظة: ${offCo.join('، ')} تبع شركة مش متعلّمة له — هتظهرله برضه لأنها مخصصة له بالاسم، والسندات عليها بتتسجل باسم شركتها`, `Note: ${offCo.join(', ')} belong to a company not ticked for him — still shown because assigned by name`)), 2600);
        if (await save('members', uid2, { role, perm, active, accs, seeAll, cos, pids: Object.keys(S.projects || {}).filter(k => f.querySelector(`[name="pj_${CSS.escape(k)}"]`)?.checked), scr: typeof scrRead === 'function' ? scrRead(f) : (m.scr || null), emp: f.querySelector('[name=emp]')?.value || '', exp: !!f.querySelector('[name=exp]')?.checked, imp: !!f.querySelector('[name=imp]')?.checked, crmMgr: !!f.querySelector('[name=crmMgr]')?.checked, racc: Object.keys(S.accounts || {}).filter(id => f.querySelector(`[name="racc_${CSS.escape(id)}"]`)?.checked && !accs.includes(id)) }, id0 ? 'edit-user' : 'add-user')) { dlg().close(); toast(L('تم حفظ المستخدم — متنساش تشارك الصفحة معاه', 'User saved — remember to share the page with them')); }
      };
    });
};

/* people who opened the system but are not on the users list yet */
let VISITORS = null;
async function loadVisitors() { if (!db || VISITORS) return; VISITORS = []; try { const s = await db.collection('visitors').get(); VISITORS = s.docs.map(d => d.id); render(); } catch (e) {} }
function visitorsCard() {
  loadVisitors(); const v = (VISITORS || []).filter(id => !S.members?.[id] && id !== ME.id);
  return `<div class="card"><h2>${L('فتحوا النظام ومش متضافين', 'Opened the system, not added yet')} <small>${N(v.length)}</small></h2>${v.length ? table([{ h: L('الاسم', 'Name') }, { h: '' }], v.map(id => `<tr>${td(`<b>${uname(id)}</b>`)}${td(`<button class="btn sm pri" data-act="userEdit" data-pick="${esc(id)}">${L('إضافة وتحديد صلاحياته', 'Add & set access')}</button>`)}</tr>`)) : `<p class="sub">${L('أي حد تشارك معاه الصفحة بـ «Can edit» ويفتحها مرة، هيظهر هنا وتضيفه بضغطة.', 'Anyone you share the page with (Can edit) appears here after opening it once.')}</p>`}</div>`;
}
/* register myself once so the owner can find me */
(function regVisit() { let n = 0; const t = setInterval(() => { if (++n > 30) return clearInterval(t); if (!db || !ME.id || !LOADED.size) return; clearInterval(t); const b = ACCESS.base || CAN; if (b.owner || S.members?.[ME.id] || !b.write) return; db.collection('visitors').doc(ME.id).set({ at: new Date().toISOString() }).catch(() => {}); }, 2000); })();
