'use strict';
/* ================= security e-mail alerts (works once the system runs on its own domain with api/alert.php) =================
   settings.secmail {on, to:'a@x.com, b@y.com', ep:'api/alert.php', key, ev:{denied, unknown, suspended, locked}} */
const SM = () => ({ on: false, to: '', ep: 'api/alert.php', key: '', ev: { denied: true, unknown: true, suspended: true, locked: false }, ...(S.settings?.secmail || {}) });
const onOwnDomain = () => !window.DOMAIN && !/claude\.ai$|claudeusercontent\.com$|anthropic\.com$/i.test(location.hostname) && location.protocol === 'https:';
const SM_T = { denied: 'فتح شاشة مش من صلاحيته', unknown: 'حساب غير مسجّل حاول يدخل', suspended: 'مستخدم موقوف حاول يدخل', locked: 'محاولة دخول والنظام مقفول', test: 'رسالة تجربة' };
async function secMail(type, info) {
  const P = SM(); if (!P.on || !P.to || (type !== 'test' && !P.ev?.[type])) return false;
  if (!onOwnDomain()) return false;
  const body = { key: P.key, to: P.to, type, subject: `تنبيه أمان — ${SM_T[type] || type}`, text: `${SM_T[type] || type}\nالمستخدم: ${ME.name || ''} (${ME.id || ''})\nالشاشة: ${info?.h || ''}\nالوقت: ${new Date().toLocaleString('en-GB')}\nالجهاز: ${navigator.userAgent}` };
  try { const r = await fetch(P.ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.ok; } catch (e) { return false; }
}
{ const base = secLog; secLog = async function (type, info) { const k = type + '|' + (info?.h || ''), fresh = !SEC.seen.has(k); const r = await base(type, info); if (fresh) secMail(type, info); return r; }; }
function smCard() {
  if (!((ACCESS.base || CAN).owner)) return '';
  const P = SM(), live = onOwnDomain();
  if (window.DOMAIN) { const on = S.settings?.secalert?.v >= 1; return `<div class="card"><h2>${L('تنبيهات الأمان بالإيميل', 'Security e-mail alerts')} ${on ? `<span class="pill ok">✉️ ${L('شغالة', 'On')}</span>` : `<span class="pill warn">${L('لسه ما اتفعّلتش', 'Not set up')}</span>`}</h2>
    ${on ? `<p class="sub">${L('بيوصلك إيميل على طول لما يحصل أي حاجة من دول:', 'You get an e-mail right away when:')}</p><ul class="sub" style="margin:0 18px">${[L('حد كتب كلمة سر غلط 3 مرات على إيميل مسجّل', '3 wrong passwords'), L('كود التحقق بخطوتين غلط 3 مرات', '3 wrong 2-step codes'), L('حساب مش مسموح له أو موقوف حاول يدخل', 'Blocked account tried to sign in'), L('دخول من جهاز أو متصفح جديد، أو موبايل جديد اتربط بالتحقق بخطوتين', 'New device sign-in or 2-step enrolment'), L('حد فتح شاشة مش من صلاحيته', 'Screen without permission opened'), L('صلاحيات مستخدم اتغيّرت، أو إيميل اتضاف / اتوقف / بقى مسئول نظام', 'Permissions or allowed e-mails changed'), L('قفل / فتح النظام أو شركة، قفل الشهور، تصفير التحقق بخطوتين', 'System / company lock, month close, 2-step reset')].map(x => `<li>${x}</li>`).join('')}</ul>
      <div class="bar"><span class="grow"></span><button class="btn" data-act="saTest">${L('إرسال إيميل تجربة', 'Send a test')}</button></div>` : `<div class="alert warn">${L('محتاجة إعداد مرة واحدة على Supabase (الـ function «security-alert» وملف alerts.sql). لحد ده، أي محاولة دخول غلط أو فتح شاشة مش من الصلاحية بتظهر في «سجل الأمان» فوق وفي الجرس 🔔.', 'Needs one-time setup on Supabase.')}</div>`}</div>`; }
  return `<div class="card"><h2>${L('تنبيهات الأمان بالإيميل', 'Security e-mail alerts')}</h2>
    <div class="alert ${live ? '' : 'warn'}">${live ? L('النظام شغال على الدومين — الإيميلات هتتبعت عن طريق ملف api/alert.php على السيرفر.', 'Running on your domain — e-mails are sent through api/alert.php.') : L('الإعداد ده بيتحفظ دلوقتي ويشتغل أوتوماتيك أول ما النظام يترفع على الدومين بتاعك (مع ملف api/alert.php). وهو شغال على Claude مش بيبعت إيميلات.', 'Saved now; it starts sending once the system runs on your domain with api/alert.php.')}</div>
    <form id="smF"><div class="fg">${fld('on', L('التنبيهات', 'Alerts'), opt([['', L('مقفولة', 'Off')], ['1', L('شغالة', 'On')]], P.on ? '1' : ''), 'select')}${fld('to', L('الإيميلات اللي يوصلها التنبيه (افصل بفاصلة)', 'Recipients (comma separated)'), P.to, 'text', 'wide')}
      ${fld('ep', L('رابط خدمة الإرسال على السيرفر', 'Sending endpoint'), P.ep)}${fld('key', L('مفتاح الخدمة (نفس الموجود في ملف الإعداد على السيرفر)', 'Service key (same as on the server)'), P.key)}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px 16px;margin:6px 0">${Object.entries(SM_T).filter(([k]) => k !== 'test').map(([k, t]) => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" name="ev_${k}" ${P.ev?.[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>
      <div class="bar"><span class="grow"></span><button class="btn" type="button" data-act="smTest" ${live ? '' : 'disabled'}>${L('إرسال إيميل تجربة', 'Send a test')}</button><button class="btn pri" type="button" data-act="smSave">${L('حفظ', 'Save')}</button></div></form></div>`;
}
ACT.smSave = async () => { const f = document.getElementById('smF'), o = readForm(f), ev = {}; Object.keys(SM_T).forEach(k => ev[k] = !!o['ev_' + k]); if (await save('settings', 'secmail', { on: !!o.on, to: String(o.to || '').trim(), ep: String(o.ep || 'api/alert.php').trim(), key: String(o.key || '').trim(), ev }, 'secmail')) toast(L('اتحفظ ✓', 'Saved ✓')); };
ACT.smTest = async () => { const ok = await secMail('test', { h: location.hash }); toast(ok ? L('اتبعت إيميل التجربة ✓', 'Test sent ✓') : L('ما اتبعتش — راجع الإعدادات وملف api/alert.php على السيرفر', 'Not sent — check the settings and api/alert.php'), ok ? '' : 'bad'); };
{ const base = VIEWS.users.render; VIEWS.users.render = function () { return base.apply(this, arguments) + smCard(); }; }
ACT.saTest = async () => { try { await db.collection('seclog').doc(uid('sl')).set({ type: 'test', uid: ME.id || '', name: ME.name || '', h: location.hash, at: new Date().toISOString() }); toast(L('اتبعت ✓ — بص على الإيميل خلال دقيقة', 'Sent ✓ — check your e-mail')); } catch (e) { toast(L('ماتبعتش', 'Not sent'), 'bad'); } };
