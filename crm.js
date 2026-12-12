'use strict';
/* ================= CRM: leads pipeline, follow-ups, activities, team & source reports ================= */
Object.assign(STAGES, { contacted: ['تم التواصل', 'Contacted'], visit: ['زيارة / معاينة', 'Site visit'], nego: ['تفاوض وعرض سعر', 'Negotiation'] });
const PIPE = ['lead', 'contacted', 'visit', 'nego', 'eoi', 'client', 'lost'];
const ACT_T = { call: ['مكالمة', 'Call'], whatsapp: ['واتساب', 'WhatsApp'], visit: ['زيارة موقع', 'Site visit'], meeting: ['اجتماع بالمكتب', 'Office meeting'], offer: ['إرسال عرض سعر', 'Offer sent'], note: ['ملاحظة', 'Note'] };
const LOST_R = ['السعر أعلى من الميزانية', 'الموقع غير مناسب', 'نظام السداد', 'اشترى من منافس', 'لا يرد', 'غير جاد / استفسار فقط', 'التوقيت مش مناسب', 'أخرى'];
const UTYPES = ['شقة', 'دوبلكس', 'روف', 'بنتهاوس', 'محل تجاري', 'وحدة إدارية', 'عيادة', 'فيلا'];
const BUDGETS = ['أقل من 2 مليون', '2 – 4 مليون', '4 – 6 مليون', '6 – 10 مليون', 'أكثر من 10 مليون'];
const CRM = () => ({ agents: [], sources: [], ...(get('settings', 'crm') || {}) });
const srcList = () => [...new Set([...SOURCES, 'TikTok', 'WhatsApp', L('حملة SMS', 'SMS campaign'), L('معرض / فعالية', 'Event'), ...(CRM().sources || [])])];
const normPhone = p => { let s = AR_DIG(String(p || '')).replace(/[^\d+]/g, ''); if (s.startsWith('+20')) s = '0' + s.slice(3); else if (s.startsWith('0020')) s = '0' + s.slice(4); else if (/^20\d{10}$/.test(s)) s = '0' + s.slice(2); return s; };
const waLink = p => { const s = normPhone(p); return /^01\d{9}$/.test(s) ? `https://wa.me/2${s}` : ''; };
const leadLate = c => c.nextD && c.nextD < TODAY && !['client', 'lost'].includes(c.stage || 'lead');
TAB.crm = TAB.crm || 'pipe';
VIEWS.crm = {
  t: ['إدارة <b>العملاء والمبيعات</b> CRM', 'Sales <b>CRM</b>'],
  render() {
    const tabs = [['pipe', L('خط المبيعات', 'Pipeline')], ['follow', L('المتابعات', 'Follow-ups')], ['report', L('تقارير المبيعات', 'Sales reports')], ['team', L('الفريق والمصادر', 'Team & sources')]];
    const q = Q.crmq || '', ag = Q.crmag || '', pj = Q.crmpj || '';
    const all = list('customers').filter(c => (!q || nK(c.name + ' ' + (c.phone || '')).includes(nK(q))) && (!ag || c.agent === ag) && (!pj || c.pid === pj));
    const bar = `<div class="bar"><input data-inp="crmq" placeholder="${L('بحث بالاسم أو الموبايل', 'Search name or phone')}" value="${esc(q)}" style="max-width:240px">
      <select data-chg="crmAg" style="max-width:180px"><option value="">${L('كل المسؤولين', 'All agents')}</option>${opt(CRM().agents.map(a => [a, a]), ag)}</select>
      <select data-chg="crmPj" style="max-width:200px"><option value="">${L('كل المشروعات', 'All projects')}</option>${projOpts(pj)}</select><span class="grow"></span>${wbtn('crmLead', L('+ عميل محتمل', '+ Lead'))}</div>`;
    const body = { pipe: () => this.pipe(all), follow: () => this.follow(all), report: () => this.report(all), team: () => this.team() }[TAB.crm]();
    return `<div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${TAB.crm === k}" data-act="crmTab" data-k="${k}">${t}</button>`).join('')}</div>${TAB.crm === 'team' ? '' : bar}${body}`;
  },
  pipe(all) {
    const late = all.filter(leadLate).length, todayN = all.filter(c => c.nextD === TODAY).length, open = all.filter(c => !['client', 'lost'].includes(c.stage || 'lead'));
    const card = c => `<button class="lc ${leadLate(c) ? 'late' : ''}" data-act="crmOpen" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><span class="num">${esc(c.phone || '')}</span><small>${[c.pid, c.utype, c.agent].filter(Boolean).map(esc).join(' · ')}</small>${c.nextD ? `<small class="${leadLate(c) ? 'bad' : ''}">${L('متابعة', 'Follow-up')} ${D(c.nextD)}${c.nextA ? ' · ' + esc(c.nextA) : ''}</small>` : ''}</button>`;
    return `<style>.kan{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(210px,1fr);gap:10px;overflow-x:auto;padding-bottom:8px}.kc{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:8px;min-height:180px}.kc h3{font-size:14px;margin:4px 6px 8px;display:flex;justify-content:space-between;color:var(--bink)}
      .lc{display:flex;flex-direction:column;gap:2px;text-align:start;width:100%;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:6px;cursor:pointer;font:inherit;color:inherit}.lc:hover{border-color:var(--brand)}.lc small{color:var(--muted);font-size:12px}.lc.late{border-inline-start:3px solid var(--bad)}.lc .bad{color:var(--bad)}</style>
      <div class="kpis">${kpi(L('عملاء محتملين مفتوحين', 'Open leads'), N(open.length), '', true)}${kpi(L('متابعات النهارده', 'Follow-ups today'), N(todayN))}${kpi(L('متابعات متأخرة', 'Overdue follow-ups'), N(late))}${kpi(L('نسبة التحويل لتعاقد', 'Conversion to contract'), P(all.length ? all.filter(c => c.stage === 'client').length / all.length * 100 : 0))}</div>
      <div class="kan">${PIPE.map(s => { const cs = all.filter(c => (c.stage || 'lead') === s).sort((a, b) => (a.nextD || '9').localeCompare(b.nextD || '9')); const shown = s === 'client' || s === 'lost' ? cs.slice(0, 25) : cs;
        return `<div class="kc"><h3><span>${lab(STAGES, s)}</span><span class="num">${cs.length}</span></h3>${shown.map(card).join('')}${shown.length < cs.length ? `<p class="note">${L(`+ ${cs.length - shown.length} آخرين — استخدم البحث`, `+${cs.length - shown.length} more — use search`)}</p>` : ''}</div>`; }).join('')}</div>`;
  },
  follow(all) {
    const lim = addD(TODAY, 7), cs = all.filter(c => c.nextD && c.nextD <= lim && !['client', 'lost'].includes(c.stage || 'lead')).sort((a, b) => a.nextD.localeCompare(b.nextD));
    const none = all.filter(c => !c.nextD && !['client', 'lost'].includes(c.stage || 'lead'));
    const rows = arr => arr.map(c => `<tr class="${leadLate(c) ? 'over' : ''}">${td(c.nextD ? D(c.nextD) : '—')}${td(`<b>${esc(c.name)}</b>`)}${td(`<span class="num">${esc(c.phone || '')}</span>${waLink(c.phone) ? ` <a href="${waLink(c.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}`)}${td(lab(STAGES, c.stage || 'lead'))}${td(esc(c.nextA || ''))}${td(esc(c.agent || ''))}${td(`<button class="btn sm" data-act="crmLog" data-id="${esc(c.id)}">${L('سجّل تواصل', 'Log')}</button> <button class="btn sm" data-act="crmOpen" data-id="${esc(c.id)}">${L('فتح', 'Open')}</button>`)}</tr>`);
    const cols = [{ h: L('موعد المتابعة', 'Due') }, { h: L('العميل', 'Lead') }, { h: L('الموبايل', 'Phone') }, { h: L('المرحلة', 'Stage') }, { h: L('الإجراء', 'Action') }, { h: L('المسؤول', 'Agent') }, { h: '' }];
    return `<div class="card"><h2>${L('متابعات متأخرة وخلال 7 أيام', 'Overdue and next 7 days')}</h2>${cs.length ? table(cols, rows(cs), '', 'stack') : empty(L('مفيش متابعات مستحقة', 'Nothing due'))}</div>
      <div class="card"><h2>${L('عملاء مفتوحين من غير موعد متابعة', 'Open leads with no follow-up date')} <small>${N(none.length)}</small></h2><p class="sub">${L('كل عميل مفتوح لازم يكون له موعد متابعة جاي.', 'Every open lead needs a next follow-up.')}</p>${none.length ? table(cols, rows(none.slice(0, 100)), '', 'stack') : empty(L('كله تمام', 'All set'))}</div>`;
  },
  report(all) {
    const funnel = PIPE.map(s => ({ label: lab(STAGES, s), a: all.filter(c => (c.stage || 'lead') === s).length }));
    const bySrc = Object.entries(by(all, c => c.source || L('غير محدد', 'Unknown'))).map(([k, a]) => [k, a.length, a.filter(c => c.stage === 'client').length]).sort((x, y) => y[1] - x[1]);
    const since = addD(TODAY, -30), byAg = Object.entries(by(all.filter(c => c.agent), c => c.agent)).map(([k, a]) => [k, a.length, sum(a, c => (c.acts || []).filter(x => x.d >= since).length), a.filter(c => leadLate(c)).length, a.filter(c => c.stage === 'client').length]);
    const lost = Object.entries(by(all.filter(c => c.stage === 'lost'), c => c.lostR || L('غير محدد', 'Unknown'))).map(([k, a]) => ({ label: esc(k), a: a.length, right: N(a.length) }));
    return `<div class="grid2"><div class="card"><h2>${L('قمع المبيعات', 'Sales funnel')}</h2>${bars(funnel.map(f => ({ ...f, right: N(f.a) })))}</div>
      <div class="card"><h2>${L('أسباب عدم الإكمال', 'Lost reasons')}</h2>${lost.length ? bars(lost) : empty(L('لا يوجد', 'None'))}</div></div>
      <div class="card"><h2>${L('حسب مصدر العميل', 'By lead source')}</h2>${table([{ h: L('المصدر', 'Source') }, { h: L('عملاء', 'Leads'), n: 1 }, { h: L('تعاقد', 'Contracted'), n: 1 }, { h: L('نسبة التحويل', 'Conversion'), n: 1 }], bySrc.map(([k, n, w]) => `<tr>${td(esc(k))}${td(N(n), 1)}${td(N(w), 1)}${td(P(n ? w / n * 100 : 0), 1)}</tr>`), '', 'stack')}</div>
      <div class="card"><h2>${L('أداء فريق المبيعات', 'Sales team')}</h2>${byAg.length ? table([{ h: L('المسؤول', 'Agent') }, { h: L('عملاء', 'Leads'), n: 1 }, { h: L('تواصل آخر 30 يوم', 'Activities 30d'), n: 1 }, { h: L('متابعات متأخرة', 'Overdue'), n: 1 }, { h: L('تعاقد', 'Contracted'), n: 1 }], byAg.map(r => `<tr>${td(esc(r[0]))}${td(N(r[1]), 1)}${td(N(r[2]), 1)}${td(r[3] ? `<b class="bad">${N(r[3])}</b>` : '0', 1)}${td(N(r[4]), 1)}</tr>`), '', 'stack') : empty(L('سجّل أسماء الفريق من تبويب «الفريق والمصادر» ووزّع العملاء عليهم', 'Add your team in “Team & sources” and assign leads'))}</div>`;
  },
  team() {
    const c = CRM();
    return `<div class="card"><h2>${L('فريق المبيعات', 'Sales team')}</h2><p class="sub">${L('الأسماء دي هي اللي بتظهر في قائمة «المسؤول» لكل عميل.', 'These names appear in each lead’s “Agent” list.')}</p>
      <div class="bar">${c.agents.map(a => `<span class="pill">${esc(a)} <button class="btn ghost sm" data-act="crmDelAg" data-v="${esc(a)}" aria-label="remove">✕</button></span>`).join(' ') || `<span class="note">${L('لا يوجد', 'None yet')}</span>`}</div>
      <div class="bar"><input id="newAg" placeholder="${L('اسم موظف المبيعات', 'Agent name')}" style="max-width:260px"><button class="btn" data-act="crmAddAg">${L('إضافة', 'Add')}</button></div></div>
      <div class="card"><h2>${L('مصادر العملاء', 'Lead sources')}</h2><div class="bar">${srcList().map(s => `<span class="pill">${esc(s)}</span>`).join(' ')}</div>
      <div class="bar"><input id="newSrc" placeholder="${L('مصدر جديد (مثلاً: حملة نوفمبر)', 'New source')}" style="max-width:260px"><button class="btn" data-act="crmAddSrc">${L('إضافة', 'Add')}</button></div></div>`;
  }
};
ACT.crmTab = el => { TAB.crm = el.dataset.k; render(); };
ACT.crmAg = el => { Q.crmag = el.value; render(); };
ACT.crmPj = el => { Q.crmpj = el.value; render(); };
const saveCrm = d => save('settings', 'crm', { ...CRM(), ...d }, 'crm-settings');
ACT.crmAddAg = () => { const v = document.getElementById('newAg').value.trim(); if (!v) return; if (CRM().agents.includes(v)) return toast(L('الاسم موجود', 'Already there')); saveCrm({ agents: [...CRM().agents, v] }); };
ACT.crmDelAg = el => saveCrm({ agents: CRM().agents.filter(a => a !== el.dataset.v) });
ACT.crmAddSrc = () => { const v = document.getElementById('newSrc').value.trim(); if (!v) return; saveCrm({ sources: [...(CRM().sources || []), v] }); };
const stripMeta = c => { const { id, by: _b, at: _a, ...d } = c; return d; };
ACT.crmLead = el => {
  const c = get('customers', el.dataset?.id) || { stage: 'lead', agent: Q.crmag || '' };
  modal(c.id ? L('تعديل بيانات العميل', 'Edit lead') : L('عميل محتمل جديد', 'New lead'), `<div class="fg">
    ${fld('name', L('الاسم بالكامل', 'Full name'), c.name, 'text', 'req')}${fld('phone', L('الموبايل', 'Mobile'), c.phone, 'tel', 'req')}${fld('phone2', L('موبايل آخر / واتساب', 'Other / WhatsApp'), c.phone2, 'tel')}
    ${fld('source', L('المصدر', 'Source'), opt([['', '— اختر —'], ...srcList().map(s => [s, s])], c.source), 'select')}${fld('campaign', L('الحملة / الإعلان', 'Campaign'), c.campaign)}
    ${fld('pid', L('المشروع المهتم به', 'Project of interest'), opt([['', '— اختر —']]) + projOpts(c.pid, p => p.sector !== 'hq'), 'select')}${fld('utype', L('نوع الوحدة', 'Unit type'), opt([['', '—'], ...UTYPES.map(x => [x, x])], c.utype), 'select')}
    ${fld('budget', L('الميزانية', 'Budget'), opt([['', '—'], ...BUDGETS.map(x => [x, x])], c.budget), 'select')}${fld('pay', L('طريقة الدفع المفضلة', 'Payment preference'), opt([['', '—'], ['كاش', 'كاش'], ['تقسيط', 'تقسيط']], c.pay), 'select')}
    ${fld('agent', L('المسؤول عن العميل', 'Agent'), opt([['', '— اختر —'], ...CRM().agents.map(a => [a, a])], c.agent), 'select')}${fld('stage', L('المرحلة', 'Stage'), opt(PIPE.map(s => [s, lab(STAGES, s)]), c.stage || 'lead'), 'select')}
    ${fld('nextD', L('موعد المتابعة الجاية', 'Next follow-up'), c.nextD || addD(TODAY, 1), 'date')}${fld('nextA', L('الإجراء المطلوب', 'Next action'), opt([['', '—'], ...Object.values(ACT_T).map(a => [a[0], a[0]])], c.nextA), 'select')}
    ${fld('lostR', L('سبب عدم الإكمال (لو لم يكمل)', 'Lost reason'), opt([['', '—'], ...LOST_R.map(x => [x, x])], c.lostR), 'select')}${fld('notes', L('ملاحظات', 'Notes'), c.notes, 'textarea')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f), ph = normPhone(o.phone);
      if (!check(o, [[!String(o.name || '').trim(), L('الاسم مطلوب', 'Name required')], [!/^01[0125]\d{8}$/.test(ph) && !/^\+?\d{8,15}$/.test(ph), L('رقم الموبايل غير صحيح', 'Invalid mobile number')], [!o.source, L('اختر المصدر', 'Choose the source')], [!o.agent && !('owner' in o) && CRM().agents.length, L('اختر المسؤول عن العميل', 'Choose the agent')],
        [Object.entries(S.customers || {}).some(([xid, x]) => xid !== c.id && (normPhone(x.phone) === ph || normPhone(x.phone2) === ph)), L('الرقم ده مسجل لعميل تاني عند زميل أو في المسبح — كلّم مدير المبيعات', 'This number is already registered — ask the sales manager')], [o.stage === 'lost' && !o.lostR, L('حدد سبب عدم الإكمال', 'Choose the lost reason')], [!['client', 'lost'].includes(o.stage) && !o.nextD, L('حدد موعد المتابعة', 'Set a follow-up date')]])) return;
      const d = { ...(c.id ? stripMeta(c) : { acts: [] }), ...o, phone: ph, phone2: normPhone(o.phone2), stage: o.stage };
      if (!c.id) d.acts = [{ d: TODAY, t: 'note', n: L('تم تسجيل العميل', 'Lead created'), by: ME.name || '' }];
      if (c.id && c.stage !== o.stage) d.acts = [...(d.acts || []), { d: TODAY, t: 'note', n: `${L('نقل المرحلة', 'Stage')}: ${lab(STAGES, c.stage || 'lead')} ← ${lab(STAGES, o.stage)}`, by: ME.name || '' }];
      if (await save('customers', c.id || uid('c'), d)) dlg().close();
    });
};
ACT.crmLog = el => {
  const c = get('customers', el.dataset.id); if (!c) return;
  modal(`${L('تسجيل تواصل', 'Log activity')} — ${esc(c.name)}`, `<div class="fg">${fld('t', L('نوع التواصل', 'Type'), optMap(ACT_T, 'call'), 'select')}${fld('d', L('التاريخ', 'Date'), TODAY, 'date')}
    ${fld('n', L('اللي حصل', 'What happened'), '', 'textarea')}${fld('stage', L('المرحلة بعد التواصل', 'Stage after'), opt(PIPE.map(s => [s, lab(STAGES, s)]), c.stage || 'lead'), 'select')}
    ${fld('nextD', L('موعد المتابعة الجاية', 'Next follow-up'), addD(TODAY, 3), 'date')}${fld('nextA', L('الإجراء الجاي', 'Next action'), opt([['', '—'], ...Object.values(ACT_T).map(a => [a[0], a[0]])]), 'select')}${fld('lostR', L('سبب عدم الإكمال (لو لم يكمل)', 'Lost reason'), opt([['', '—'], ...LOST_R.map(x => [x, x])]), 'select')}</div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const o = readForm(f);
      if (!check(o, [[!String(o.n || '').trim(), L('اكتب اللي حصل', 'Describe what happened')], [o.d > TODAY, L('لا يُسمح بتاريخ مستقبلي', 'Future dates are not allowed')], [o.stage === 'lost' && !o.lostR, L('حدد سبب عدم الإكمال', 'Choose the lost reason')], [!['client', 'lost'].includes(o.stage) && (!o.nextD || o.nextD < TODAY), L('حدد موعد متابعة جاي', 'Set a future follow-up')]])) return;
      const d = stripMeta(c); d.acts = [...(d.acts || []), { d: o.d, t: o.t, n: o.n, by: ME.name || '' }];
      if (o.stage !== (c.stage || 'lead')) d.acts.push({ d: o.d, t: 'note', n: `${L('نقل المرحلة', 'Stage')}: ${lab(STAGES, c.stage || 'lead')} ← ${lab(STAGES, o.stage)}`, by: ME.name || '' });
      Object.assign(d, { stage: o.stage, nextD: ['client', 'lost'].includes(o.stage) ? '' : o.nextD, nextA: o.nextA, ...(o.lostR ? { lostR: o.lostR } : {}) });
      if (await save('customers', c.id, d, 'crm-activity')) dlg().close();
    });
};
ACT.crmOpen = el => {
  const c = get('customers', el.dataset.id); if (!c) return;
  const ks = list('contracts').filter(k => k.cust === c.id), wa = waLink(c.phone);
  const acts = [...(c.acts || [])].sort((a, b) => b.d.localeCompare(a.d));
  modal(esc(c.name), `<div class="kpis">${kpi(L('المرحلة', 'Stage'), lab(STAGES, c.stage || 'lead'))}${kpi(L('المتابعة الجاية', 'Next follow-up'), c.nextD ? D(c.nextD) : '—', esc(c.nextA || ''))}${kpi(L('عقود', 'Contracts'), N(ks.length), ks.length ? M(sum(ks, k => +k.price || 0)) : '')}</div>
    <p><span class="num">${esc(c.phone || '')}</span>${wa ? ` · <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}${c.phone ? ` · ${L('اتصال', 'Call')}: <span class="num">${esc(c.phone)}</span>` : ''}</p>
    <p class="note">${[c.source, c.campaign, c.pid, c.utype, c.budget, c.pay, c.agent].filter(Boolean).map(esc).join(' · ')}</p>${c.notes ? `<p>${esc(c.notes)}</p>` : ''}
    <h3>${L('سجل التواصل', 'Activity log')}</h3>${acts.length ? `<div class="dl">${acts.map(a => `<div class="r"><div class="d">${D(a.d)}<small>${lab(ACT_T, a.t)}</small></div><div class="t">${esc(a.n)}${a.by ? `<small>${esc(a.by)}</small>` : ''}</div></div>`).join('')}</div>` : empty(L('لا يوجد تواصل مسجل', 'No activity yet'))}
    ${ks.length ? `<h3>${L('العقود', 'Contracts')}</h3>${ks.map(k => { const s = contractStats(k); return `<p>${esc(k.pid)} · ${esc(get('units', k.unit)?.code || '')} · ${M(s.total)} · ${L('محصل', 'paid')} ${M(s.paid)}${s.overdue ? ` · <b class="bad">${L('متأخر', 'overdue')} ${M(s.overdue)}</b>` : ''}</p>`; }).join('')}` : ''}`,
    `<button class="btn pri" data-act="crmLog" data-id="${esc(c.id)}">${L('سجّل تواصل', 'Log activity')}</button><button class="btn" data-act="crmLead" data-id="${esc(c.id)}">${L('تعديل البيانات', 'Edit')}</button>`);
};
/* keep the old Sales ▸ leads tab pointing to the CRM */
if (VIEWS.sales && VIEWS.sales.leads) VIEWS.sales.leads = () => `<div class="card"><h2>${L('العملاء المحتملين اتنقلوا لشاشة CRM', 'Leads moved to the CRM screen')}</h2><p class="sub">${L('خط المبيعات والمتابعات وسجل التواصل كلها في شاشة «إدارة العملاء CRM».', 'Pipeline, follow-ups and activity log are on the CRM screen.')}</p><a class="btn pri" href="#crm">${L('فتح CRM', 'Open CRM')}</a></div>`;
