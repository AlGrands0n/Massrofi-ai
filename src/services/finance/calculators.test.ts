import { DomainError } from '../errors';
import { installmentPlan, percentOf, splitEvenly } from './calculators';

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
    return undefined;
  } catch (err) {
    return (err as DomainError).code;
  }
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

describe('splitEvenly', () => {
  it('gives the extra minor units to the first shares and still adds up exactly', () => {
    expect(splitEvenly(10, 3)).toEqual([4, 3, 3]);
    expect(sum(splitEvenly(10, 3))).toBe(10);
    expect(splitEvenly(7, 1)).toEqual([7]);
    expect(splitEvenly(0, 2)).toEqual([0, 0]);
  });

  it('rejects a count outside 1 to 1000 and a non-whole or negative total', () => {
    expect(codeOf(() => splitEvenly(10, 0))).toBe('COUNT_INVALID');
    expect(codeOf(() => splitEvenly(10, 1001))).toBe('COUNT_INVALID');
    expect(codeOf(() => splitEvenly(10, 1.5))).toBe('COUNT_INVALID');
    expect(codeOf(() => splitEvenly(-1, 2))).toBe('AMOUNT_INVALID');
    expect(codeOf(() => splitEvenly(1.5, 2))).toBe('AMOUNT_INVALID');
  });
});

describe('percentOf', () => {
  it('takes a percentage given in basis points', () => {
    // 12.5% of 10.00 (1000 minor units) is 1.25, which is 125 minor units.
    expect(percentOf(1000, 1250)).toBe(125);
    expect(percentOf(0, 999)).toBe(0);
  });

  it('rounds half away from zero', () => {
    // 50% of 1 minor unit is 0.5, which rounds up to 1.
    expect(percentOf(1, 5000)).toBe(1);
    // 33.33% of 333 is 110.9889, which rounds to 111.
    expect(percentOf(333, 3333)).toBe(111);
  });

  it('rejects negative percentages', () => {
    expect(codeOf(() => percentOf(100, -1))).toBe('PERCENT_INVALID');
  });
});

describe('installmentPlan', () => {
  it('adds the markup to the cash price and splits the total so the instalments add up', () => {
    const plan = installmentPlan(10000, 1000, 3);
    expect(plan.markupMinor).toBe(1000);
    expect(plan.totalMinor).toBe(11000);
    expect(plan.installments).toEqual([3667, 3667, 3666]);
    expect(sum(plan.installments)).toBe(plan.totalMinor);
  });

  it('has no markup when the percentage is zero', () => {
    const plan = installmentPlan(10000, 0, 12);
    expect(plan.totalMinor).toBe(10000);
    expect(sum(plan.installments)).toBe(10000);
  });
});
