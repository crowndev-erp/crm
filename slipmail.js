'use strict';
/* ================= إرسال قسائم المرتبات بالإيميل =================
   After the salary voucher is approved (payslips published) each employee gets his own payslip as a PDF on his
   email — no system login needed. Sent from the company Gmail by the Edge Function «payslip-mail»: it re-checks,
   with the sender's own permissions, that he may see that employee, and sends ONLY to the email saved on the
   employee card. Sent / failed is kept on the payroll run (run.mailed) so a resend only covers who is missing. */
async function slipPdfB64(html) {
  const cv = await renderCanvas(html, true), { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.addImage(cv.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, 210, 297);
  return pdf.output('datauristring').split(',')[1];
}
const slmErr = c => ({ 'no email': L('مفيش إيميل صحيح على كارت الموظف', 'No valid email'), forbidden: L('مش من صلاحيتك', 'Not allowed'), 'not published': L('القسيمة لسه ما اتنشرتش', 'Payslip not published'), mail: L('Gmail رفض الإرسال', 'Gmail refused'), login: L('سجّل دخول تاني', 'Log in again') }[c] || c || L('خطأ', 'Error'));
ACT.slipsMail = async el => {
  const ym = el.dataset.m, r0 = runOf(ym); if (!r0) return; const r = { ...r0, id: r0.id || Object.keys(S.payruns || {}).find(k => S.payruns[k] === r0) };
  if (!window.SB?.functions) return toast(L('الإرسال بالإيميل بيشتغل على النسخة الأونلاين بس (crowndev-erp)', 'Email works on the online edition only'));
  const done = r.mailed || {}, lines = (r.lines || []).map(l => ({ l, e: get('employees', l.emp) })), withMail = lines.filter(z => /\S+@\S+\.\S+/.test(z.e?.email || ''));
  const todo = withMail.filter(z => !done[z.l.emp]?.ok), noMail = lines.filter(z => !/\S+@\S+\.\S+/.test(z.e?.email || ''));
  modal(L('إرسال القسائم بالإيميل', 'Email payslips'), `<p class="sub">${L('كل موظف بيوصله إيميل فيه قسيمته PDF على الإيميل المتسجل في كارته بس. مش محتاج يبقى له دخول على النظام.', 'Each employee gets his own PDF on the email on his card.')}</p>
    ${table([{ h: L('الموظف', 'Employee') }, { h: L('الإيميل', 'Email') }, { h: L('الصافي', 'Net'), n: 1 }, { h: L('الحالة', 'Status') }], lines.map(({ l, e }) => { const m = done[l.emp]; return `<tr>${td(`<b>${esc(l.name)}</b>`)}${td(esc(e?.email || '') || `<span class="pill warn">${L('مفيش إيميل', 'no email')}</span>`)}${td(N(l.net), 1)}${td(m?.ok ? `<span class="pill ok">${L('اتبعت', 'sent')} ${esc(String(m.at).slice(0, 10))}</span>` : m?.err ? `<span class="pill bad">${esc(slmErr(m.err))}</span>` : '')}</tr>`; }))}
    ${noMail.length ? `<p class="note">${L(`${N(noMail.length)} موظف مالهمش إيميل — ضيفه من كارت الموظف وبعدين ابعت تاني.`, `${noMail.length} without email.`)}</p>` : ''}`,
    `<button class="btn pri" data-go ${todo.length ? '' : 'disabled'}>${L(`ابعت لـ ${N(todo.length)} موظف`, `Send to ${todo.length}`)}</button>${withMail.length > todo.length ? `<button class="btn" data-all>${L('ابعت للكل تاني', 'Resend to all')}</button>` : ''}`, f => {
      const go = async list0 => {
        f.querySelectorAll('[data-go],[data-all]').forEach(b => b.disabled = true);
        const mailed = { ...(get('payruns', r.id)?.mailed || {}) }; let ok = 0, bad = 0;
        for (const [i, { l }] of list0.entries()) {
          toast(L(`جاري الإرسال ${i + 1} من ${list0.length}…`, `Sending ${i + 1}/${list0.length}…`));
          try { const pdf = await slipPdfB64(slipHtml(l.emp, ym)), { data, error } = await window.SB.functions.invoke('payslip-mail', { body: { emp: l.emp, ym, pdf } });
            let err = ''; if (error) { try { err = (await error.context?.json?.())?.error || error.message; } catch (x) { err = error.message; } }
            if (data?.ok) { ok++; mailed[l.emp] = { ok: 1, at: new Date().toISOString() }; } else { bad++; mailed[l.emp] = { err: err || data?.error || 'error', at: new Date().toISOString() }; }
          } catch (x) { bad++; mailed[l.emp] = { err: String(x.message || x).slice(0, 60), at: new Date().toISOString() }; }
        }
        const cur = get('payruns', r.id); if (cur) { const { id, by: _b, at: _a, ...d } = cur; await save0('payruns', id, { ...d, mailed }, 'slips-mail'); }
        dlg()?.close(); toast(bad ? L(`اتبعت ${N(ok)} — ${N(bad)} مااتبعتش (افتح الشباك تاني تشوف السبب)`, `${ok} sent, ${bad} failed`) : L(`اتبعتت ${N(ok)} قسيمة ✓`, `${ok} sent ✓`), bad ? 'bad' : ''); render();
      };
      f.querySelector('[data-go]').onclick = () => go(todo);
      f.querySelector('[data-all]')?.addEventListener('click', () => go(withMail));
    });
};
// right after the salary is approved and the payslips are published → offer to email them
{ const base = hrPublish; hrPublish = async rid => { const before = get('payruns', rid)?.st, res = await base(rid), r = get('payruns', rid);
  if (r && before !== 'paid' && r.st === 'paid' && window.SB?.functions && (r.lines || []).some(l => get('employees', l.emp)?.email)) setTimeout(() => ACT.slipsMail({ dataset: { m: r.ym } }), 1200);
  return res; }; }
