// Cifrado y hashes con Web Crypto (funciona igual en el navegador y en Node 22).
// - Clave de admin: PBKDF2-SHA256 con sal aleatoria (nunca se guarda la clave en texto plano).
// - Grupos con PIN: su contenido se cifra con AES-256-GCM usando una llave derivada del PIN.
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

async function baseKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(String(secret)), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
}

export async function hashSecret(secret, saltB64, iter) {
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64), iterations: iter },
    await baseKey(secret),
    256
  );
  return toB64(new Uint8Array(bits));
}

export async function makeHash(secret, iter = 310000) {
  const salt = toB64(rand(16));
  return { alg: 'PBKDF2-SHA256', iter, salt, hash: await hashSecret(secret, salt, iter) };
}

export async function verifyHash(secret, rec) {
  if (!rec || !rec.salt) return false;
  const h = await hashSecret(secret, rec.salt, rec.iter);
  if (h.length !== rec.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ rec.hash.charCodeAt(i);
  return diff === 0;
}

async function aesKey(pin, saltB64, iter) {
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64), iterations: iter },
    await baseKey(pin),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function seal(obj, pin, iter = 600000) {
  const salt = toB64(rand(16));
  const iv = rand(12);
  const key = await aesKey(pin, salt, iter);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { alg: 'PBKDF2-SHA256/AES-256-GCM', iter, salt, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function unseal(vault, pin) {
  try {
    const key = await aesKey(pin, vault.salt, vault.iter);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(vault.iv) }, key, fromB64(vault.ct));
    return JSON.parse(dec.decode(pt));
  } catch {
    return null;
  }
}
