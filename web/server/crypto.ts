// Cloudflare Workers currently limits WebCrypto PBKDF2 deriveBits to 100,000
// iterations. Keep new hashes and the fake-login path below that limit.
export const PBKDF2_ITERATIONS = 100_000;
const MAX_SUPPORTED_PBKDF2_ITERATIONS = 210_000;
const encoder = new TextEncoder();
const FAKE_SALT = new Uint8Array([83, 41, 17, 201, 5, 99, 144, 72, 33, 8, 199, 61, 11, 230, 118, 42]);

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export function isValidPasswordPhc(phc: unknown): phc is string {
  if (typeof phc !== 'string') return false;
  const parts = phc.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > MAX_SUPPORTED_PBKDF2_ITERATIONS) return false;
  try {
    return base64ToBytes(parts[2]).length === 16 && base64ToBytes(parts[3]).length === 32;
  } catch {
    return false;
  }
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derive(password: string, salt: Uint8Array, iterations: number) {
  if (iterations > PBKDF2_ITERATIONS) {
    const { deriveLegacyPbkdf2 } = await import('./legacy-pbkdf2');
    return deriveLegacyPbkdf2(password, salt, iterations);
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256
  );
  return new Uint8Array(bits);
}

export function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  return difference === 0;
}

export function validatePassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 10 && password.length <= 200;
}

export async function hashPassword(
  password: string,
  salt = crypto.getRandomValues(new Uint8Array(16)),
  iterations = PBKDF2_ITERATIONS
) {
  const hash = await derive(password, salt, iterations);
  return `pbkdf2-sha256$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}

export async function verifyPassword(password: string, phc: string | null) {
  if (!isValidPasswordPhc(phc)) {
    await derive(password, FAKE_SALT, PBKDF2_ITERATIONS);
    return { valid: false, needsRehash: false };
  }
  const parts = phc.split('$');
  const iterations = Number(parts[1]);
  if (!Number.isSafeInteger(iterations) || iterations < 1 || iterations > MAX_SUPPORTED_PBKDF2_ITERATIONS) {
    await derive(password, FAKE_SALT, PBKDF2_ITERATIONS);
    return { valid: false, needsRehash: false };
  }
  try {
    const expected = base64ToBytes(parts[3]);
    const actual = await derive(password, base64ToBytes(parts[2]), iterations);
    return { valid: constantTimeEqual(actual, expected), needsRehash: iterations !== PBKDF2_ITERATIONS };
  } catch {
    await derive(password, FAKE_SALT, PBKDF2_ITERATIONS);
    return { valid: false, needsRehash: false };
  }
}

export async function fakePasswordCheck(password: string) {
  await derive(password, FAKE_SALT, PBKDF2_ITERATIONS);
}

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

const TEMPORARY_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export function randomTemporaryPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => TEMPORARY_PASSWORD_ALPHABET[byte % TEMPORARY_PASSWORD_ALPHABET.length]).join('');
}

export async function sha256Hex(value: string) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
}
