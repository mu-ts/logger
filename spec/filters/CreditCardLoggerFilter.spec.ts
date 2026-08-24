import { beforeEach, describe, expect, it } from 'vitest';

import { CreditCardLoggerFilter } from '../../src';

describe('CreditCardLoggerFilter', () => {
  let filter: CreditCardLoggerFilter;

  beforeEach(() => {
    filter = new CreditCardLoggerFilter();
  });

  it.each([
    { name: 'should not redact short numbers', value: '1234567890', expected: '1234567890' },
    { name: 'should not redact the replacement value itself', value: '>>> REDACTED <<<', expected: '>>> REDACTED <<<' },
    { name: 'should redact 12-17 digit numbers that look like bank account numbers', value: '123456789012', expected: '>>> REDACTED <<<' },
    { name: 'should redact numbers that look like credit card numbers with spaces', value: '1234 5678 9012 3456', expected: '>>> REDACTED <<<' },
    { name: 'should redact numbers that look like actual credit card numbers', value: '4111111111111111', expected: '>>> REDACTED <<<' },
  ])('$name', ({ value, expected }) => {
    expect(filter.redact({ value })).toBe(expected);
  });
});
