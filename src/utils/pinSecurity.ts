const PBKDF2_ITERATIONS = 310_000;
const HASH_PREFIX = 'pbkdf2-sha256';

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(value: string): ArrayBuffer {
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function isHashedPin(value: string | null | undefined): boolean {
  return Boolean(value?.startsWith(`${HASH_PREFIX}$`));
}

export async function hashPin(pin: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('PIN encryption requires a secure HTTPS connection or localhost.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256
  );
  return `${HASH_PREFIX}$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

export async function verifyPin(input: string, stored: string): Promise<boolean> {
  if (!isHashedPin(stored)) return input === stored; // Legacy PIN, upgraded after successful unlock.
  if (!globalThis.crypto?.subtle) return false;
  const [, iterationsText, saltText, expectedText] = stored.split('$');
  const iterations = Number(iterationsText);
  if (!Number.isSafeInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) return false;
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(input), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(saltText), iterations },
      key,
      256
    );
    const actual = new Uint8Array(bits);
    const expected = new Uint8Array(fromBase64(expectedText));
    return actual.length === expected.length && actual.every((byte, i) => byte === expected[i]);
  } catch {
    return false;
  }
}
