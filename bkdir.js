'use strict';
/* ================= Local edition: choose the folder backups are saved in =================
   Uses the browser's folder access (Chrome / Edge). Once a folder is chosen, every backup file (manual or automatic)
   is written straight into it; if the browser asks for permission again, the file goes to Downloads until you re-allow. */
(function () {
  if (!window.LOCAL || !window.showDirectoryPicker) return;
  const IDB = () => new Promise((ok, no) => { const r = indexedDB.open('crown-bkdir', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const getH = async () => { const d = await IDB(); return new Promise(ok => { const q = d.transaction('h').objectStore('h').get('dir'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); };
  const setH = async h => { const d = await IDB(); return new Promise(ok => { const t = d.transaction('h', 'readwrite'); h ? t.objectStore('h').put(h, 'dir') : t.objectStore('h').delete('dir'); t.oncomplete = () => ok(); }); };
  let H = null, perm = 'none';
  const refresh = async () => { H = await getH(); perm = H ? await H.queryPermission({ mode: 'readwrite' }) : 'none'; };
  refresh();
  const use0 = window.claude.use;
  window.claude.use = async k => {
    const s = await use0(k); if (k !== 'downloads' || !s) return s;
    return { ...s, async save(o) {
      if (!/backup/i.test(o.filename || '')) return s.save(o);
      try {
        await refresh();
        if (H && perm === 'granted') {
          const fh = await H.getFileHandle(o.filename, { create: true }), w = await fh.createWritable();
          await w.write(o.data instanceof Blob ? o.data : new Blob([o.data], { type: 'application/json' })); await w.close();
          toast(L(`النسخة اتحفظت في فولدر «${H.name}» ✓`, `Backup saved in «${H.name}» ✓`)); return;
        }
        if (H) toast(L(`المتصفح محتاج إذن تاني للفولدر «${H.name}» — النسخة نزلت في التنزيلات. افتح «النسخ الاحتياطي» واضغط «إعادة السماح».`, 'Folder permission needed again — saved to Downloads.'), 'warn');
      } catch (e) { console.error(e); toast(L('ماقدرتش أكتب في الفولدر — النسخة نزلت في التنزيلات', 'Could not write to the folder — saved to Downloads'), 'warn'); }
      return s.save(o);
    } };
  };
  ACT.bkDirPick = async () => {
    try { const h = await window.showDirectoryPicker({ id: 'crown-backup', mode: 'readwrite' }); if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') return toast(L('لازم توافق على الإذن', 'Permission is needed')); await setH(h); await refresh(); toast(L(`النسخ الاحتياطية هتتحفظ في «${h.name}» ✓`, `Backups will be saved in «${h.name}» ✓`)); render(); }
    catch (e) { if (e?.name !== 'AbortError') toast(L('المتصفح ده مش بيدعم اختيار فولدر — استخدم Chrome أو Edge', 'This browser cannot pick a folder — use Chrome or Edge')); }
  };
  ACT.bkDirAllow = async () => { await refresh(); if (!H) return; const p = await H.requestPermission({ mode: 'readwrite' }); await refresh(); toast(p === 'granted' ? L('تمام ✓', 'Done ✓') : L('الإذن مااتقبلش', 'Permission refused')); render(); };
  ACT.bkDirReset = async () => { await setH(null); await refresh(); toast(L('رجعت للتنزيلات (Downloads)', 'Back to Downloads')); render(); };
  ACT.bkDirTest = async () => { const dl = await claude.use('downloads'); await dl.save({ filename: `crown-erp-backup-test-${TODAY}.json`, data: JSON.stringify({ _meta: { test: true, at: new Date().toISOString() } }) }); };
  const card = () => `<div class="card"><h2>${L('مكان حفظ النسخ الاحتياطية', 'Backup folder')}</h2>
    <p class="sub">${H ? `${L('النسخ بتتحفظ في فولدر', 'Saving to folder')} <b>«${esc(H.name)}»</b> ${perm === 'granted' ? `<span class="pill ok">${L('شغّال', 'Active')}</span>` : `<span class="pill warn">${L('محتاج إذن تاني', 'Needs permission')}</span>`}` : L('النسخ بتنزل دلوقتي في فولدر التنزيلات (Downloads).', 'Backups currently go to Downloads.')}</p>
    <div class="bar" style="flex-wrap:wrap;gap:8px"><button class="btn pri" data-act="bkDirPick">${H ? L('غيّر الفولدر', 'Change folder') : L('اختار فولدر', 'Choose folder')}</button>${H && perm !== 'granted' ? `<button class="btn" data-act="bkDirAllow">${L('إعادة السماح', 'Allow again')}</button>` : ''}${H ? `<button class="btn ghost" data-act="bkDirTest">${L('جرّب', 'Test')}</button><button class="btn ghost" data-act="bkDirReset">${L('رجوع للتنزيلات', 'Back to Downloads')}</button>` : ''}</div>
    <p class="note">${L('نصيحة: اختار فولدر جوه OneDrive أو Google Drive عشان النسخة تتشال كمان على السحابة. المتصفح ممكن يطلب الإذن تاني بعد ما تقفله وتفتحه — لو ظهر «محتاج إذن تاني» اضغط «إعادة السماح» واختار «السماح في كل زيارة» لو ظهرت.', 'Tip: pick a folder inside OneDrive / Google Drive for a cloud copy.')}</p></div>`;
  if (VIEWS.backup) { const r0 = VIEWS.backup.render.bind(VIEWS.backup); VIEWS.backup.render = function () { refresh().then(() => {}); return card() + r0(); }; }
})();
