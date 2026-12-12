'use strict';
/* ================= Start fresh with the prepared data (owner only, online) =================
   1) full backup first: online copy (assets) + downloaded file — stops if neither works
   2) deletes every business record (users, permissions, settings and the audit trail stay)
   3) loads the prepared start-fresh file picked from the owner's device, exactly as prepared and checked */
const FRESH_KEEP = ['settings', 'audit', 'members', 'msgs', 'seclog', 'visitors'];
ACT.startFresh = async () => {
  if (!CAN.owner) return toast(L('ده للمالك بس', 'Owner only'));
  if (window.LOCAL) return toast(L('ده للنسخة الأونلاين', 'Online edition only'));
  const pick = document.createElement('input'); pick.type = 'file'; pick.accept = '.json,application/json';
  const file = await new Promise(r => { pick.onchange = () => r(pick.files[0]); pick.click(); }); if (!file) return;
  let data; try { data = JSON.parse(await file.text()); } catch (e) { return toast(L('الملف ده مش ملف بيانات صالح', 'Not a valid data file'), 'bad'); }
  const cols = COLS.filter(c => !FRESH_KEEP.includes(c)), here = sum(cols, c => Object.keys(S[c] || {}).length), nw = Object.entries(data).filter(([c]) => COLS.includes(c));
  const txs = Object.values(data.txns || {}), net = sum(txs, t => (t.dir === 'in' ? 1 : -1) * (+t.amount || 0));
  modal(L('بداية جديدة بالبيانات المجهزة', 'Start fresh with the prepared data'), `<p class="sub">${L('هيحصل بالترتيب: (1) نسخة احتياطية كاملة من البيانات الحالية — أونلاين + ملف بيتنزل عندك، (2) مسح كل البيانات الحالية (المستخدمين والصلاحيات والإعدادات وسجل التدقيق بيفضلوا)، (3) رفع البيانات المجهزة.', 'Backup, wipe, then load.')}</p>
    ${table([{ h: '' }, { h: L('السجلات', 'Records'), n: 1 }], [`<tr>${td(L('هيتمسح دلوقتي', 'Will be deleted'))}${td(`<b class="bad">${N(here)}</b>`, 1)}</tr>`, ...nw.map(([c, m]) => `<tr>${td(L('هيترفع: ', 'Load: ') + esc(c))}${td(N(Object.keys(m).length), 1)}</tr>`), `<tr>${td(L('صافي السندات التاريخية', 'Net of historic vouchers'))}${td(N(net), 1)}</tr>`], '', 'stack')}
    ${fld('confirm', L('اكتب: ابدأ من جديد', 'Type: ابدأ من جديد'), '')}<div class="track" style="margin-top:10px"><i id="sfPg" style="width:0%"></i></div><p class="note" id="sfSt"></p>`,
    `<button class="btn pri" data-ok>${L('ابدأ', 'Start')}</button>`, f => f.querySelector('[data-ok]').onclick = async e => {
      if ($n(f, 'confirm').value.trim() !== 'ابدأ من جديد') return toast(L('اكتب الكلمة كما هي', 'Type the phrase exactly'));
      const st = m => { f.querySelector('#sfSt').textContent = m; }, pg = v => { f.querySelector('#sfPg').style.width = Math.round(v * 100) + '%'; };
      e.target.disabled = true;
      // 1) backup
      st(L('بناخد نسخة احتياطية…', 'Backing up…')); let ok1 = false, ok2 = false;
      try { if (window.AUTOBK?.take) { await AUTOBK.take(true); ok1 = true; } } catch (x) {}
      try { const dl = await claude.use('downloads'); if (dl) { const out = {}; COLS.forEach(c => (out[c] = S[c])); await dl.save({ filename: `crown-erp-backup-before-fresh-${TODAY}.json`, data: JSON.stringify(out) }); ok2 = true; } } catch (x) {}
      if (!ok1 && !ok2) { e.target.disabled = false; return st(L('النسخة الاحتياطية ماتعملتش — وقفت ومامسحتش حاجة.', 'Backup failed — nothing was deleted.')); }
      S.__bulk = 1; let n = 0; const fail = [];
      const run = async (jobs, fn, w = 10) => { const q = [...jobs]; await Promise.all(Array.from({ length: w }, async () => { while (q.length) { const j = q.shift(); for (let t = 0; t < 6; t++) { try { await fn(j); break; } catch (x) { if ((x?.code === 'resource_exhausted' || x?.code === 'unavailable') && t < 5) { await new Promise(r => setTimeout(r, 700 * (t + 1))); continue; } fail.push(j); break; } } n++; if (n % 25 === 0) pg(n / total); } })); };
      const del = []; cols.forEach(c => Object.keys(S[c] || {}).forEach(id => del.push([c, id])));
      const put = []; nw.forEach(([c, m]) => Object.entries(m).forEach(([id, d]) => put.push([c, id, d])));
      const total = del.length + put.length;
      try {
        // 2) wipe
        st(L(`بنمسح ${N(del.length)} سجل…`, `Deleting ${del.length}…`));
        await run(del, async ([c, id]) => { await db.collection(c).doc(id).delete(); const m = { ...S[c] }; delete m[id]; S[c] = m; });
        // 3) load
        st(L(`بنرفع ${N(put.length)} سجل…`, `Loading ${put.length}…`));
        const at = new Date().toISOString();
        await run(put, async ([c, id, d]) => { const rec = { ...d, by: ME.id || '', at }; await db.collection(c).doc(id).set(rec); (S[c] = S[c] || {})[id] = rec; });
        try { await db.collection('imports').doc('isf' + Date.now().toString(36)).set({ at, by: ME.id || '', type: 'start-fresh', file: file.name, sheet: '', count: put.length, failed: fail.length, ids: [] }); } catch (x) {}
        log('start-fresh', 'all', TODAY, { s: `${del.length} → ${put.length}` });
      } finally { delete S.__bulk; }
      pg(1); st(fail.length ? L(`خلص مع ${fail.length} سجل ماكتملش — دوس «ابدأ» تاني بعد شوية`, `${fail.length} failed`) : L('خلص ✓ — البيانات الجديدة جاهزة', 'Done ✓'));
      schedule(); if (!fail.length) setTimeout(() => { dlg().close(); render(); }, 1500); else e.target.disabled = false;
    });
};
if (VIEWS.backup) { const _r = VIEWS.backup.render.bind(VIEWS.backup); VIEWS.backup.render = function () { return _r() + (CAN.owner && !window.LOCAL ? `<div class="card"><h2>${L('بداية جديدة بالبيانات المجهزة', 'Start fresh')}</h2><p class="sub">${L('بياخد نسخة احتياطية الأول، وبعدين يمسح البيانات الحالية ويرفع ملف البيانات المجهزة (Crown-Start-Fresh.json) اللي تختاره من جهازك.', 'Backs up, wipes, then loads the prepared file you pick.')}</p><button class="btn pri" data-act="startFresh">${L('بداية جديدة', 'Start fresh')}</button></div>` : ''); }; }
