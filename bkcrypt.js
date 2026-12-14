'use strict';
/* ================= encrypted backups (.crownbak) =================
   The weekly e-mail backup is gzip + AES-256-GCM, key from the backup password (PBKDF2-SHA256, 310,000 rounds).
   File = «CRWNBK1\n» + salt(16) + iv(12) + ciphertext. Without the password the file can't be read by anyone. */
const BK_MAGIC = 'CRWNBK1\n';
const bkIsEnc = u8 => u8.length > 36 && new TextDecoder().decode(u8.slice(0, 8)) === BK_MAGIC;
async function bkDecrypt(u8, pass) {
  const salt = u8.slice(8, 24), iv = u8.slice(24, 36), ct = u8.slice(36);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const gz = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
  return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
// read a backup file: plain .json, or encrypted .crownbak with the password typed in the form
async function bkReadFile(file, pass) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  if (!bkIsEnc(u8)) return JSON.parse(new TextDecoder().decode(u8));
  if (!pass) throw new Error('need-pass');
  try { return JSON.parse(await bkDecrypt(u8, pass)); } catch (e) { throw new Error('bad-pass'); }
}
