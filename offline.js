'use strict';
/* ================= OFFLINE: local copy on this device + queued saves that sync when the internet returns ================= */
(function () {
  if (window.LOCAL || window.DOMAIN) return; // the desktop and domain editions have their own storage
  const DBN = 'crown-erp-offline';
  let idb = null, queue = [], lastSync = null, down = !navigator.onLine, flushing = false, dirty = false;
  const open = () => new Promise(res => { try { const r = indexedDB.open(DBN, 1); r.onupgradeneeded = () => { r.result.createObjectStore('cache'); r.result.createObjectStore('outbox', { keyPath: 'k' }); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); } });
  const tx = (st, mode, fn) => new Promise(res => { if (!idb) return res(null); try { const t = idb.transaction(st, mode), s = t.objectStore(st); const out = fn(s); t.oncomplete = () => res(out?.result ?? true); t.onerror = () => res(null); } catch (e) { res(null); } });
  const netErr = e => !navigator.onLine || ['unavailable', 'deadline_exceeded', 'timeout', 'network', 'aborted'].includes(e?.code) || /network|fetch|timeout/i.test(e?.message || '');
  const withT = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), ms))]);
  const applyLocal = op => { dirty = true; const m = { ...(S[op.c] || {}) }; if (op.del) delete m[op.id]; else m[op.id] = op.rec; S[op.c] = m; };
  const putQ = op => { queue.push(op); tx('outbox', 'readwrite', s => s.put(op)); paintSave(); schedule(); };
  const dropQ = op => { queue = queue.filter(x => x.k !== op.k); tx('outbox', 'readwrite', s => s.delete(op.k)); };

  window.SYNC = {
    busy: () => queue.length > 0 || SAVE.n > 0,
    pending: () => queue.length,
    view() {
      if (queue.length) return ['pending', down ? L(`بدون إنترنت — ${queue.length} تعديل محفوظ على الجهاز`, `Offline — ${queue.length} changes kept on this device`) : L(`جاري رفع ${queue.length} تعديل…`, `Uploading ${queue.length} changes…`)];
      if (down) return ['err', L('بدون إنترنت — شغال من نسخة الجهاز', 'Offline — working from this device')];
      if (SAVE.n) return ['saving', L('جاري الحفظ…', 'Saving…')];
      if (SAVE.err) return ['err', L('لم يتم الحفظ', 'Not saved')];
      return ['ok', SAVE.at ? `${L('تم الحفظ', 'Saved')} ${hhmm(SAVE.at)}` : L('محفوظ أونلاين', 'Saved online')];
    },
    detail: () => L('كل تعديل بيتحفظ أونلاين فوراً. لو النت فصل، التعديلات بتتحفظ على الجهاز وبتترفع لوحدها أول ما يرجع.', 'Changes save online at once. If the internet drops they are kept on this device and upload automatically when it returns.') + (lastSync ? ` · ${L('آخر مزامنة', 'Last sync')} ${hhmm(lastSync)}` : ''),
    overlay(c) { dirty = true; queue.filter(op => op.c === c).forEach(applyLocal); },
    async flush() {
      if (flushing || !queue.length || !db || !navigator.onLine) return; flushing = true;
      for (const op of [...queue]) {
        try { const ref = db.collection(op.c).doc(op.id); await withT(op.del ? ref.delete() : ref.set(op.rec), 15000); dropQ(op); }
        catch (e) { if (netErr(e)) { down = true; break; } dropQ(op); toast(L('تعديل محفوظ على الجهاز اترفض عند الرفع (صلاحيات)', 'A change saved offline was refused on upload (access)')); }
      }
      if (!queue.length) { down = false; lastSync = new Date(); toast(L('تم رفع كل التعديلات اللي اتعملت بدون نت ✓', 'All offline changes uploaded ✓')); }
      flushing = false; paintSave(); schedule();
    },
    persist() { if (!idb || !dirty) return; dirty = false; tx('cache', 'readwrite', s => { COLS.forEach(c => s.put(S[c] || {}, c)); s.put({ at: new Date().toISOString(), me: ME.id }, '_meta'); }); }
  };

  const save0 = window.save, remove0 = window.remove;
  window.save = async function (c, id, data, action) {
    if (navigator.onLine && !down && db) {
      try { const r = await withT(save0(c, id, data, action), 20000); if (r !== false || navigator.onLine) return r; SAVE.err = false; } catch (e) { /* fall through to the queue */ }
    }
    if (!CAN.write && db) { toast(L('صلاحيتك للعرض فقط', 'You have view-only access')); return false; }
    const rec = { ...data, by: ME.id || '', at: new Date().toISOString() }; Object.keys(rec).forEach(k => rec[k] === undefined && delete rec[k]);
    const op = { k: Date.now() + '-' + Math.random().toString(36).slice(2, 7), c, id, rec };
    applyLocal(op); putQ(op); down = true; toast(L('مفيش إنترنت — اتحفظ على الجهاز وهيترفع لوحده', 'Offline — saved on this device, will upload automatically'));
    return true;
  };
  window.remove = async function (c, id) {
    if (navigator.onLine && !down && db) return remove0(c, id);
    const r = get(c, id); if (r?.st === 'approved') { toast(L('لا يمكن حذف مستند معتمد', 'An approved record cannot be deleted')); return false; }
    const op = { k: Date.now() + '-' + Math.random().toString(36).slice(2, 7), c, id, del: true }; applyLocal(op); putQ(op); return true;
  };

  addEventListener('online', () => { down = false; paintSave(); setTimeout(() => SYNC.flush(), 1500); });
  addEventListener('offline', () => { down = true; paintSave(); render(); });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') SYNC.persist(); });
  setInterval(() => { SYNC.persist(); if (queue.length && navigator.onLine) SYNC.flush(); }, 30000);

  open().then(async d => {
    idb = d; if (!idb) return;
    queue = (await tx('outbox', 'readonly', s => s.getAll())) || []; queue.sort((a, b) => a.k.localeCompare(b.k));
    const meta = await tx('cache', 'readonly', s => s.get('_meta'));
    if (meta && !LOADED.size) {
      for (const c of COLS) { const v = await tx('cache', 'readonly', s => s.get(c)); if (v && !LOADED.has(c)) S[c] = v; }
      queue.forEach(applyLocal);
      if (!LOADED.size) status(L(`شغال من النسخة المحفوظة على الجهاز (آخر تحديث ${fmtT(meta.at)}) — هيتحدث أول ما الاتصال يرجع.`, `Showing the copy saved on this device (${fmtT(meta.at)}) — it refreshes when the connection returns.`));
      render();
    }
    if (queue.length) { paintSave(); setTimeout(() => SYNC.flush(), 4000); }
  });
})();
