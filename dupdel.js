'use strict';
/* «حركات ممكن تكون متسجلة مرتين» → each copy opens the voucher; the owner gets «مسح النسخة دي (مكررة)».
   Allowed only while another copy with the same box/day/amount/party/direction still exists, so the last one can never go. */
const ddKey = t => [t.acc, t.dir, Math.round(+t.amount * 100), t.date, chkNorm(t.party || t.vendor || t.cust || t.partner)].join('|');
const ddTwins = t => list('txns').filter(x => x.id !== t.id && x.cat !== 'xfer' && ddKey(x) === ddKey(t));
{ const base = ACT.viewTx; ACT.viewTx = async el => {
  await base(el); if (!el?.dataset?.dup || !CAN.owner) return;
  const t = get('txns', el.dataset.id), bar = dlg()?.querySelector('.df'); if (!t || !bar) return;
  const tw = ddTwins(t);
  bar.insertAdjacentHTML('afterbegin', `<span class="sub" style="margin-inline-end:auto">${L('النسخ التانية', 'Other copies')}: ${tw.map(x => `<a href="#" class="drill" data-act="viewTx" data-dup="1" data-id="${esc(x.id)}">${esc(x.doc || x.id)}${x.pid ? ' · ' + esc(x.pid) : ''}</a>`).join('، ') || '—'}</span>${tw.length ? `<button class="btn bad" data-act="dupDel" data-id="${esc(t.id)}">${L('🗑 مسح النسخة دي (مكررة)', '🗑 Delete this copy')}</button>` : ''}`);
}; }
ACT.dupDel = async el => {
  const t = get('txns', el.dataset.id); if (!t || !CAN.owner) return;
  if (!ddTwins(t).length) return toast(L('دي آخر نسخة — مينفعش تتمسح', 'Last copy — cannot delete'));
  if (typeof isClosedD === 'function' && isClosedD(t.date)) return toast(closeMsg(t.date));
  if (!(await askYesNo(L(`هيتمسح السند ${esc(t.doc || t.id)} (${M(+t.amount)} — ${esc(t.party || '')}) نهائيًا، وتفضل النسخة التانية. اتأكدت إنه متسجل مرتين فعلًا؟`, 'Delete this copy?')))) return;
  try { await db.collection('txns').doc(t.id).delete(); const m = { ...S.txns }; delete m[t.id]; S.txns = m; log('delete', 'txns', t.id, { ...t, why: 'dup' }); schedule(); }
  catch (e) { return toast(L('لم يتم المسح: ', 'Not deleted: ') + (e.message || e), 'bad'); }
  dlg()?.close(); toast(L('اتمسحت النسخة المكررة ✓', 'Duplicate deleted ✓')); render();
};
