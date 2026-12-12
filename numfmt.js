'use strict';
/* ================= Thousands separators while typing =================
   Every number box shows 400,000 instead of 400000 as you type. The box stays a number for the program:
   reading .value always gives the plain number (400000), so saving and calculations are unchanged. */
(function () {
  const D = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const raw = s => String(s ?? '').replace(/[,،\s]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const fmt = s => { s = raw(s); if (s === '' || s === '-') return s; const m = s.match(/^(-?)(\d*)(\.\d*)?$/); if (!m) return s; return m[1] + (m[2] ? m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ',') : (m[3] ? '0' : '')) + (m[3] || ''); };
  const conv = i => {
    if (i.dataset.num || i.type !== 'number') return;
    const v = D.get.call(i); i.dataset.num = 1; i.type = 'text'; i.inputMode = 'decimal'; i.style.direction = 'ltr'; i.style.textAlign = 'right';
    Object.defineProperty(i, 'value', { configurable: true, get() { return raw(D.get.call(this)); }, set(x) { D.set.call(this, fmt(x)); } });
    D.set.call(i, fmt(v));
    i.addEventListener('input', () => {
      const s = D.get.call(i), pos = i.selectionStart ?? s.length, digits = raw(s.slice(0, pos)).length, f = fmt(s);
      if (f === s) return; D.set.call(i, f);
      let n = 0, p = 0; while (p < f.length && n < digits) { if (f[p] !== ',') n++; p++; } try { i.setSelectionRange(p, p); } catch (e) {}
    }, true);
  };
  const scan = r => { if (r.tagName === 'INPUT') conv(r); else r.querySelectorAll?.('input[type=number]').forEach(conv); };
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && scan(n)))).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => scan(document.body));
})();
