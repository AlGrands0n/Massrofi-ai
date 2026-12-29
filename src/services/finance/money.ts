import { DomainError } from '../errors';

export interface CurrencyDef {
  code: string;
  minorDigits: number;
  nameAr: string;
  nameEn: string;
  symbol: string;
}

export const DEFAULT_CURRENCIES: readonly CurrencyDef[] = [
  { code: 'SYP', minorDigits: 2, nameAr: 'ليرة سورية', nameEn: 'Syrian Pound', symbol: 'ل.س' },
  { code: 'USD', minorDigits: 2, nameAr: 'دولار أمريكي', nameEn: 'US Dollar', symbol: '$' },
  { code: 'EUR', minorDigits: 2, nameAr: 'يورو', nameEn: 'Euro', symbol: '€' },
  { code: 'TRY', minorDigits: 2, nameAr: 'ليرة تركية', nameEn: 'Turkish Lira', symbol: '₺' },
];

/** Exchange rates are stored as decimal strings with this many fraction digits. */
export const RATE_DECIMALS = 8;
const RATE_SCALE = 10n ** BigInt(RATE_DECIMALS);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const PLAIN_DECIMAL = /^[+-]?\d+(\.\d+)?$/;
const GROUPED_DECIMAL = /^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/;

export function getCurrency(code: string): CurrencyDef {
  const found = DEFAULT_CURRENCIES.find((c) => c.code === code);
  if (!found) throw new DomainError('CURRENCY_UNSUPPORTED');
  return found;
}

export function assertSafeInteger(value: number): void {
  if (!Number.isSafeInteger(value)) throw new DomainError('AMOUNT_NOT_INTEGER');
}

/** Converts Arabic-Indic digits and Arabic separators to their ASCII form. */
function normalizeNumeric(input: string): string {
  return input
    .replace(/\s/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
}

/**
 * Parses a user-entered decimal into a scaled bigint (value * 10^scale) without
 * floating point. Commas are accepted only as thousands separators; anything
 * ambiguous such as "1,5" is rejected rather than guessed.
 */
export function parseDecimal(input: string, scale: number): bigint {
  const s = normalizeNumeric(input);
  if (!PLAIN_DECIMAL.test(s) && !GROUPED_DECIMAL.test(s)) throw new DomainError('INVALID_NUMBER');
  const negative = s.startsWith('-');
  const unsigned = s.replace(/^[+-]/, '').replace(/,/g, '');
  const [intPart, fracPart = ''] = unsigned.split('.');
  if (/[1-9]/.test(fracPart.slice(scale))) throw new DomainError('TOO_MANY_DECIMALS');
  const frac = fracPart.slice(0, scale).padEnd(scale, '0');
  const value = BigInt(intPart + frac);
  return negative ? -value : value;
}

export function toSafeNumber(value: bigint): number {
  if (value > MAX_SAFE || value < -MAX_SAFE) throw new DomainError('AMOUNT_TOO_LARGE');
  return Number(value);
}

/** Parses a user-entered amount into integer minor units of the given currency. */
export function parseMinor(input: string, currency: CurrencyDef): number {
  return toSafeNumber(parseDecimal(input, currency.minorDigits));
}

/** Renders integer minor units as a plain decimal string, e.g. 1050 with 2 digits -> "10.50". */
export function minorToDecimal(minor: number, digits: number): string {
  assertSafeInteger(minor);
  const negative = minor < 0;
  const raw = BigInt(Math.abs(minor)).toString().padStart(digits + 1, '0');
  const intPart = raw.slice(0, raw.length - digits);
  const fracPart = raw.slice(raw.length - digits);
  return `${negative ? '-' : ''}${intPart}${digits > 0 ? `.${fracPart}` : ''}`;
}

/** Display form with thousands grouping and fixed fraction digits, always Latin digits. */
export function formatMinor(minor: number, currency: CurrencyDef): string {
  const plain = minorToDecimal(minor, currency.minorDigits);
  const negative = plain.startsWith('-');
  const body = negative ? plain.slice(1) : plain;
  const [intPart, fracPart] = body.split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${grouped}${fracPart !== undefined ? `.${fracPart}` : ''}`;
}

/** Division rounding half away from zero. */
function roundDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new DomainError('INVALID_DIVISOR');
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  let quotient = abs / denominator;
  const remainder = abs % denominator;
  if (remainder * 2n >= denominator) quotient += 1n;
  return negative ? -quotient : quotient;
}

/**
 * Converts an amount using a stored rate. `rate` is units of `to` per 1 unit of `from`,
 * so the result is rounded once, half away from zero, in the target's minor unit.
 */
export function convertMinor(amountMinor: number, from: CurrencyDef, to: CurrencyDef, rate: string): number {
  assertSafeInteger(amountMinor);
  const scaledRate = parseDecimal(rate, RATE_DECIMALS);
  if (scaledRate <= 0n) throw new DomainError('RATE_INVALID');
  const numerator = BigInt(amountMinor) * scaledRate * 10n ** BigInt(to.minorDigits);
  const denominator = 10n ** BigInt(from.minorDigits) * RATE_SCALE;
  return toSafeNumber(roundDiv(numerator, denominator));
}

/** Exact sum of integer minor-unit values. */
export function sumMinor(values: readonly number[]): number {
  let total = 0n;
  for (const v of values) {
    assertSafeInteger(v);
    total += BigInt(v);
  }
  return toSafeNumber(total);
}
