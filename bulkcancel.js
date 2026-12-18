'use strict';
/* «اعتبرهم ملغيين» — cancels, in one step, the active contracts whose customer name says ملغي/لاغي (recon note).
   Frees the unit only if no other active contract sits on it. No commission reclaim (do it from the contract if needed). */
const bcList = () => list('contracts').filter(c => c.status !== 'cancelled' && /ملغي|لاغي/.test(get('customers', c.cust)?.name || ''));
ACT.bulkCancel = () => {
  if (!CAN.owner) return toast(L('للمالك بس', 'Owner only'));
  const xs = bcList(); if (!xs.length) return toast(L('مفيش عقود', 'Nothing to do'));
  const paidLeft = c => (c.inst || []).filter(i => i.s !== 'paid' && i.k !== 'comp' && +i.a > 0).length;
  modal(L('إلغاء عقود العملاء المكتوب عليهم «ملغي»', 'Cancel contracts'), `<p class="sub">${L('هيتغيّر حال العقود دي لـ«ملغي» بتاريخ النهارده، والوحدة ترجع «متاحة» لو مفيش عقد تاني شغال عليها. السندات (التحصيل ورد القيمة) مش هتتلمس. شيل علامة أي عقد مش عايز تلغيه.', 'Contracts will be cancelled.')}</p>
    ${table([{ h: '' }, { h: L('العميل', 'Customer') }, { h: L('الوحدة', 'Unit') }, { h: L('أقساط مش مدفوعة', 'Unpaid inst.'), n: 1 }], xs.map(c => `<tr>${td(`<input type="checkbox" data-bc="${esc(c.id)}" checked>`)}${td(esc(get('customers', c.cust)?.name || ''))}${td(esc(get('units', c.unit)?.code || get('units', c.unit)?.name || c.unit || ''))}${td(N(paidLeft(c)), 'num')}</tr>`))}`,
    `<button class="btn pri" data-ok>${L('إلغاء المحدد', 'Cancel selected')}</button>`, f => f.querySelector('[data-ok]').onclick = async () => {
      const ids = [...f.querySelectorAll('[data-bc]:checked')].map(i => i.dataset.bc); if (!ids.length) return;
      let n = 0, freed = 0; S.__bulk = 1;
      try { for (const id of ids) { const cur = get('contracts', id); if (!cur) continue; const { id: _i, by: _b, at: _a, ...d } = cur;
        if (!await save('contracts', id, { ...d, status: 'cancelled', cancelDate: TODAY, cancelNote: L('إلغاء جماعي — عميل مكتوب عليه ملغي', 'Bulk cancel') }, 'cancel')) continue; n++;
        const u = get('units', cur.unit); if (u && u.status !== 'available' && !list('contracts').some(c => c.id !== id && c.unit === u.id && c.status !== 'cancelled')) { const { id: ui, by: _c, at: _e, ...ud } = u; if (await save('units', ui, { ...ud, status: 'available' }, 'release')) freed++; }
      } } finally { S.__bulk = 0; }
      dlg()?.close?.(); toast(L(`اتلغى ${n} عقد · ${freed} وحدة رجعت متاحة ✓`, `${n} cancelled ✓`)); render();
    });
};
