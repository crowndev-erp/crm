'use strict';
/* ================= CRM upgrade: stages, mandatory next action, owners & privacy, round-robin, auto-reassign, transfers, reports
                     + external brokers: directory, attribution & protection, commissions, statements, payouts =================
   customers (leads): owner (member uid) · stage · nextD/nextT · acts[] · broker · refD · protU (protection end) · pool (in the lead pool)
   brokers: {name, contact, phone, taxNo, pctRes, pctCom, proj:{pid:pct}, att:[agreement]}
   acts collection: {type:'viol'|'xferReq', cust, uid, to, why, at, st}
   txns paying a commission: {broker, contract, cat:'admin', sub:'عمولات بروكرز', coa:'4201', whtA} — needs the broker's invoice attached before approval */
Object.assign(STAGES, { lead: ['عميل جديد', 'Fresh lead'], follow: ['جاري المتابعة', 'Follow up'], meeting: ['تم تحديد موعد', 'Meeting'], visit: ['معاينة بالموقع', 'Site visit'], eoi: ['حجز مبدئي', 'Reservation'], client: ['تم التعاقد', 'Won'], lost: ['غير مهتم / ملغي', 'Lost'] });
const STG_MAP = { contacted: 'follow', nego: 'meeting' };
PIPE.splice(0, PIPE.length, 'lead', 'follow', 'meeting', 'visit', 'eoi', 'client', 'lost');
const stg = c => STG_MAP[c.stage] || c.stage || 'lead';
Object.assign(ACT_T, { call: ['مكالمة هاتفية', 'Phone call'], whatsapp: ['رسالة واتساب', 'WhatsApp'], meeting: ['اجتماع', 'Meeting'], visit: ['معاينة بالموقع', 'Site visit'] });
const ACT_RES = ['رد ومهتم', 'رد ومحتاج يفكر', 'طلب موعد', 'طلب عرض سعر', 'مش بيرد', 'الرقم غلط', 'غير مهتم'];
const CRMP = () => ({ firstH: 24, gapD: 5, mode: 'pool', rr: [], rrI: 0, areas: {}, protD: 30, ...(S.settings?.crm || {}) });
const salesUsers = () => Object.keys(S.members || {}).filter(k => { const m = S.members[k]; return m.active !== false && (m.role === 'sales' || m.crm || ['owner', 'fin'].includes(m.role)); }).map(k => [k, uname(k) || k]);
const crmMgr = () => { const b = (window.ACCESS && ACCESS.base) || CAN; if (b.owner || !window.ACCESS || !ACCESS.on()) return true; const m = ACCESS.me(); return !!m && (m.role === 'fin' || m.crmMgr || m.role === 'owner'); };
const ownerName = c => c.owner ? uname(c.owner) || c.agent || '' : c.pool ? L('مسبح العملاء', 'Lead pool') : c.agent || '';
// privacy: a sales person sees only their own leads + the pool; managers see all
{ const inner = window.ACLF; window.ACLF = (c, a) => { const b = inner ? inner(c, a) : a; if (c !== 'customers' || !window.ACCESS || !ACCESS.on() || crmMgr()) return b; const m = ACCESS.me(); if (!m || m.role !== 'sales') return b; return b.filter(x => x.owner === ME.id); }; }
function crmDue() { return list('customers').filter(c => (c.owner === ME.id || (crmMgr() && !c.owner)) && c.nextD && c.nextD <= TODAY && !['client', 'lost'].includes(stg(c))).length; }
function rrNext(pid) {
  const P = CRMP(), area = pid && P.areas?.[pid]?.length ? P.areas[pid] : P.rr; if (!area?.length) return '';
  const i = (+P.rrI || 0) % area.length; saveCrm({ rrI: (+P.rrI || 0) + 1 }); return area[i];
}
/* ---------- lead form: owner, broker, protection, next action time ---------- */
{ const base = ACT.crmLead; ACT.crmLead = el => {
  base(el); const f = dlg()?.querySelector('form') || dlg(), c = get('customers', el?.dataset?.id) || {}, g = f?.querySelector('.fg'); if (!g) return;
  const ag = g.querySelector('[name=agent]'); if (ag) { ag.name = 'owner'; ag.innerHTML = opt([['', L('— توزيع تلقائي / مسبح —', '— auto / pool —')], ...salesUsers()], c.owner || ''); ag.disabled = !crmMgr() && !!c.owner && c.owner !== ME.id; }
  const st = g.querySelector('[name=stage]'); if (st) st.innerHTML = opt(PIPE.map(s => [s, lab(STAGES, s)]), stg(c));
  const nd = g.querySelector('[name=nextD]'); nd?.closest('label')?.insertAdjacentHTML('afterend', fld('nextT', L('ساعة المتابعة', 'Time'), c.nextT || '11:00', 'time'));
  g.insertAdjacentHTML('beforeend', `<div class="wide" id="brkBox" style="grid-column:1/-1;display:${/broker|بروكر|تسويق/i.test(c.source || '') ? 'grid' : 'none'};grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
    ${fld('broker', L('شركة التسويق (البروكر)', 'Broker'), opt([['', '—'], ...list('brokers').map(b => [b.id, b.name])], c.broker || ''), 'select')}${fld('refD', L('تاريخ الإحالة', 'Referral date'), c.refD || TODAY, 'date')}${fld('protD', L('مدة الحماية (يوم)', 'Protection (days)'), c.protD || CRMP().protD, 'number')}</div>`);
  const src = g.querySelector('[name=source]'); if (src && !srcList().some(s => /بروكر|broker/i.test(s))) src.insertAdjacentHTML('beforeend', `<option value="${L('شركة تسويق (Broker)', 'Broker')}">${L('شركة تسويق (Broker)', 'Broker')}</option>`);
  src && (src.onchange = () => { f.querySelector('#brkBox').style.display = /broker|بروكر|تسويق/i.test(src.value) ? 'grid' : 'none'; });
  const ok = dlg().querySelector('[data-ok]'); ok?.addEventListener('click', e => {
    const o = readForm(f), ph = normPhone(o.phone), s = o.stage;
    if (!['client', 'lost'].includes(s) && !o.nextD) { e.stopImmediatePropagation(); return toast(L('حدد موعد المتابعة الجاية — إلزامي', 'Next follow-up date is required')); }
    if (/broker|بروكر|تسويق/i.test(o.source || '') && !o.broker) { e.stopImmediatePropagation(); return toast(L('اختار شركة التسويق', 'Choose the broker')); }
    const prot = Object.entries(S.customers || {}).map(([id, x]) => ({ ...x, id })).find(x => x.id !== c.id && (normPhone(x.phone) === ph || normPhone(x.phone2) === ph) && x.broker && x.protU >= TODAY);
    if (prot) { e.stopImmediatePropagation(); return toast(L(`العميل ده محمي لصالح «${get('brokers', prot.broker)?.name || ''}» لحد ${D(prot.protU).replace(/<[^>]+>/g, '')}`, 'Protected for a broker'), 'bad'); }
    if (!c.id && !o.owner) { const u = rrNext(o.pid); if (u && ag) { const op = [...ag.options].find(x => x.value === u); if (op) ag.value = u; } }
    if (o.broker && !c.protU) f.insertAdjacentHTML('beforeend', `<input type="hidden" name="protU" value="${addD(o.refD || TODAY, +o.protD || CRMP().protD)}">`);
    if (!c.id && !ag?.value) f.insertAdjacentHTML('beforeend', '<input type="hidden" name="pool" value="1">');
  }, true);
}; }
/* ---------- activity log: result + mandatory next date & time ---------- */
{ const base = ACT.crmLog; ACT.crmLog = el => {
  base(el); const f = dlg()?.querySelector('form') || dlg(), g = f?.querySelector('.fg'), c = get('customers', el.dataset.id); if (!g || !c) return;
  const st = g.querySelector('[name=stage]'); if (st) st.innerHTML = opt(PIPE.map(s => [s, lab(STAGES, s)]), stg(c));
  g.querySelector('[name=t]')?.closest('label')?.insertAdjacentHTML('afterend', fld('res', L('النتيجة', 'Result'), opt([['', '—'], ...ACT_RES.map(x => [x, x])]), 'select'));
  g.querySelector('[name=nextD]')?.closest('label')?.insertAdjacentHTML('afterend', fld('nextT', L('ساعة المتابعة', 'Time'), '11:00', 'time'));
  const ok = dlg().querySelector('[data-ok]'); ok?.addEventListener('click', e => { const o = readForm(f); if (!o.res) { e.stopImmediatePropagation(); return toast(L('اختار نتيجة التواصل', 'Choose the result')); } if (!['client', 'lost'].includes(o.stage) && !o.nextD) { e.stopImmediatePropagation(); return toast(L('موعد المتابعة الجاية إلزامي', 'Next follow-up is required')); } const n = f.querySelector('[name=n]'); if (n && !n.value.startsWith('[')) n.value = `[${o.res}] ${n.value}`; }, true);
}; }
// save hook: keep nextT, mark pool off when an owner is set, remember who last touched the lead
{ const base = save; save = async function (c, id, data, action) {
  if (c === 'customers' && data) { if (data.owner) { data = { ...data, pool: false }; if (data.agent && data.owner) data.agent = uname(data.owner) || data.agent; } if (action === 'crm-activity') data = { ...data, lastAct: new Date().toISOString(), lastBy: ME.id || '' }; if (data.stage && STG_MAP[data.stage]) data.stage = STG_MAP[data.stage]; }
  return base(c, id, data, action);
}; }
/* ---------- lead profile: owner, broker protection, transfer, create contract ---------- */
{ const base = ACT.crmOpen; ACT.crmOpen = el => {
  base(el); const c = get('customers', el.dataset.id), d = dlg(); if (!c || !d) return;
  const b = c.broker && get('brokers', c.broker), prot = b && c.protU >= TODAY;
  d.querySelector('.kpis')?.insertAdjacentHTML('afterend', `<div class="alert ${prot ? 'warn' : ''}" style="margin:8px 0">${L('المسؤول', 'Owner')}: <b>${esc(ownerName(c) || '—')}</b>${b ? ` · ${L('محال من', 'Referred by')} <b>${esc(b.name)}</b> ${L('بتاريخ', 'on')} ${D(c.refD)}${prot ? ` — <b>${L('محمي لحد', 'protected until')} ${D(c.protU)}</b>` : ` — ${L('الحماية انتهت', 'protection ended')}`}` : ''}</div>`);
  const ft = d.querySelector('.df');
  ft?.insertAdjacentHTML('afterbegin', `${stg(c) === 'client' || stg(c) === 'eoi' ? `<button class="btn pri" data-act="crmContract" data-id="${esc(c.id)}">${L('إنشاء عقد بيع', 'Create sale contract')}</button>` : ''}<button class="btn" data-act="crmXfer" data-id="${esc(c.id)}">${crmMgr() ? L('تحويل لموظف آخر', 'Transfer') : L('طلب تحويل', 'Request transfer')}</button>${c.pool && !c.owner && crmMgr() ? `<button class="btn" data-act="crmClaim" data-id="${esc(c.id)}">${L('استلم العميل', 'Claim')}</button>` : ''}`);
}; }
ACT.crmContract = el => { const c = get('customers', el.dataset.id); dlg()?.close(); ACT.newContract(); setTimeout(() => { const s = dlg()?.querySelector('[name=cust]'); if (s && c) { if (![...s.options].some(o => o.value === c.id)) s.insertAdjacentHTML('beforeend', `<option value="${esc(c.id)}">${esc(c.name)}</option>`); s.value = c.id; s.dispatchEvent(new Event('change')); } }, 50); };
ACT.crmClaim = async el => { const c = get('customers', el.dataset.id); if (!c) return; const d = stripMeta(c); d.owner = ME.id; d.pool = false; d.acts = [...(d.acts || []), { d: TODAY, t: 'note', n: L('استلم العميل من المسبح', 'Claimed from pool'), by: ME.name || '' }]; if (await save('customers', c.id, d, 'crm-claim')) { dlg()?.close(); toast(L('العميل بقى معاك ✓', 'Claimed ✓')); } };
ACT.crmXfer = el => {
  const c = get('customers', el.dataset.id); if (!c) return; const mgr = crmMgr();
  modal(mgr ? L('تحويل العميل لموظف آخر', 'Transfer lead') : L('طلب تحويل العميل', 'Request transfer'), `<p class="sub">${esc(c.name)} — ${L('المسؤول الحالي', 'current owner')}: <b>${esc(ownerName(c) || '—')}</b></p><div class="fg">${fld('to', L('إلى', 'To'), opt([['', '—'], ['__pool', L('مسبح العملاء المتاحين', 'Lead pool')], ...salesUsers().filter(([k]) => k !== c.owner)]), 'select')}${fld('why', L('سبب التحويل (إلزامي)', 'Reason (required)'), '', 'textarea', 'wide')}</div><p class="note">${L('سجل المكالمات والمتابعات كله بيتنقل مع العميل للموظف الجديد.', 'The full history moves with the lead.')}</p>`,
    `<button class="btn pri" data-ok>${mgr ? L('تحويل', 'Transfer') : L('إرسال الطلب للمدير', 'Send request')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!o.to || !String(o.why || '').trim()) return toast(L('اختار الموظف واكتب السبب', 'Choose and give a reason'));
      if (!mgr) { if (await save('acts', uid('ax'), { type: 'xferReq', cust: c.id, uid: ME.id || '', from: c.owner || '', to: o.to, why: o.why, at: new Date().toISOString(), st: 'pending' }, 'crm-xfer-req')) { dlg().close(); toast(L('الطلب راح للمدير ✓', 'Request sent ✓')); } return; }
      if (await crmMove(c, o.to, o.why, 'manual')) { dlg().close(); toast(L('اتحول ✓', 'Transferred ✓')); }
    });
};
async function crmMove(c, to, why, kind) {
  const d = stripMeta(get('customers', c.id) || c), was = ownerName(c), pool = to === '__pool';
  d.owner = pool ? '' : to; d.pool = pool; d.acts = [...(d.acts || []), { d: TODAY, t: 'note', n: `${kind === 'auto' ? L('تحويل تلقائي', 'Auto transfer') : L('تحويل', 'Transfer')}: ${was || '—'} ← ${pool ? L('مسبح العملاء', 'pool') : uname(to)} — ${why}`, by: ME.name || L('النظام', 'System') }];
  return save('customers', c.id, d, 'crm-transfer');
}
ACT.crmXferOk = async el => { const r = get('acts', el.dataset.id); if (!r || r.st !== 'pending') return; const c = get('customers', r.cust); const ok = el.dataset.s === 'ok'; if (ok && c) await crmMove(c, r.to, r.why + ` (${L('بطلب', 'requested by')} ${uname(r.uid)})`, 'manual'); const { id, by: _b, at: _a, ...d } = r; await save('acts', id, { ...d, at: r.at, st: ok ? 'approved' : 'rejected', dec: { by: ME.id || '', at: new Date().toISOString() } }, 'crm-xfer-dec'); };
/* ---------- auto-reassign (neglect policy): runs once a day from a manager's session ---------- */
async function crmPolicy() {
  if (!crmMgr() || !LOADED.has('customers')) return; const key = 'crm-policy-' + TODAY; try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { return; }
  const P = CRMP(), now = Date.now(); let n = 0;
  for (const c of list('customers')) {
    if (!c.owner || ['client', 'lost'].includes(stg(c))) continue;
    const acts = (c.acts || []).filter(a => a.t !== 'note'), created = c.at ? Date.parse(c.at) : 0, last = acts.length ? Math.max(...acts.map(a => Date.parse(a.d))) : 0;
    const why = !acts.length && created && now - created > P.firstH * 36e5 ? L(`ما اتواصلش مع العميل الجديد خلال ${P.firstH} ساعة`, `No first contact within ${P.firstH}h`) : last && now - last > P.gapD * 864e5 && (!c.nextD || c.nextD < TODAY) ? L(`مفيش متابعة من ${P.gapD} أيام`, `No follow-up for ${P.gapD} days`) : '';
    if (!why) continue;
    const to = P.mode === 'next' ? (P.rr || []).filter(u => u !== c.owner)[(+P.rrI || 0) % Math.max(1, (P.rr || []).filter(u => u !== c.owner).length)] || '__pool' : '__pool';
    await save('acts', uid('av'), { type: 'viol', cust: c.id, uid: c.owner, why, at: new Date().toISOString() }, 'crm-violation');
    await crmMove(c, to, why, 'auto'); n++;
  }
  if (n) toast(L(`اتحول ${n} عميل تلقائياً بسبب إهمال المتابعة`, `${n} leads auto-reassigned`));
}
/* ---------- extra tabs: today's tasks, transfers, brokers, commissions, policy ---------- */
{ const base = VIEWS.crm.render; VIEWS.crm.render = function () {
  setTimeout(crmPolicy, 1500);
  const extra = [['tasks', L('مهام اليوم', "Today's tasks")], ['brokers', L('شركات التسويق', 'Brokers')], ['comm', L('عمولات البروكرز', 'Broker commissions')], ...(crmMgr() ? [['xfer', L('التحويلات والمخالفات', 'Transfers & violations')], ['policy', L('سياسة التوزيع والتحويل', 'Assignment policy')]] : [])];
  if (extra.some(([k]) => k === TAB.crm)) {
    const tabs = [['pipe', L('خط المبيعات', 'Pipeline')], ['follow', L('المتابعات', 'Follow-ups')], ['report', L('تقارير المبيعات', 'Sales reports')], ['team', L('الفريق والمصادر', 'Team & sources')], ...extra];
    return `<div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${TAB.crm === k}" data-act="crmTab" data-k="${k}">${t}</button>`).join('')}</div>` + this[TAB.crm]();
  }
  const h = base.call(this);
  return h.replace(/(<div class="tabs" role="tablist">[\s\S]*?)(<\/div>)/, (m, a, b) => a + extra.map(([k, t]) => `<button role="tab" aria-selected="false" data-act="crmTab" data-k="${k}">${t}</button>`).join('') + b);
}; }
VIEWS.crm.tasks = function () {
  const mine = list('customers').filter(c => (c.owner === ME.id || (crmMgr() && Q.crmAll)) && c.nextD && c.nextD <= TODAY && !['client', 'lost'].includes(stg(c))).sort((a, b) => (a.nextD + (a.nextT || '')).localeCompare(b.nextD + (b.nextT || '')));
  return `<div class="bar">${crmMgr() ? `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-chg="crmAll" ${Q.crmAll ? 'checked' : ''}> ${L('اعرض مهام كل الفريق', 'Show the whole team')}</label>` : ''}<span class="grow"></span>${wbtn('crmLead', L('+ عميل جديد', '+ Lead'))}</div>
    ${mine.length ? table([{ h: L('الموعد', 'Due') }, { h: L('العميل', 'Lead') }, { h: L('الموبايل', 'Phone') }, { h: L('المرحلة', 'Stage') }, { h: L('الإجراء', 'Action') }, { h: L('المسؤول', 'Owner') }, { h: '' }],
      mine.map(c => `<tr class="${c.nextD < TODAY ? 'over' : ''}">${td(`${D(c.nextD)} <span class="num">${esc(c.nextT || '')}</span>${c.nextD < TODAY ? ` <span class="pill bad">${L('متأخر', 'late')}</span>` : ''}`)}${td(`<b>${esc(c.name)}</b>`)}${td(`<span class="num">${esc(c.phone || '')}</span>${waLink(c.phone) ? ` <a href="${waLink(c.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}`)}${td(lab(STAGES, stg(c)))}${td(esc(c.nextA || ''))}${td(esc(ownerName(c)))}${td(`<button class="btn sm pri" data-act="crmLog" data-id="${esc(c.id)}">${L('سجّل', 'Log')}</button> <button class="btn sm" data-act="crmOpen" data-id="${esc(c.id)}">${L('فتح', 'Open')}</button>`)}</tr>`), '', 'stack') : empty(L('مفيش مهام النهارده ✓', 'Nothing due today ✓'))}`;
};
ACT.crmAll = el => { Q.crmAll = el.checked; render(); };
VIEWS.crm.xfer = function () {
  const reqs = list('acts').filter(a => a.type === 'xferReq').sort((a, b) => String(b.at).localeCompare(String(a.at))), viol = list('acts').filter(a => a.type === 'viol').sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 200);
  return `<div class="card"><h2>${L('طلبات التحويل', 'Transfer requests')}</h2>${reqs.length ? table([{ h: L('الوقت', 'Time') }, { h: L('العميل', 'Lead') }, { h: L('من', 'From') }, { h: L('إلى', 'To') }, { h: L('السبب', 'Reason') }, { h: L('طلبه', 'By') }, { h: '' }], reqs.map(r => `<tr>${td(dtm(r.at))}${td(esc(get('customers', r.cust)?.name || ''))}${td(esc(uname(r.from) || '—'))}${td(esc(r.to === '__pool' ? L('المسبح', 'Pool') : uname(r.to)))}${td(esc(r.why))}${td(esc(uname(r.uid)))}${td(r.st === 'pending' ? `<button class="btn sm pri" data-act="crmXferOk" data-id="${esc(r.id)}" data-s="ok">${L('موافقة', 'Approve')}</button> <button class="btn sm ghost" data-act="crmXferOk" data-id="${esc(r.id)}" data-s="no">${L('رفض', 'Reject')}</button>` : `<span class="pill ${r.st === 'approved' ? 'ok' : 'bad'}">${r.st === 'approved' ? L('اتوافق', 'Approved') : L('مرفوض', 'Rejected')}</span>`)}</tr>`), '', 'stack') : empty(L('مفيش طلبات', 'No requests'))}</div>
    <div class="card"><h2>${L('مخالفات المتابعة', 'Follow-up violations')}</h2>${viol.length ? table([{ h: L('الوقت', 'Time') }, { h: L('الموظف', 'Agent') }, { h: L('العميل', 'Lead') }, { h: L('المخالفة', 'Violation') }], viol.map(v => `<tr>${td(dtm(v.at))}${td(`<b>${esc(uname(v.uid))}</b>`)}${td(esc(get('customers', v.cust)?.name || ''))}${td(esc(v.why))}</tr>`), '', 'stack') : empty(L('مفيش مخالفات ✓', 'None ✓'))}</div>`;
};
VIEWS.crm.policy = function () {
  const P = CRMP(), us = salesUsers();
  return `<div class="card"><h2>${L('التوزيع التلقائي (بالدور)', 'Round-robin assignment')}</h2><p class="sub">${L('العميل الجديد اللي ملوش مسؤول بيتوزع بالدور على الموظفين المختارين. ولو حددت فريق لمشروع أو منطقة، عملاء المشروع ده بيتوزعوا على فريقه بس.', 'New leads without an owner are distributed in turn.')}</p>
    <div style="display:flex;flex-wrap:wrap;gap:6px 16px">${us.map(([k, n]) => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-chg="crmRR" value="${esc(k)}" ${(P.rr || []).includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join('') || `<span class="note">${L('ضيف موظفين بدور «مبيعات» من المستخدمين والصلاحيات', 'Add users with the Sales role')}</span>`}</div>
    <h3 style="margin-top:12px">${L('فريق لكل مشروع / منطقة (اختياري)', 'Team per project / area (optional)')}</h3>${table([{ h: L('المشروع', 'Project') }, { h: L('الفريق', 'Team') }], list('projects').filter(p => p.sector !== 'hq').map(p => `<tr>${td(`<b>${esc(p.id)}</b> <span class="note">${esc(p.name && p.name !== p.id ? p.name : '')}</span>`)}${td(us.map(([k, n]) => `<label style="display:inline-flex;gap:4px;margin-inline-end:10px"><input type="checkbox" data-chg="crmArea" data-p="${esc(p.id)}" value="${esc(k)}" ${(P.areas?.[p.id] || []).includes(k) ? 'checked' : ''}> ${esc(n)}</label>`).join(''))}</tr>`), '', 'stack')}</div>
    <div class="card"><h2>${L('سياسة الحماية من الإهمال', 'Neglect policy')}</h2><form id="crmPol"><div class="fg">${fld('firstH', L('أقصى مدة لأول تواصل مع العميل الجديد (ساعة)', 'Max time to first contact (hours)'), P.firstH, 'number')}${fld('gapD', L('أقصى مدة بين كل متابعة والتانية (يوم)', 'Max gap between follow-ups (days)'), P.gapD, 'number')}
      ${fld('mode', L('لما الموظف يتجاوز المدة', 'When exceeded'), opt([['pool', L('العميل يروح «مسبح العملاء المتاحين»', 'Move to the lead pool')], ['next', L('يتحول للموظف اللي عليه الدور', 'Give to the next agent')]], P.mode), 'select')}${fld('protD', L('مدة حماية عميل البروكر الافتراضية (يوم)', 'Default broker protection (days)'), P.protD, 'number')}</div>
      <div class="bar"><span class="grow"></span><button class="btn pri" type="button" data-act="crmPolSave">${L('حفظ', 'Save')}</button></div></form><p class="note">${L('الفحص بيشتغل مرة كل يوم أول ما مدير يفتح شاشة CRM، وكل تحويل تلقائي بيتسجل مخالفة على الموظف في «التحويلات والمخالفات».', 'Runs once a day when a manager opens the CRM.')}</p></div>`;
};
ACT.crmRR = el => { const P = CRMP(), s = new Set(P.rr || []); el.checked ? s.add(el.value) : s.delete(el.value); saveCrm({ rr: [...s] }); };
ACT.crmArea = el => { const P = CRMP(), a = { ...(P.areas || {}) }, s = new Set(a[el.dataset.p] || []); el.checked ? s.add(el.value) : s.delete(el.value); a[el.dataset.p] = [...s]; saveCrm({ areas: a }); };
ACT.crmPolSave = async () => { const o = readForm(document.getElementById('crmPol')); if (await saveCrm({ firstH: +o.firstH || 24, gapD: +o.gapD || 5, mode: o.mode, protD: +o.protD || 30 })) toast(L('اتحفظ ✓', 'Saved ✓')); };
/* ---------- reports: team performance · lead source ROI · lost reasons ---------- */
{ const base = VIEWS.crm.report; VIEWS.crm.report = function (all) {
  const since = Q.crmFrom || addD(TODAY, -30), K = list('contracts').filter(k => k.status !== 'cancelled');
  const custK = c => K.filter(k => k.cust === c.id), val = k => contractStats(k).total;
  const team = salesUsers().map(([u, n]) => { const cs = list('customers').filter(c => c.owner === u), acts = cs.flatMap(c => (c.acts || []).filter(a => a.d >= since && a.t !== 'note')), won = cs.filter(c => stg(c) === 'client'), sold = won.flatMap(custK);
    return { n, cs: cs.length, calls: acts.filter(a => a.t === 'call' || a.t === 'whatsapp').length, visits: acts.filter(a => a.t === 'visit' || a.t === 'meeting').length, late: cs.filter(c => c.nextD && c.nextD < TODAY && !['client', 'lost'].includes(stg(c))).length, units: sold.length, val: sum(sold, val), viol: list('acts').filter(a => a.type === 'viol' && a.uid === u).length, conv: cs.length ? won.length / cs.length * 100 : 0 }; }).filter(x => x.cs || x.units);
  const src = Object.entries(by(list('customers'), c => c.broker ? `${L('بروكر', 'Broker')}: ${get('brokers', c.broker)?.name || ''}` : c.source || L('غير محدد', 'Unknown'))).map(([k, a]) => { const ks = a.flatMap(custK); return { k, n: a.length, won: a.filter(c => stg(c) === 'client').length, units: ks.length, val: sum(ks, val) }; }).sort((x, y) => y.val - x.val || y.n - x.n);
  return `<div class="bar"><label class="f" style="max-width:180px">${L('النشاط من تاريخ', 'Activity since')}<input type="date" value="${esc(since)}" data-chg="crmFrom"></label></div>
    <div class="card"><h2>${L('أداء فريق المبيعات', 'Sales team performance')}</h2>${team.length ? table([{ h: L('الموظف', 'Agent') }, { h: L('العملاء المسندين', 'Leads'), n: 1 }, { h: L('مكالمات وواتساب', 'Calls'), n: 1 }, { h: L('معاينات واجتماعات', 'Visits'), n: 1 }, { h: L('متأخر في المتابعة', 'Late'), n: 1 }, { h: L('مخالفات', 'Violations'), n: 1 }, { h: L('وحدات مباعة', 'Units sold'), n: 1 }, { h: L('قيمة المبيعات', 'Sales value'), n: 1 }, { h: L('نسبة التحويل', 'Conversion'), n: 1 }],
      team.map(x => `<tr>${td(`<b>${esc(x.n)}</b>`)}${td(N(x.cs), 1)}${td(N(x.calls), 1)}${td(N(x.visits), 1)}${td(x.late ? `<span class="bad">${N(x.late)}</span>` : '0', 1)}${td(N(x.viol), 1)}${td(N(x.units), 1)}${td(M(x.val), 1)}${td(`<span class="num">${P(x.conv)}</span>`, 1)}</tr>`), '', 'stack') : empty(L('لسه مفيش عملاء متوزعين على موظفين', 'No leads assigned yet'))}</div>
    <div class="card"><h2>${L('مصادر العملاء والحملات', 'Lead sources & ROI')}</h2>${table([{ h: L('المصدر', 'Source') }, { h: L('عملاء', 'Leads'), n: 1 }, { h: L('تعاقدوا', 'Won'), n: 1 }, { h: L('وحدات', 'Units'), n: 1 }, { h: L('حجم المبيعات', 'Sales value'), n: 1 }, { h: L('نسبة التحويل', 'Conversion'), n: 1 }], src.map(x => `<tr>${td(`<b>${esc(x.k)}</b>`)}${td(N(x.n), 1)}${td(N(x.won), 1)}${td(N(x.units), 1)}${td(M(x.val), 1)}${td(`<span class="num">${P(x.n ? x.won / x.n * 100 : 0)}</span>`, 1)}</tr>`), '', 'stack')}
      <p class="note">${L('عشان تحسب العائد على كل حملة، سجّل تكلفة الحملة كسند صرف بند «دعاية» وبند فرعي باسم الحملة، وقارنها بحجم المبيعات هنا.', 'Record campaign cost as an advertising voucher named after the campaign.')}</p></div>` + base.call(this, all);
}; }
ACT.crmFrom = el => { Q.crmFrom = el.value; render(); };
/* ---------- brokers ---------- */
const brkPct = (b, k) => { const u = get('units', k.unit), p = get('projects', k.pid); if (+b.proj?.[k.pid] > 0) return +b.proj[k.pid]; const com = /تجاري|محل|إداري|اداري|عيادة|com|adm/i.test(`${u?.type || ''} ${u?.utype || ''} ${p?.sector || ''}`); return +(com ? b.pctCom : b.pctRes) || 0; };
function brkComms(bid) {
  return list('contracts').filter(k => k.status !== 'cancelled').map(k => ({ k, c: get('customers', k.cust) })).filter(x => x.c?.broker && (!bid || x.c.broker === bid)).map(({ k, c }) => {
    const b = get('brokers', c.broker) || {}, s = contractStats(k), pct = k.brkPct ?? brkPct(b, k), amt = Math.round(s.total * pct / 100);
    const downs = (k.inst || []).filter(i => i.k === 'down'), downPaid = downs.length ? downs.every(i => i.s === 'paid') : s.paid > 0;
    const paid = sum(list('txns').filter(t => t.broker === c.broker && t.contract === k.id && t.st !== 'cancelled' && t.st !== 'rejected' && !t.rev), t => (+t.amount || 0) + (+t.whtA || 0));
    return { k, c, b, total: s.total, pct, amt, due: downPaid, paid, rest: Math.max(0, amt - paid) };
  });
}
VIEWS.crm.brokers = function () {
  const bs = list('brokers').sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  return `<div class="bar"><span class="grow"></span>${wbtn('brkEdit', L('+ شركة تسويق', '+ Broker'))}</div>${bs.length ? table([{ h: L('الشركة / البروكر', 'Broker') }, { h: L('المسؤول', 'Contact') }, { h: L('الهاتف', 'Phone') }, { h: L('الرقم الضريبي', 'Tax no.') }, { h: L('عمولة سكني', 'Res. %'), n: 1 }, { h: L('عمولة تجاري', 'Com. %'), n: 1 }, { h: L('عملاء محالين', 'Leads'), n: 1 }, { h: L('عقود', 'Contracts'), n: 1 }, { h: L('المتبقي له', 'Owed'), n: 1 }, { h: '' }],
    bs.map(b => { const cm = brkComms(b.id); return `<tr>${td(`<b>${esc(b.name)}</b>${attList(b).length ? ` <button class="btn sm ghost" data-act="viewAtt" data-c="brokers" data-id="${esc(b.id)}">📎 ${L('العقد', 'Agreement')}</button>` : ` <span class="pill warn">${L('من غير عقد تسويق', 'no agreement')}</span>`}`)}${td(esc(b.contact || ''))}${td(`<span class="num">${esc(b.phone || '')}</span>`)}${td(`<span class="num">${esc(b.taxNo || '')}</span>`)}${td(P(+b.pctRes || 0), 1)}${td(P(+b.pctCom || 0), 1)}${td(N(list('customers').filter(c => c.broker === b.id).length), 1)}${td(N(cm.length), 1)}${td(M(sum(cm.filter(x => x.due), x => x.rest)), 1)}${td(`<button class="btn sm" data-act="brkStmt" data-id="${esc(b.id)}">${L('كشف حساب', 'Statement')}</button> ${wbtn('brkEdit', L('تعديل', 'Edit'), `data-id="${esc(b.id)}"`, 'sm ghost')}`)}</tr>`; }), '', 'stack') : empty(L('ضيف شركات التسويق اللي بتتعاملوا معاها', 'Add your brokers'))}`;
};
ACT.brkEdit = el => {
  const b = get('brokers', el.dataset?.id) || { pctRes: 2, pctCom: 3, proj: {} };
  modal(b.id ? L('تعديل شركة تسويق', 'Edit broker') : L('شركة تسويق جديدة', 'New broker'), `<div class="fg">${fld('name', L('اسم الشركة / البروكر', 'Name'), b.name, 'text', 'req')}${fld('contact', L('اسم المسؤول', 'Contact person'), b.contact)}${fld('phone', L('الهاتف', 'Phone'), b.phone, 'tel')}${fld('taxNo', L('الرقم الضريبي', 'Tax number'), b.taxNo)}
    ${fld('pctRes', L('نسبة العمولة — سكني %', 'Commission — residential %'), b.pctRes, 'number')}${fld('pctCom', L('نسبة العمولة — تجاري / إداري %', 'Commission — commercial %'), b.pctCom, 'number')}</div>
    <h3>${L('نسبة خاصة لمشروع (اختياري)', 'Per-project rate (optional)')}</h3><div class="fg">${list('projects').filter(p => p.sector !== 'hq').map(p => fld('pj_' + p.id, `${p.id} %`, b.proj?.[p.id] ?? '', 'number')).join('')}</div>
    ${b.id ? '' : `<label class="f wide">${L('عقد التسويق (PDF)', 'Marketing agreement (PDF)')}<input type="file" name="agr" accept=".pdf,image/*"></label>`}`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f); if (!String(o.name || '').trim()) return toast(L('اكتب الاسم', 'Enter the name'));
      const proj = {}; Object.keys(o).filter(k => k.startsWith('pj_')).forEach(k => { if (o[k] !== '' && o[k] != null && +o[k] > 0) proj[k.slice(3)] = +o[k]; delete o[k]; });
      const files = [...(f.querySelector('[name=agr]')?.files || [])]; let att = attList(b); if (files.length) { const up = await attUpload(files); if (!up) return; att = [...att, ...up.map(x => ({ ...x, k: 'agreement' }))]; }
      const { agr: _g, ...d } = o; if (await save('brokers', b.id || uid('bk'), { ...(b.id ? stripMeta(b) : {}), ...d, pctRes: +d.pctRes || 0, pctCom: +d.pctCom || 0, proj, att }, b.id ? 'broker-edit' : 'broker-add')) dlg().close();
    });
};
VIEWS.crm.comm = function () {
  const cm = brkComms(Q.bkF || ''), pend = cm.filter(x => !x.due), due = cm.filter(x => x.due && x.rest > 0);
  return `<div class="bar"><select data-chg="bkF" style="max-width:240px"><option value="">${L('كل شركات التسويق', 'All brokers')}</option>${opt(list('brokers').map(b => [b.id, b.name]), Q.bkF || '')}</select></div>
    <div class="kpis">${kpi(L('إجمالي العمولات', 'Total commissions'), M(sum(cm, x => x.amt)), `${N(cm.length)} ${L('عقد', 'contracts')}`)}${kpi(L('معلقة لحين سداد المقدم', 'Pending down payment'), M(sum(pend, x => x.amt)), N(pend.length))}${kpi(L('مستحقة للصرف', 'Due for payment'), M(sum(due, x => x.rest)), N(due.length), true)}${kpi(L('المصروف', 'Paid'), M(sum(cm, x => x.paid)))}</div>
    ${cm.length ? table([{ h: L('البروكر', 'Broker') }, { h: L('العميل', 'Customer') }, { h: L('المشروع · الوحدة', 'Project · unit') }, { h: L('قيمة العقد', 'Contract'), n: 1 }, { h: '%', n: 1 }, { h: L('العمولة', 'Commission'), n: 1 }, { h: L('الحالة', 'Status') }, { h: L('المصروف', 'Paid'), n: 1 }, { h: L('المتبقي', 'Left'), n: 1 }, { h: '' }],
      cm.map(x => `<tr>${td(`<b>${esc(x.b.name || '')}</b>`)}${td(esc(x.c.name))}${td(`${esc(x.k.pid)} · ${esc(get('units', x.k.unit)?.code || '')}`)}${td(M(x.total), 1)}${td(P(x.pct), 1)}${td(M(x.amt), 1)}${td(x.due ? (x.rest ? `<span class="pill ok">${L('مستحقة للصرف', 'Due')}</span>` : `<span class="pill">${L('اتصرفت', 'Paid')}</span>`) : `<span class="pill warn">${L('معلقة لحين سداد المقدم', 'Waiting for the down payment')}</span>`)}${td(M(x.paid), 1)}${td(M(x.rest), 1)}${td(x.due && x.rest ? wbtn('brkPay', L('صرف عمولة', 'Pay'), `data-k="${esc(x.k.id)}"`, 'sm') : '')}</tr>`), '', 'stack') : empty(L('مفيش عقود لعملاء محالين من بروكرز', 'No broker contracts yet'))}`;
};
ACT.bkF = el => { Q.bkF = el.value; render(); };
ACT.brkPay = el => {
  const x = brkComms().find(r => r.k.id === el.dataset.k); if (!x) return; const T = typeof TAXS === 'function' ? TAXS() : { whtPro: 5 };
  modal(`${L('صرف عمولة', 'Pay commission')} — ${esc(x.b.name)}`, `<p class="sub">${esc(x.c.name)} · ${esc(x.k.pid)} · ${L('المتبقي', 'left')} <b>${M(x.rest)}</b></p><div class="fg">
    ${fld('amount', L('قيمة العمولة (قبل الخصم)', 'Commission (gross)'), x.rest, 'number')}${fld('wht', L('خصم من المنبع %', 'WHT %'), T.whtPro ?? 5, 'number')}${fld('acc', L('من خزينة / بنك', 'From'), opt([['', '—']]) + accOpts(), 'select')}${fld('date', L('التاريخ', 'Date'), TODAY, 'date')}${fld('doc', L('رقم فاتورة شركة التسويق', 'Broker invoice no.'), '')}${attFld('txns')}</div>
    <p class="note">${L('السند هيروح للاعتماد، ومش هيتعتمد من غير فاتورة شركة التسويق مرفوعة عليه.', 'The voucher needs the broker invoice attached before approval.')}</p><div id="bkNet" class="note"></div>`,
    `<button class="btn pri" data-ok>${L('إنشاء سند الصرف', 'Create voucher')}</button>`, f => {
      const calc = () => { const o = readForm(f), w = Math.round((+o.amount || 0) * (+o.wht || 0) / 100); f.querySelector('#bkNet').innerHTML = `${L('الخصم', 'WHT')} ${M(w)} · ${L('الصافي اللي هيتصرف', 'net paid')} <b>${M((+o.amount || 0) - w)}</b>`; }; f.oninput = calc; calc();
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f); if (!o.acc || !(+o.amount > 0)) return toast(L('اختار الخزينة والمبلغ', 'Choose the account and amount'));
        if (+o.amount > x.rest + 1) return toast(L('المبلغ أكبر من المتبقي', 'More than what is left'));
        const w = Math.round(+o.amount * (+o.wht || 0) / 100);
        if (await save('txns', uid('t'), { dir: 'out', cat: 'admin', sub: L('عمولات بروكرز', 'Broker commissions'), coa: '4201', amount: +o.amount - w, whtA: w, acc: o.acc, date: o.date, pid: x.k.pid, party: x.b.name, doc: o.doc || '', method: get('accounts', o.acc)?.type === 'bank' ? 'transfer' : 'cash', broker: x.b.id, contract: x.k.id, note: `${L('عمولة بيع', 'Sale commission')} — ${x.c.name} · ${get('units', x.k.unit)?.code || ''} (${x.pct}%)`, st: 'draft' })) { dlg().close(); toast(L('سند الصرف راح للاعتماد ✓', 'Voucher sent for approval ✓')); }
      };
    });
};
{ const base = approveRec; approveRec = async function (c, id, quiet) { const r = get(c, id); if (c === 'txns' && r?.broker && !attList(r).length) { toast(L('ارفع فاتورة شركة التسويق على السند الأول', 'Attach the broker invoice first'), 'bad'); return false; } return base(c, id, quiet); }; }
ACT.brkStmt = el => {
  const b = get('brokers', el.dataset.id); if (!b) return; const cm = brkComms(b.id), leads = list('customers').filter(c => c.broker === b.id), pays = list('txns').filter(t => t.broker === b.id && t.st !== 'cancelled' && t.st !== 'rejected');
  modal(`${L('كشف حساب', 'Statement')} — ${esc(b.name)}`, `<div class="kpis">${kpi(L('عملاء محالين', 'Referred'), N(leads.length))}${kpi(L('عقود مغلقة', 'Closed'), N(cm.length))}${kpi(L('عمولات مستحقة', 'Earned'), M(sum(cm.filter(x => x.due), x => x.amt)))}${kpi(L('المصروف', 'Paid'), M(sum(pays, t => (+t.amount || 0) + (+t.whtA || 0))))}${kpi(L('المتبقي له', 'Owed'), M(sum(cm.filter(x => x.due), x => x.rest)), '', true)}</div>
    <h3>${L('العملاء المحالين', 'Referred leads')}</h3>${leads.length ? table([{ h: L('العميل', 'Lead') }, { h: L('تاريخ الإحالة', 'Referred') }, { h: L('الحماية لحد', 'Protected until') }, { h: L('المرحلة', 'Stage') }], leads.map(c => `<tr>${td(esc(c.name))}${td(D(c.refD))}${td(c.protU ? D(c.protU) + (c.protU >= TODAY ? '' : ` <span class="note">${L('انتهت', 'ended')}</span>`) : '—')}${td(lab(STAGES, stg(c)))}</tr>`), '', 'stack') : empty('—')}
    <h3>${L('العقود والعمولات', 'Contracts & commissions')}</h3>${cm.length ? table([{ h: L('العميل', 'Customer') }, { h: L('الوحدة', 'Unit') }, { h: L('العمولة', 'Commission'), n: 1 }, { h: L('الحالة', 'Status') }, { h: L('المصروف', 'Paid'), n: 1 }, { h: L('المتبقي', 'Left'), n: 1 }], cm.map(x => `<tr>${td(esc(x.c.name))}${td(`${esc(x.k.pid)} · ${esc(get('units', x.k.unit)?.code || '')}`)}${td(M(x.amt), 1)}${td(x.due ? L('مستحقة', 'Due') : L('معلقة لحين سداد المقدم', 'Pending'))}${td(M(x.paid), 1)}${td(M(x.rest), 1)}</tr>`), '', 'stack') : empty('—')}
    <h3>${L('المدفوعات', 'Payments')}</h3>${pays.length ? table([{ h: L('التاريخ', 'Date') }, { h: L('السند', 'Voucher') }, { h: L('الصافي', 'Net'), n: 1 }, { h: L('خصم المنبع', 'WHT'), n: 1 }, { h: L('الحالة', 'Status') }], pays.map(t => `<tr>${td(D(t.date))}${td(esc(t.sn || t.doc || ''))}${td(M(t.amount), 1)}${td(M(t.whtA || 0), 1)}${td(stPill(t.st, t))}</tr>`), '', 'stack') : empty('—')}`, '');
};
