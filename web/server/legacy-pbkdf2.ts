// Legacy working-account hashes may use 210,000 iterations. Cloudflare Workers
// rejects that count in PBKDF2 deriveBits, so this bounded fallback is loaded
// only while verifying a legacy hash. A successful login rehashes it at 100k.
const encoder = new TextEncoder();

export async function deriveLegacyPbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const firstBlock = new Uint8Array(salt.length + 4);
  firstBlock.set(salt);
  firstBlock.set([0, 0, 0, 1], salt.length);
  let block = new Uint8Array(await crypto.subtle.sign('HMAC', key, firstBlock));
  const derived = block.slice();
  for (let index = 1; index < iterations; index += 1) {
    block = new Uint8Array(await crypto.subtle.sign('HMAC', key, block));
    for (let byte = 0; byte < derived.length; byte += 1) derived[byte] ^= block[byte];
  }
  return derived;
}
