const PBKDF2_ITERATIONS = 310_000;
const HASH_PREFIX = 'pbkdf2-sha256';
const LEGACY_SHA256_PREFIX = 'sha256$';

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(value: string): ArrayBuffer {
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isHashedPin(value: string | null | undefined): boolean {
  return Boolean(value?.startsWith(`${HASH_PREFIX}$`));
}

export function needsPinUpgrade(stored: string | null | undefined): boolean {
  return Boolean(stored && !isHashedPin(stored));
}

export async function hashPin(pin: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Enkripsi PIN membutuhkan koneksi aman HTTPS atau localhost.');
  }
  const cleanPin = pin.trim();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(cleanPin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return `${HASH_PREFIX}$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

export async function verifyPin(input: string, stored: string): Promise<boolean> {
  const cleanInput = input.trim();
  if (!stored || !cleanInput) return false;

  // Format utama: PBKDF2-SHA-256
  if (isHashedPin(stored)) {
    if (!globalThis.crypto?.subtle) return false;
    const [, iterationsText, saltText, expectedText] = stored.split('$');
    const iterations = Number(iterationsText);
    if (!Number.isSafeInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) {
      return false;
    }
    try {
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(cleanInput),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(saltText), iterations },
        key,
        256
      );
      const actual = new Uint8Array(bits);
      const expected = new Uint8Array(fromBase64(expectedText));
      return constantTimeEqualBytes(actual, expected);
    } catch {
      return false;
    }
  }

  // Kompatibilitas mundur format salted SHA-256 lama (akan di-upgrade ke PBKDF2 saat berhasil login)
  if (stored.startsWith(LEGACY_SHA256_PREFIX)) {
    if (!globalThis.crypto?.subtle) return false;
    const rest = stored.slice(LEGACY_SHA256_PREFIX.length);
    const sepIdx = rest.indexOf('$');
    if (sepIdx <= 0) return false;
    const salt = rest.slice(0, sepIdx);
    const expectedHex = rest.slice(sepIdx + 1);
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${salt}:${cleanInput}`)
    );
    return constantTimeEqualStrings(bytesToHex(new Uint8Array(digest)), expectedHex);
  }

  // Kompatibilitas mundur PIN teks lama (akan di-upgrade ke PBKDF2 saat berhasil login)
  return constantTimeEqualStrings(cleanInput, stored);
}
