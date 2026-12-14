'use strict';
/* ================= Load a full backup file (from the on-device copy or another online copy) into this database =================
   Records keep their own status, serials, approvals and who created them; nothing is re-approved or renumbered. */
const XFER_SKIP = ['members', 'audit', 'imports', 'visitors'];
ACT.restoreBackup = () => {
  if (!(ACCESS.base || CAN).owner) return toast(L('رفع نسخة كاملة للمالك (المدير المالي) بس', 'Owner only'));
  if (window.LOCAL) return toast(L('في النسخة اللي على الجهاز استخدم «أدوات النسخة التجريبية»', 'Use the device tools here'));
  let data = null;
  modal(L('رفع نسخة احتياطية كاملة على النظام ده', 'Load a full backup into this system'), `<p class="sub">${L('اختار ملف النسخة الاحتياطية (crown-erp-backup-….json) اللي نزّلته من النسخة اللي على الجهاز أو من نسخة أونلاين تانية. كل السجلات هتتضاف هنا بنفس حالتها وأرقامها واعتماداتها. المستخدمين والصلاحيات وسجل التدقيق مش بيتنقلوا — بتضيفهم هنا من «المستخدمون والصلاحيات».', 'Choose the backup file. Records keep their status, numbers and approvals. Users and the audit trail are not copied.')}</p>
    <div class="fg"><label class="f wide">${L('ملف النسخة', 'Backup file')}<input type="file" name="file" accept=".json,.crownbak,application/json"></label><label class="f wide">${L('كلمة سر النسخة (للنسخة المشفّرة اللي بتوصل على الإيميل .crownbak)', 'Backup password (for encrypted .crownbak files)')}<input type="password" name="bkpw" autocomplete="off" dir="ltr"></label></div><div id="rbPrev"></div>
    ${fld('confirm', L('اكتب كلمة: ارفع', 'Type: ارفع'), '')}<div class="track" style="margin-top:10px"><i id="rbPg" style="width:0%"></i></div>`,
    `<button class="btn pri" data-ok disabled>${L('رفع البيانات', 'Load data')}</button>`, f => {
      const ok = f.querySelector('[data-ok]');
      f.querySelector('[name=file]').onchange = async ev => {
        const file = ev.target.files[0]; if (!file) return;
        try { data = await bkReadFile(file, f.querySelector('[name=bkpw]')?.value || ''); } catch (e) { data = null; f.querySelector('#rbPrev').innerHTML = `<div class="alert">${e.message === 'need-pass' ? L('النسخة دي مشفّرة — اكتب كلمة السر فوق واختار الملف تاني', 'Encrypted — type the password and choose the file again') : e.message === 'bad-pass' ? L('كلمة السر غلط (أو الملف متلخبط) — اكتبها تاني واختار الملف تاني', 'Wrong password') : L('الملف ده مش نسخة احتياطية صالحة', 'Not a valid backup file')}</div>`; ev.target.value = ''; return; }
        const cols = Object.keys(data).filter(c => COLS.includes(c) && !XFER_SKIP.includes(c) && data[c] && typeof data[c] === 'object');
        const rows = cols.map(c => [c, Object.keys(data[c]).length]).filter(r => r[1]);
        const clash = sum(cols, c => Object.keys(data[c]).filter(id => S[c]?.[id]).length), here = sum(COLS.filter(c => !XFER_SKIP.includes(c)), c => Object.keys(S[c] || {}).length);
        f.querySelector('#rbPrev').innerHTML = `${table([{ h: L('الجدول', 'Table') }, { h: L('السجلات', 'Records'), n: 1 }], rows.map(([c, n]) => `<tr>${td(esc(c))}${td(N(n), 1)}</tr>`), `<tr>${td(`<b>${L('الإجمالي', 'Total')}</b>`)}${td(`<b>${N(sum(rows, r => r[1]))}</b>`, 1)}</tr>`, 'stack')}
          ${here ? `<div class="alert">${L(`النظام ده فيه ${N(here)} سجل بالفعل${clash ? ` و${N(clash)} منهم بنفس أرقام سجلات في الملف وهيتكتب فوقها` : ''}. الأفضل ترفع على نسخة فاضية.`, `This system already has ${here} records.`)}</div>` : `<p class="note">${L('النظام فاضي — جاهز للرفع.', 'The system is empty — ready.')}</p>`}`;
        ok.disabled = !rows.length;
      };
      ok.onclick = async () => {
        if (!data) return; if ($n(f, 'confirm').value.trim() !== 'ارفع') return toast(L('اكتب الكلمة كما هي', 'Type the word exactly'));
        if (typeof isLocked === 'function' && isLocked()) return toast(L('النظام مقفول للصيانة', 'The system is locked'));
        const ops = []; Object.keys(data).filter(c => COLS.includes(c) && !XFER_SKIP.includes(c)).forEach(c => Object.entries(data[c] || {}).forEach(([id, d]) => { if (d && typeof d === 'object') { const { id: _x, ...rec } = d; ops.push({ c, id, rec }); } }));
        ok.disabled = true; const batch = 'rb' + Date.now().toString(36), done = [], failed = []; let n = 0;
        const queue = [...ops], pg = f.querySelector('#rbPg');
        await Promise.all(Array.from({ length: 10 }, async () => {
          while (queue.length) {
            const o = queue.shift(), rec = Object.fromEntries(Object.entries(o.rec).filter(([, v]) => v !== undefined));
            for (let t = 0; t < 6; t++) {
              try { await db.collection(o.c).doc(o.id).set(rec); (S[o.c] = S[o.c] || {})[o.id] = rec; done.push({ c: o.c, id: o.id }); break; }
              catch (e) { if ((e?.code === 'resource_exhausted' || e?.code === 'unavailable') && t < 5) { await new Promise(r => setTimeout(r, 700 * (t + 1))); continue; } failed.push(o); break; }
            }
            if (++n % 25 === 0 && pg) pg.style.width = Math.round(n / ops.length * 100) + '%';
          }
        }));
        try { await db.collection('imports').doc('i' + batch).set({ at: new Date().toISOString(), by: ME.id || '', type: 'restore', file: f.querySelector('[name=file]').files[0]?.name || 'backup.json', sheet: '', count: done.length, failed: failed.length, ids: done }); } catch (e) { }
        log('restore', 'all', batch, { s: `${done.length}` }); schedule();
        dlg().close(); toast(L(`اترفع ${N(done.length)} سجل ✓${failed.length ? ` — ${N(failed.length)} ما اترفعوش، جرّب تاني` : ''}`, `${done.length} records loaded`)); render();
      };
    });
};
