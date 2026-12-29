import { convertMinor, formatMinor, getCurrency, minorToDecimal, parseMinor, sumMinor } from './money';
import { DomainError } from '../errors';

const USD = getCurrency('USD');
const SYP = getCurrency('SYP');

describe('parsing user amounts into minor units', () => {
  it('parses plain and grouped decimals exactly', () => {
    expect(parseMinor('12.5', USD)).toBe(1250);
    expect(parseMinor('1,234.56', USD)).toBe(123456);
    expect(parseMinor('0', USD)).toBe(0);
    expect(parseMinor('-3.10', USD)).toBe(-310);
  });

  it('accepts Arabic-Indic digits and the Arabic decimal separator', () => {
    expect(parseMinor('١٢٣٫٤٥', USD)).toBe(12345);
  });

  it('rejects ambiguous or malformed input instead of guessing', () => {
    expect(() => parseMinor('1,5', USD)).toThrow(DomainError);
    expect(() => parseMinor('abc', USD)).toThrow(DomainError);
    expect(() => parseMinor('', USD)).toThrow(DomainError);
    expect(() => parseMinor('1.005', USD)).toThrow(DomainError);
  });

  it('accepts extra decimals only when they are zeros', () => {
    expect(parseMinor('1.500', USD)).toBe(150);
  });

  it('rejects unsupported currencies', () => {
    expect(() => getCurrency('XXX')).toThrow(DomainError);
  });
});

describe('formatting', () => {
  it('formats with grouping and fixed fraction digits', () => {
    expect(formatMinor(123456789, USD)).toBe('1,234,567.89');
    expect(formatMinor(5, USD)).toBe('0.05');
    expect(formatMinor(-1050, USD)).toBe('-10.50');
    expect(minorToDecimal(0, 2)).toBe('0.00');
  });
});

describe('currency conversion', () => {
  it('converts using the rate and minor-unit scaling of both currencies', () => {
    // 100.00 USD at 12500 SYP per USD = 1,250,000.00 SYP
    expect(convertMinor(10000, USD, SYP, '12500')).toBe(125000000);
  });

  it('rounds half away from zero', () => {
    expect(convertMinor(1, USD, USD, '0.5')).toBe(1);
    expect(convertMinor(3, USD, USD, '0.5')).toBe(2);
    expect(convertMinor(-3, USD, USD, '0.5')).toBe(-2);
  });

  it('rejects zero or negative rates', () => {
    expect(() => convertMinor(100, USD, SYP, '0')).toThrow(DomainError);
    expect(() => convertMinor(100, USD, SYP, '-5')).toThrow(DomainError);
  });
});

describe('summing', () => {
  it('sums integer minor units exactly', () => {
    expect(sumMinor([10, 20, 30])).toBe(60);
    expect(sumMinor([])).toBe(0);
  });

  it('rejects non-integer values', () => {
    expect(() => sumMinor([1.5])).toThrow(DomainError);
  });
});
