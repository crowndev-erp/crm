'use strict';
/* ================= HR: direct-manager approval + field attendance from the phone (location + photo) =================
   employees.mgr   direct manager (employee id) — approves his team's leave / permission / mission requests
   employees.field true → records attendance from the phone on site instead of the fingerprint device
   leaves.st       mgr (waiting for the direct manager) → pending (HR) → approved | rejected ; leaves.mdec {emp, by, at, s}
   attm.days[d]    {in, out, inG/outG: {lat, lng, acc, site, dist, ok, err}, inP/outP: asset id, src: 'gps'}
   settings.hr     sites [{id, n, lat, lng, r}], lvFinal 'hr' | 'mgr', geoMode 'flag' | 'block', photoReq bool */
const HRF = () => ({ sites: [], lvFinal: 'hr', geoMode: 'flag', photoReq: true, ...(S.settings?.hr || {}) });
const geoDist = (a, b) => { const R = 6371000, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h))); };
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function geoNow() {
  return new Promise(res => {
    if (!navigator.geolocation) return res({ err: 'na' });
    let done = false; const t = setTimeout(() => { if (!done) { done = true; res({ err: 'timeout' }); } }, 25000);
    try {
      navigator.geolocation.getCurrentPosition(p => { if (done) return; done = true; clearTimeout(t); res({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy || 0) }); },
        e => { if (done) return; done = true; clearTimeout(t); res({ err: e && e.code === 1 ? 'denied' : 'fail' }); }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    } catch (e) { done = true; clearTimeout(t); res({ err: 'na' }); }
  });
}
const GEO_ERR = { na: ['المتصفح هنا مش بيدّي الموقع', 'Location is not available here'], denied: ['اترفض إذن الموقع — فعّله من إعدادات المتصفح', 'Location permission denied'], fail: ['ما قدرناش نحدد الموقع — اطلع مكان مفتوح وجرّب تاني', 'Could not get the location'], timeout: ['تحديد الموقع أخد وقت طويل — جرّب تاني', 'Location timed out'] };
function nearSite(g, eid) {
  const allow = eid && (get('employees', eid)?.sites || []).length ? new Set(get('employees', eid).sites) : null;
  const sites = (HRF().sites || []).filter(s => !allow || allow.has(s.id)).filter(s => isFinite(+s.lat) && isFinite(+s.lng) && s.lat !== '' && s.lng !== '');
  if (g.err) return { err: g.err, ok: false };
  if (!sites.length) return { ...g, site: '', dist: null, ok: true, nosite: true };
  const best = sites.map(s => ({ s, d: geoDist(g, { lat: +s.lat, lng: +s.lng }) })).sort((a, b) => a.d - b.d)[0];
  const r = +best.s.r || 150, slack = Math.min(+g.acc || 0, 100);
  return { ...g, site: best.s.n || '', dist: best.d, ok: best.d <= r + slack };
}
async function shrinkPhoto(file) {
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(res => c.toBlob(res, 'image/jpeg', .8)); return b ? new File([b], `punch-${Date.now()}.jpg`, { type: 'image/jpeg' }) : file;
  } catch (e) { return file; }
}
/* ---------- the employee's punch card on his page ---------- */
function fieldCard(e, preview) {
  if (!e.field || e.field === 'x') return '';
  const d = TODAY, r = S.attm?.[`${e.id}|${ymOf(d)}`]?.days?.[d] || {};
  const st = !r.in ? 'in' : 'out', mine = ACCESS.me?.()?.emp === e.id;
  return `<div class="card"><h2>${L('تسجيل الحضور من الموقع', 'Site attendance')} — ${D(d)}</h2>
    <div class="kpis">${kpi(L('حضور', 'In'), r.in ? `<span class="num">${esc(r.in)}</span>` : '—', r.inG ? geoTxt(r.inG) : '', !!r.in)}${kpi(L('انصراف', 'Out'), r.out ? `<span class="num">${esc(r.out)}</span>` : '—', r.outG ? geoTxt(r.outG) : '')}</div>
    <div class="bar"><span class="note">${L('بيتسجل موقعك الحالي وصورة منك، والوقت بتاع دلوقتي.', 'Your location, a photo and the current time are recorded.')}</span><span class="grow"></span>
      ${mine ? `<button class="btn pri" data-act="punch" data-e="${esc(e.id)}" data-k="${st}">${st === 'in' ? L('سجّل حضور', 'Check in') : r.out ? L('عدّل الانصراف', 'Update check-out') : L('سجّل انصراف', 'Check out')}</button>` : `<span class="note">${preview ? L('(الزرار بيظهر للموظف نفسه)', '(shown to the employee)') : ''}</span>`}</div></div>`;
}
const geoTxt = g => g.err ? L('من غير موقع', 'no location') : g.ok ? `${L('في', 'at')} ${esc(g.site || L('الموقع', 'site'))}` : `${L('بعيد', 'away')} ${N(g.dist)} ${L('م عن', 'm from')} ${esc(g.site)}`;
ACT.punch = async el => {
  const eid = el.dataset.e, kind = el.dataset.k === 'out' ? 'out' : 'in', P = HRF();
  if (ACCESS.me?.()?.emp !== eid) return toast(L('التسجيل من حساب الموظف نفسه بس', 'Only from the employee’s own account'));
  let G = null, photo = null;
  modal(kind === 'in' ? L('تسجيل حضور', 'Check in') : L('تسجيل انصراف', 'Check out'), `
    <div id="pGeo" class="alert">${L('جاري تحديد موقعك…', 'Getting your location…')}</div>
    <label class="f wide">${L('صورة منك في الموقع', 'A photo of you on site')}${P.photoReq ? ' *' : ''}<input type="file" name="ph" accept="image/*" capture="user"></label>
    <img id="pImg" style="display:none;max-width:100%;max-height:260px;border-radius:12px;margin-top:8px">
    <p class="note">${L('الوقت اللي هيتسجل', 'Time to be recorded')}: <b class="num" id="pT">${nowHM()}</b></p>`,
    `<button class="btn pri" data-ok disabled>${L('سجّل', 'Record')}</button>`, async f => {
      const ok = f.querySelector('[data-ok]'), box = f.querySelector('#pGeo');
      f.querySelector('[name=ph]').onchange = ev => { photo = ev.target.files[0] || null; const im = f.querySelector('#pImg'); if (photo) { im.src = URL.createObjectURL(photo); im.style.display = 'block'; } };
      const show = () => {
        if (G.err) box.innerHTML = `<b>${G.err === 'denied' && typeof onOwnDomain === 'function' && !onOwnDomain() ? L('تحديد الموقع ممنوع جوه نسخة النظام اللي على Claude (المتصفح مش بيسمح بيه هنا). هيشتغل لما النظام يترفع على الدومين بتاعكم. دلوقتي البصمة بتتسجل بالصورة والوقت ومتعلّمة «بدون موقع».', 'Location is blocked inside the Claude-hosted version; it works on your own domain.') : L(...GEO_ERR[G.err] || GEO_ERR.fail)}</b> <button class="btn sm" type="button" id="pRe">${L('حاول تاني', 'Retry')}</button>${P.geoMode === 'block' ? '' : `<br><span class="note">${L('تقدر تسجّل من غير موقع، والتسجيل هيتعلّم لشؤون العاملين يراجعوه.', 'You can record without a location; HR will review it.')}</span>`}`;
        else if (G.nosite) box.innerHTML = `${L('موقعك اتحدد', 'Location found')} (±${N(G.acc)} ${L('م', 'm')}) <span class="note">${L('— لسه مفيش مواقع متسجلة في الإعدادات', '— no sites set yet')}</span>`;
        else box.innerHTML = G.ok ? `<b>📍 ${L('إنت في', 'You are at')} ${esc(G.site)}</b> <span class="note">(${N(G.dist)} ${L('م', 'm')} · ±${N(G.acc)} ${L('م', 'm')})</span>` : `<b>⚠ ${L('إنت بعيد', 'You are')} ${N(G.dist)} ${L('متر عن', 'm from')} ${esc(G.site)}</b>${P.geoMode === 'block' ? `<br>${L('لازم تكون في الموقع عشان تسجّل.', 'You must be on site.')}` : `<br><span class="note">${L('التسجيل هيتعلّم «خارج الموقع» لشؤون العاملين.', 'It will be flagged as off-site.')}</span>`} <button class="btn sm" type="button" id="pRe">${L('حاول تاني', 'Retry')}</button>`;
        box.className = 'alert' + (G.ok ? '' : ' warn');
        ok.disabled = P.geoMode === 'block' && !G.ok;
        const re = f.querySelector('#pRe'); if (re) re.onclick = get;
      };
      const get = async () => { box.textContent = L('جاري تحديد موقعك…', 'Getting your location…'); ok.disabled = true; G = nearSite(await geoNow(), eid); show(); };
      ok.onclick = async () => {
        if (P.photoReq && !photo) return toast(L('صوّر نفسك الأول', 'Take a photo first'));
        if (P.geoMode === 'block' && !G?.ok) return toast(L('لازم تكون في الموقع', 'You must be on site'));
        ok.disabled = true; ok.textContent = L('جاري الحفظ…', 'Saving…');
        let pid = '';
        if (photo) { try { const a = await claude.use('assets'); if (a) pid = (await a.upload(await shrinkPhoto(photo))).id; } catch (e) { } if (!pid && P.photoReq) { ok.disabled = false; ok.textContent = L('سجّل', 'Record'); return toast(L('الصورة ما اترفعتش — جرّب تاني', 'Photo upload failed')); } }
        const d = TODAY, k = `${eid}|${ymOf(d)}`, cur = S.attm?.[k] || { emp: eid, ym: ymOf(d), days: {} }, { id: _i, by: _b, at: _a, ...keep } = cur, days = { ...(keep.days || {}) };
        const t = nowHM(), g = { ...(G || { err: 'na' }), at: new Date().toISOString() }; delete g.nosite;
        days[d] = { ...(days[d] || {}), [kind]: t, [kind + 'G']: g, ...(pid ? { [kind + 'P']: pid } : {}), src: 'gps' };
        if (await save('attm', k, { ...keep, emp: eid, ym: ymOf(d), days }, 'punch-' + kind)) { dlg().close(); toast(kind === 'in' ? L(`اتسجل حضورك ${t} ✓`, `Checked in ${t} ✓`) : L(`اتسجل انصرافك ${t} ✓`, `Checked out ${t} ✓`)); }
        else { ok.disabled = false; ok.textContent = L('سجّل', 'Record'); }
      };
      get();
    });
};
/* ---------- badges + review for HR / the manager ---------- */
function geoBadge(r, eid, d) {
  const one = (g, lab) => g ? `<span class="pill ${g.err || !g.ok ? 'warn' : 'ok'}">${lab} ${g.err ? L('بدون موقع', 'no location') : g.ok ? '📍' : L('خارج الموقع', 'off-site')}</span>` : '';
  return ` ${one(r.inG, L('حضور', 'in'))}${one(r.outG, L('انصراف', 'out'))} <button class="btn sm ghost" data-act="punchView" data-e="${esc(eid || '')}" data-d="${esc(d)}">${L('الموقع والصورة', 'Location & photo')}</button>`;
}
ACT.punchView = async el => {
  const eid = el.dataset.e, d = el.dataset.d, r = S.attm?.[`${eid}|${ymOf(d)}`]?.days?.[d]; if (!r) return;
  const part = async (k, lab) => {
    const g = r[k + 'G']; if (!r[k] && !g) return '';
    let img = ''; if (r[k + 'P'] && typeof attSrc === 'function') { try { const u = await attSrc({ id: r[k + 'P'] }); if (u) img = `<img src="${esc(u)}" style="max-width:100%;max-height:280px;border-radius:12px;margin-top:6px">`; } catch (e) { } }
    return `<div class="card"><h2>${lab} — <span class="num">${esc(r[k] || '')}</span></h2>
      ${g ? (g.err ? `<p class="bad">${L(...GEO_ERR[g.err] || GEO_ERR.fail)}</p>` : `<p>${g.ok ? '📍 ' : '⚠ '}${g.site ? `${esc(g.site)} · ${N(g.dist)} ${L('م', 'm')}` : L('مفيش موقع مسجل في الإعدادات', 'no site set')} · ${L('الدقة', 'accuracy')} ±${N(g.acc)} ${L('م', 'm')} — <a href="https://www.google.com/maps?q=${g.lat},${g.lng}" target="_blank" rel="noopener">${L('افتح على الخريطة', 'Open map')}</a></p>`) : ''}
      ${g?.at ? `<p class="note">${L('وقت الجهاز وقت التسجيل', 'Device time')}: ${esc((() => { try { return new Date(g.at).toLocaleString('en-GB', { hour12: false }).slice(0, 17); } catch (e) { return String(g.at); } })())}</p>` : ''}${img || (r[k + 'P'] ? '' : `<p class="note">${L('من غير صورة', 'No photo')}</p>`)}</div>`;
  };
  modal(`${esc(empName(eid))} — ${D(d)}`, (await part('in', L('الحضور', 'Check-in'))) + (await part('out', L('الانصراف', 'Check-out'))), '');
};
/* ---------- the direct manager's card on his page ---------- */
function teamCard(e) {
  const team = list('employees').filter(x => x.mgr === e.id && x.active !== false); if (!team.length) return '';
  const ids = new Set(team.map(x => x.id)), mine = myEmp() === e.id || (ACCESS.base || CAN).owner;
  const reqs = list('leaves').filter(l => ids.has(l.emp) && l.st === 'mgr').sort((a, b) => (a.from || '').localeCompare(b.from || ''));
  const done = list('leaves').filter(l => ids.has(l.emp) && l.mdec).sort((a, b) => String(b.mdec.at).localeCompare(String(a.mdec.at))).slice(0, 8);
  const today = team.map(x => ({ x, r: S.attm?.[`${x.id}|${ymOf(TODAY)}`]?.days?.[TODAY] || {} }));
  const LT = l => `${L(...LV_T[l.type] || ['', ''])}${l.place ? ` · 📍 ${esc(l.place)}` : ''}`;
  const when = l => D(l.from) + (l.type === 'perm' ? ` · ${N(l.hours)} ${L('ساعة', 'h')}` : l.to && l.to !== l.from ? ' → ' + D(l.to) : '');
  return `<div class="card"><h2>${L('فريقي', 'My team')} <span class="note">(${N(team.length)})</span>${reqs.length ? ` <span class="pill warn">${N(reqs.length)} ${L('طلب مستني موافقتك', 'awaiting you')}</span>` : ''}</h2>
    ${reqs.length ? table([{ h: L('الموظف', 'Employee') }, { h: L('الطلب', 'Request') }, { h: L('التاريخ', 'Date') }, { h: L('السبب', 'Reason') }, { h: '' }], reqs.map(l => `<tr>${td(`<b>${esc(empName(l.emp))}</b>`)}${td(LT(l))}${td(when(l))}${td(esc(l.note || ''))}${td(mine ? `<button class="btn sm pri" data-act="lvMgr" data-id="${esc(l.id)}" data-s="approved">${L('موافقة', 'Approve')}</button> <button class="btn sm ghost" data-act="lvMgr" data-id="${esc(l.id)}" data-s="rejected">${L('رفض', 'Reject')}</button>` : '')}</tr>`), '', 'stack') : `<p class="note">${L('مفيش طلبات مستنية موافقتك.', 'No requests waiting for you.')}</p>`}
    <h3 style="margin-top:14px">${L('حضور النهارده', 'Today')}</h3>${table([{ h: L('الموظف', 'Employee') }, { h: L('حضور', 'In') }, { h: L('انصراف', 'Out') }, { h: '' }], today.map(({ x, r }) => `<tr>${td(`<b>${esc(x.name)}</b>${x.job ? `<br><span class="note">${esc(x.job)}</span>` : ''}`)}${td(`<span class="num">${esc(r.in || '—')}</span>`)}${td(`<span class="num">${esc(r.out || '—')}</span>`)}${td(r.inG || r.outG ? geoBadge(r, x.id, TODAY) : '')}</tr>`), '', 'stack')}
    ${done.length ? `<h3 style="margin-top:14px">${L('آخر قراراتي', 'My recent decisions')}</h3>${table([{ h: L('الموظف', 'Employee') }, { h: L('الطلب', 'Request') }, { h: L('التاريخ', 'Date') }, { h: L('الحالة', 'Status') }], done.map(l => `<tr>${td(esc(empName(l.emp)))}${td(LT(l))}${td(when(l))}${td(lvPill(l))}</tr>`), '', 'stack')}` : ''}</div>`;
}
ACT.lvMgr = async el => {
  const l = get('leaves', el.dataset.id); if (!l || l.st !== 'mgr') return toast(L('الطلب ده اتاخد فيه قرار خلاص', 'Already decided'));
  const e = get('employees', l.emp), me = myEmp();
  if (!(ACCESS.base || CAN).owner && e?.mgr !== me) return toast(L('الموافقة للمدير المباشر بس', 'Direct manager only'));
  const s = el.dataset.s === 'approved' ? 'approved' : 'rejected', fin = HRF().lvFinal === 'mgr';
  const why = '';
  const { id, by: _b, at: _a, ...d } = l;
  const st = s === 'rejected' ? 'rejected' : fin ? 'approved' : 'pending';
  if (await save('leaves', id, { ...d, st, mdec: { emp: me || '', by: ME.id || '', at: new Date().toISOString(), s, ...(why ? { why } : {}) } }, 'leave-mgr-' + s))
    toast(s === 'rejected' ? L('اترفض', 'Rejected') : fin ? L('اتعتمد ✓', 'Approved ✓') : L('وافقت ✓ — راح لشؤون العاملين للاعتماد النهائي', 'Approved ✓ — sent to HR'));
};
/* ---------- settings: approval flow + attendance sites ---------- */
(function () {
  const base = VIEWS.hr.set;
  VIEWS.hr.set = function () {
    const P = HRF(), can = isHR() && CAN.write;
    return base.call(this) + `<div class="card"><h2>${L('اعتماد الإجازات والمأموريات', 'Leave & mission approval')}</h2><form id="hrFlow"><div class="fg">
      ${fld('lvFinal', L('بعد موافقة المدير المباشر', 'After the direct manager approves'), opt([['hr', L('تروح لشؤون العاملين للاعتماد النهائي', 'HR gives the final approval')], ['mgr', L('موافقة المدير المباشر نهائية', 'The manager’s approval is final')]], P.lvFinal), 'select')}
      ${fld('geoMode', L('لو الموظف الخارجي سجّل وهو بعيد عن الموقع', 'If a field employee records away from the site'), opt([['flag', L('يتسجل ويتعلّم «خارج الموقع» للمراجعة', 'Record it and flag it')], ['block', L('ما يتسجلش', 'Refuse it')]], P.geoMode), 'select')}
      ${fld('photoReq', L('صورة الموظف وقت التسجيل', 'Photo when recording'), opt([['1', L('إجبارية', 'Required')], ['', L('اختيارية', 'Optional')]], P.photoReq ? '1' : ''), 'select')}</div>
      <div class="bar"><span class="grow"></span><button class="btn pri" type="button" data-act="hrFlowSave" ${can ? '' : 'disabled'}>${L('حفظ', 'Save')}</button></div></form>
      <p class="note">${L('حدد لكل موظف «المدير المباشر» من شاشة الموظف. الموظف اللي ملوش مدير مباشر طلباته بتروح لشؤون العاملين على طول. شؤون العاملين تقدر تعتمد أو ترفض أي طلب في أي مرحلة.', 'Set each employee’s direct manager from his card.')}</p></div>
      <div class="card"><h2>${L('مواقع الحضور (للموظفين الخارجيين)', 'Attendance sites (field staff)')}</h2>
      <div class="bar"><span class="grow"></span><button class="btn" data-act="siteEdit" ${can ? '' : 'disabled'}>${L('+ موقع', '+ Site')}</button></div>
      ${(P.sites || []).length ? table([{ h: L('الموقع', 'Site') }, { h: L('الإحداثيات', 'Coordinates') }, { h: L('نطاق السماح (متر)', 'Radius (m)'), n: 1 }, { h: '' }], P.sites.map(s => `<tr>${td(`<b>${esc(s.n)}</b>`)}${td(`<a class="num" href="https://www.google.com/maps?q=${s.lat},${s.lng}" target="_blank" rel="noopener">${esc(s.lat)}, ${esc(s.lng)}</a>`)}${td(N(s.r || 150), 1)}${td(`<button class="btn sm ghost" data-act="siteEdit" data-id="${esc(s.id)}" ${can ? '' : 'disabled'}>${L('تعديل', 'Edit')}</button> <button class="btn sm ghost" data-act="siteDel" data-id="${esc(s.id)}" ${can ? '' : 'disabled'}>${L('حذف', 'Delete')}</button>`)}</tr>`), '', 'stack') : empty(L('ضيف المشروعات والمواقع اللي الموظفين بيسجلوا منها. أسهل طريقة: روح الموقع بالموبايل ودوس «استخدم موقعي الحالي»، أو الصق لينك جوجل ماب.', 'Add the sites people record from.'))}
      <p class="note">${L('الموظف بيتحسب «في الموقع» لو كان جوه النطاق من أقرب موقع ليه. اختار «من الموبايل في الموقع» في كارت الموظف عشان يظهرله زرار التسجيل في «صفحتي».', 'Set “Phone on site” on the employee to show the button in his page.')}</p></div>`;
  };
})();
const hrSetSave = async patch => { const cur = S.settings?.hr; const { id: _i, by: _b, at: _a, ...keep } = cur || {}; return save('settings', 'hr', { ...HR0, ...keep, ...patch }, 'hr-policy'); };
ACT.hrFlowSave = async () => { const o = readForm(document.getElementById('hrFlow')); if (await hrSetSave({ lvFinal: o.lvFinal || 'hr', geoMode: o.geoMode || 'flag', photoReq: !!o.photoReq })) toast(L('اتحفظ ✓', 'Saved ✓')); };
const parseLL = t => { const s = String(t || ''); const m = s.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/[?&](?:q|ll|query|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/) || s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/(-?\d{1,2}\.\d{3,})\s*[, ]\s*(-?\d{1,3}\.\d{3,})/); return m ? { lat: +m[1], lng: +m[2] } : null; };
ACT.siteEdit = el => {
  const P = HRF(), s0 = (P.sites || []).find(s => s.id === el.dataset.id), s = s0 || { r: 150 };
  modal(s0 ? L('تعديل موقع', 'Edit site') : L('موقع حضور جديد', 'New attendance site'), `<div class="fg">
    ${fld('n', L('اسم الموقع / المشروع', 'Site / project'), s.n || '', 'text', 'req')}${fld('r', L('نطاق السماح (متر)', 'Radius (m)'), s.r || 150, 'number')}
    ${fld('ll', L('لينك جوجل ماب أو الإحداثيات (lat, lng)', 'Google Maps link or lat, lng'), s.lat ? `${s.lat}, ${s.lng}` : '', 'text', 'wide')}</div>
    <div class="bar"><button class="btn" type="button" id="sHere">📍 ${L('استخدم موقعي الحالي', 'Use my current location')}</button><span class="note" id="sMsg"></span></div>`,
    `<button class="btn pri" data-ok>${L('حفظ', 'Save')}</button>`, f => {
      f.querySelector('#sHere').onclick = async () => { const m = f.querySelector('#sMsg'); m.textContent = L('جاري التحديد…', 'Locating…'); const g = await geoNow(); if (g.err) { m.textContent = L(...GEO_ERR[g.err] || GEO_ERR.fail); return; } f.querySelector('[name=ll]').value = `${g.lat}, ${g.lng}`; m.textContent = `±${N(g.acc)} ${L('م', 'm')}`; };
      f.querySelector('[data-ok]').onclick = async () => {
        const o = readForm(f), ll = parseLL(o.ll); if (!String(o.n || '').trim()) return toast(L('اكتب اسم الموقع', 'Enter the name'));
        if (!ll) return toast(L('الإحداثيات مش واضحة — الصق لينك جوجل ماب فيه @خط العرض,خط الطول أو اكتبهم كده: 30.0444, 31.2357', 'Coordinates not recognised'));
        const it = { id: s0?.id || uid('st'), n: o.n.trim(), lat: ll.lat, lng: ll.lng, r: +o.r || 150 };
        const sites = s0 ? P.sites.map(x => x.id === s0.id ? it : x) : [...(P.sites || []), it];
        if (await hrSetSave({ sites })) { dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓')); }
      };
    });
};
ACT.siteDel = async el => { const P = HRF(); if (!(await askYesNo(L('تحذف الموقع ده؟', 'Delete this site?')))) return; if (await hrSetSave({ sites: (P.sites || []).filter(s => s.id !== el.dataset.id) })) toast(L('اتحذف', 'Deleted')); };
