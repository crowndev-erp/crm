/* Automatic backup every N hours (default 48).
   A browser page can only work while it is open, so the backup is taken the first time an owner
   (or anyone with backup permission) opens the system after the period has passed, and re-checked every hour while it stays open.
   - Online (Claude): the full data is saved as a JSON file in the artifact's file store; the last 5 are kept.
   - Local edition: a copy inside the computer's browser storage + a JSON file downloaded to the Downloads folder.
*/
(function () {
  const KEEP = 5;
  const cfg = () => get('settings', 'autobk') || {};
  const hours = () => +cfg().every || 48;
  const mayRun = () => !!(CAN.owner || (window.ACCESS && ACCESS.on && ACCESS.on() && ACCESS.lvl('backup') > 0));
  const dumpAll = () => { const out = { _meta: { at: new Date().toISOString(), by: ME.id || '', app: 'crown-erp', auto: true } }; COLS.forEach(c => (out[c] = S[c])); return JSON.stringify(out); };
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  let busy = false;

  async function take(manual) {
    if (busy) return; busy = true;
    try {
      const json = dumpAll(), size = json.length, at = new Date().toISOString(), c = cfg(), list = [...(c.list || [])];
      if (window.LOCAL) {
        try { await LOCAL.snapshot('auto', 'نسخة تلقائية'); } catch (e) {}
        const dl = await claude.use('downloads');
        if (dl) try { await dl.save({ filename: `crown-erp-auto-backup-${stamp()}.json`, data: json }); } catch (e) {}
        list.unshift({ at, size, where: 'local' });
      } else {
        const as = await claude.use('assets');
        if (!as) { if (manual) toast(L('حفظ الملفات مش متاح هنا', 'File storage is not available here')); return; }
        const r = await as.upload(new Blob([json], { type: 'application/json' }));
        list.unshift({ at, size, id: r.id, url: r.url });
        for (const old of list.slice(KEEP)) if (old.id) try { await as.delete(old.id); } catch (e) {}
      }
      await save('settings', 'autobk', { ...c, last: at, lastBy: ME.id || '', list: list.slice(0, KEEP) }, 'auto-backup');
      log('backup', 'all', at.slice(0, 10), { auto: !manual });
      if (manual) toast(L('اتعملت نسخة احتياطية ✓', 'Backup taken ✓'));
    } catch (e) { if (manual) toast(L('النسخة الاحتياطية ماتمتش: ', 'Backup failed: ') + (e.message || e)); }
    finally { busy = false; }
  }
  window.AUTOBK = { take, cfg };

  function due() { const l = cfg().last; return !l || (Date.now() - new Date(l).getTime()) / 36e5 >= hours(); }
  function check() { if (cfg().off || !mayRun() || !ME.id && !window.LOCAL) return; if (due()) take(false); }
  let tries = 0;
  const boot = setInterval(() => {
    if (++tries > 120) return clearInterval(boot);
    if (!LOADED.has('settings') || !LOADED.has('txns')) return;
    clearInterval(boot); setTimeout(check, 15000); setInterval(check, 36e5);
  }, 1000);

  ACT.autoBkNow = () => take(true);
  ACT.autoBkSet = () => { const f = dlg().querySelector('#mf'); const o = readForm(f);
    save('settings', 'autobk', { ...cfg(), every: Math.max(6, +o.every || 48), off: !o.on }, 'auto-backup-settings').then(() => { dlg().close(); toast(L('اتحفظ ✓', 'Saved ✓')); render(); }); };
  ACT.autoBkEdit = () => { const c = cfg();
    modal(L('النسخ الاحتياطي التلقائي', 'Automatic backup'), `<div class="fg">
      <label class="f wide" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="on" ${c.off ? '' : 'checked'}> ${L('شغّال', 'On')}</label>
      ${fld('every', L('كل كام ساعة', 'Every (hours)'), c.every || 48, 'number')}</div>`, `<button class="btn pri" data-act="autoBkSet">${L('حفظ', 'Save')}</button>`); };

  VIEWS.backup = { render() {
    const c = cfg(), list = c.list || [], next = c.last ? new Date(new Date(c.last).getTime() + hours() * 36e5) : null;
    const where = window.LOCAL ? L('نسخة جوه المتصفح على الجهاز ده + ملف بيتنزل في فولدر التنزيلات (Downloads)', 'A copy in this browser + a file in Downloads') : L('ملف JSON محفوظ مع النظام (آخر 5 نسخ)', 'A JSON file stored with the system (last 5)');
    return `<div class="card"><h2>${L('النسخ الاحتياطي التلقائي', 'Automatic backup')}</h2>
      <p>${c.off ? `<span class="pill bad">${L('متوقف', 'Off')}</span>` : `<span class="pill ok">${L('شغّال', 'On')}</span>`} ${L('كل', 'Every')} <b>${N(hours())}</b> ${L('ساعة', 'hours')} · ${where}</p>
      <p>${L('آخر نسخة', 'Last backup')}: <b>${c.last ? fmtT(c.last) : L('لسه', 'none yet')}</b>${c.lastBy ? ` · ${esc(uname(c.lastBy))}` : ''}${next && !c.off ? ` · ${L('الجاية', 'next')}: <b>${fmtT(next.toISOString())}</b>` : ''}</p>
      <p class="note">${L('النسخة بتتعمل أول ما المالك أو حد عنده صلاحية «النسخ الاحتياطي» يفتح النظام بعد ما المدة تعدي، وبتتراجع كل ساعة طول ما النظام مفتوح. لو محدش فتح النظام النسخة بتستنى لحد أول فتحة.', 'Taken the first time an owner or a user with backup permission opens the system after the period, re-checked hourly while open.')}</p>
      <div class="bar"><button class="btn pri" data-act="autoBkNow">${L('خد نسخة دلوقتي', 'Back up now')}</button> <button class="btn" data-act="autoBkEdit">${L('الإعدادات', 'Settings')}</button> <button class="btn ghost" data-act="backup">${L('تنزيل نسخة على الجهاز', 'Download a copy')}</button></div></div>
      <div class="card"><h2>${L('النسخ المحفوظة', 'Saved backups')}</h2>${list.length ? table([{ h: L('الوقت', 'Time') }, { h: L('الحجم', 'Size') }, { h: L('مكانها', 'Where') }, { h: '' }],
        list.map(x => `<tr>${td(fmtT(x.at))}${td(N(Math.round(x.size / 1024)) + ' KB')}${td(x.where === 'local' ? L('الجهاز + التنزيلات', 'This device + Downloads') : L('ملفات النظام', 'System files'))}${td(x.id ? `<a class="btn sm" href="/_blob/${esc(x.id)}" target="_blank" rel="noopener" download="crown-erp-backup-${esc(x.at.slice(0, 10))}.json">${L('تنزيل', 'Download')}</a>` : '')}</tr>`)) : empty(L('لسه مفيش نسخ', 'No backups yet'))}
      <p class="note">${L('للاسترجاع: «سجل التدقيق» ← «استرجاع نسخة» واختار الملف.', 'To restore: Audit trail → Restore, then pick the file.')}</p></div>`;
  } };
})();
