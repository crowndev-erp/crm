'use strict';
/* ================= Add a new vendor / contractor without leaving the form =================
   Every vendor list inside a form gets a last choice «+ مورد / مقاول جديد». Picking it opens two small fields
   (name + type) right under the list; saving adds the vendor and selects him. A name that already exists is just selected. */
(function () {
  const NEW = '__newv', nm = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const add = sel => {
    if (sel.dataset.vq || !sel.closest('#dlg form, #dlg #mf') || !CAN.write) return; sel.dataset.vq = 1;
    sel.insertAdjacentHTML('beforeend', `<option value="${NEW}">${L('+ مورد / مقاول جديد…', '+ New vendor…')}</option>`);
    let prev = sel.value === NEW ? '' : sel.value;
    sel.addEventListener('change', e => {
      if (sel.value !== NEW) { prev = sel.value; return; }
      e.stopImmediatePropagation(); sel.value = prev;
      const host = sel.closest('.f') || sel.parentNode; if (host.parentNode.querySelector('.vq-box')) return;
      host.insertAdjacentHTML('afterend', `<div class="vq-box wide" style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;align-items:end;padding:10px;border:1px dashed var(--line,#ccc);border-radius:10px">
        <label class="f" style="flex:2;min-width:180px">${L('اسم المورد / المقاول الجديد', 'New vendor name')}<input data-vqn></label>
        <label class="f" style="flex:1;min-width:120px">${L('النوع', 'Type')}<select data-vqt>${optMap(VEND_T, 'contractor')}</select></label>
        <label class="f" style="flex:1;min-width:120px">${L('موبايل (اختياري)', 'Phone (optional)')}<input data-vqp></label>
        <button type="button" class="btn sm pri" data-vqs>${L('إضافة', 'Add')}</button><button type="button" class="btn sm ghost" data-vqc>✕</button></div>`);
      const box = host.parentNode.querySelector('.vq-box'), inp = box.querySelector('[data-vqn]'); inp.focus();
      box.querySelector('[data-vqc]').onclick = () => box.remove();
      box.querySelector('[data-vqs]').onclick = async () => {
        const name = inp.value.trim(); if (!name) return toast(L('اكتب الاسم', 'Enter the name'));
        let v = list('vendors').find(x => nm(x.name) === nm(name) || (x.alias || []).some(a => nm(a) === nm(name)));
        if (v) toast(L(`«${v.name}» موجود بالفعل — اتختار`, 'Already exists — selected'));
        else { const id = uid('v'); if (!(await save('vendors', id, { name, type: box.querySelector('[data-vqt]').value, phone: box.querySelector('[data-vqp]').value.trim() }))) return; v = { id, name }; toast(L('اتضاف المورد ✓', 'Vendor added ✓')); }
        document.querySelectorAll('#dlg select[name=vendor]').forEach(s => { if (![...s.options].some(o => o.value === v.id)) s.querySelector(`option[value="${NEW}"]`).insertAdjacentHTML('beforebegin', `<option value="${esc(v.id)}">${esc(v.name)}</option>`); });
        sel.value = v.id; prev = v.id; box.remove(); sel.dispatchEvent(new Event('change', { bubbles: true }));
      };
    }, true);
  };
  new MutationObserver(() => document.querySelectorAll('#dlg select[name=vendor]').forEach(add)).observe(document.documentElement, { childList: true, subtree: true });
})();
