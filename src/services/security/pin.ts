/**
 * PIN lock. This keeps other people out of the app on a shared device; it does not encrypt the stored
 * data. The PIN is kept in localStorage, not in the database, so backups never contain it.
 */

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 8;
const PIN_STORAGE_KEY = 'masroofi-pin';
const PBKDF2_ITERATIONS = 200000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

export interface PinRecord {
  salt: string;
  hash: string;
  iterations: number;
}

export type Deriver = (pin: string, salt: Uint8Array, iterations: number) => Promise<Uint8Array>;

export function isValidPin(pin: string): boolean {
  return /^[0-9]+$/.test(pin) && pin.length >= PIN_MIN_LENGTH && pin.length <= PIN_MAX_LENGTH;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

/** PBKDF2 with SHA-256, using the browser's Web Crypto implementation. */
export const pbkdf2Derive: Deriver = async (pin, salt, iterations) => {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, KEY_BITS);
  return new Uint8Array(bits);
};

export interface PinOptions {
  derive?: Deriver;
  /** Supplied by tests; a random salt is generated otherwise. */
  salt?: Uint8Array;
}

export async function createPinRecord(pin: string, options: PinOptions = {}): Promise<PinRecord> {
  const derive = options.derive ?? pbkdf2Derive;
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(pin, salt, PBKDF2_ITERATIONS);
  return { salt: toBase64(salt), hash: toBase64(hash), iterations: PBKDF2_ITERATIONS };
}

export async function verifyPin(pin: string, record: PinRecord, options: PinOptions = {}): Promise<boolean> {
  const derive = options.derive ?? pbkdf2Derive;
  const expected = fromBase64(record.hash);
  const actual = await derive(pin, fromBase64(record.salt), record.iterations);
  if (actual.length !== expected.length) return false;
  // Compare every byte, so the time taken does not reveal where the first difference is.
  let difference = 0;
  for (let i = 0; i < expected.length; i += 1) difference |= expected[i] ^ actual[i];
  return difference === 0;
}

function isPinRecord(value: unknown): value is PinRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Partial<PinRecord>;
  return (
    typeof record.salt === 'string' &&
    typeof record.hash === 'string' &&
    typeof record.iterations === 'number' &&
    Number.isSafeInteger(record.iterations) &&
    record.iterations > 0
  );
}

export function loadPinRecord(): PinRecord | null {
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return isPinRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function savePinRecord(record: PinRecord): void {
  localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(record));
}

export function clearPinRecord(): void {
  localStorage.removeItem(PIN_STORAGE_KEY);
}
