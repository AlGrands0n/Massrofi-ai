import { DomainError } from '../errors';
import { toSafeNumber } from './money';

/** Largest number of shares or instalments the calculators accept. */
export const MAX_PARTS = 1000;

function assertWholeAmount(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new DomainError('AMOUNT_INVALID');
}

/**
 * Splits a total into `parts` shares that add up exactly. Shares differ by at most one minor unit;
 * the first shares take the extra units, so the split is deterministic.
 */
export function splitEvenly(totalMinor: number, parts: number): number[] {
  assertWholeAmount(totalMinor);
  if (!Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS) throw new DomainError('COUNT_INVALID');
  const base = Math.floor(totalMinor / parts);
  const remainder = totalMinor - base * parts;
  return Array.from({ length: parts }, (_, index) => base + (index < remainder ? 1 : 0));
}

/**
 * The share of an amount for a percentage given in basis points (1% = 100 basis points).
 * Rounds half away from zero, in integer arithmetic only.
 */
export function percentOf(amountMinor: number, basisPoints: number): number {
  assertWholeAmount(amountMinor);
  if (!Number.isSafeInteger(basisPoints) || basisPoints < 0) throw new DomainError('PERCENT_INVALID');
  const product = BigInt(amountMinor) * BigInt(basisPoints);
  return toSafeNumber((product * 2n + 10000n) / 20000n);
}

export interface InstallmentPlan {
  principalMinor: number;
  markupMinor: number;
  totalMinor: number;
  /** One entry per instalment; they add up to totalMinor exactly. */
  installments: number[];
}

/** Adds a flat markup (basis points) to a cash price and splits the total into equal instalments. */
export function installmentPlan(principalMinor: number, markupBasisPoints: number, count: number): InstallmentPlan {
  assertWholeAmount(principalMinor);
  const markupMinor = percentOf(principalMinor, markupBasisPoints);
  const totalMinor = principalMinor + markupMinor;
  return {
    principalMinor,
    markupMinor,
    totalMinor,
    installments: splitEvenly(totalMinor, count),
  };
}
