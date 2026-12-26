'use strict';
/* ================= Search inside long drop-down lists =================
   Any list with more than 12 choices gets a small search box over it: type part of a name and only matching
   choices stay, opened as a list to click (nothing is picked by itself); Enter picks the only / first match. Works in every screen and form. */
(function () {
  const norm = s => String(s || '').toLowerCase().replace(/[أإآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const enhance = sel => {
    if (sel.dataset.ss || sel.multiple || sel.options.length <= 12 || sel.closest('.ss-wrap, table')) return;
    sel.dataset.ss = 1;
    const box = document.createElement('input'); box.type = 'search'; box.className = 'ss-in'; box.placeholder = L('🔍 اكتب للبحث…', '🔍 Type to search…');
    box.style.cssText = 'width:100%;margin-bottom:4px;padding:6px 10px;font-size:13px;border:1px solid var(--line, #ddd);border-radius:8px;background:transparent';
    const w = document.createElement('span'); w.className = 'ss-wrap'; w.style.cssText = `display:inline-flex;flex-direction:column;min-width:0;${sel.style.maxWidth ? 'max-width:' + sel.style.maxWidth + ';' : ''}${sel.closest('.f') ? 'width:100%;' : ''}`;
    sel.parentNode.insertBefore(w, sel); w.appendChild(box); w.appendChild(sel);
    box.addEventListener('input', () => {
      const q = norm(box.value); let first = null, cnt = 0;
      [...sel.options].forEach(o => { const hit = !q || !o.value || o.value.startsWith('__') || norm(o.textContent).includes(q) || norm(o.value).includes(q); o.hidden = !hit; if (hit && o.value && !o.value.startsWith('__') && !first) first = o; if (hit && o.value) cnt++; });
      // no auto-pick while typing: the matches open as a list under the box and you click the one you want
      if (q) { sel.size = Math.max(2, Math.min(cnt + 1, 8)); sel.classList.add('ss-open'); } else { sel.size = 0; sel.classList.remove('ss-open'); }
      box.title = q ? `${cnt}` : '';
    });
    const close = () => { sel.size = 0; sel.classList.remove('ss-open'); };
    box.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); const vis = [...sel.options].filter(o => !o.hidden && o.value && !o.value.startsWith('__')); if (vis.length === 1 || (vis.length && !sel.selectedOptions[0]?.value)) { sel.value = vis[0].value; sel.dispatchEvent(new Event('change', { bubbles: true })); } close(); sel.focus(); }
      else if (e.key === 'ArrowDown' && sel.size > 1) { e.preventDefault(); sel.focus(); } else if (e.key === 'Escape') close(); });
    sel.addEventListener('click', () => { if (sel.size > 1 && sel.value) { close(); box.value = ''; [...sel.options].forEach(o => o.hidden = false); } });
    sel.addEventListener('keydown', e => { if (e.key === 'Enter' && sel.size > 1) { e.preventDefault(); sel.dispatchEvent(new Event('change', { bubbles: true })); close(); } });
  };
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('select') : []).forEach(enhance);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.tagName === 'SELECT') enhance(n); else scan(n); } }))).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => scan(document));
})();
