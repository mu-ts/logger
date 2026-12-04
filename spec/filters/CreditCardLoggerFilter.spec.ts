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
    { name: 'should not redact a non-Luhn 12-digit run', value: '123456789012', expected: '123456789012' },
    { name: 'should redact numbers that look like credit card numbers with spaces', value: '1234 5678 9012 3456', expected: '>>> REDACTED <<<' },
    { name: 'should redact Luhn-valid Visa PAN', value: '4111111111111111', expected: '>>> REDACTED <<<' },
    { name: 'should redact hyphenated Visa PAN', value: '4111-1111-1111-1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact dotted PAN after normalizing separators', value: '4111.1111.1111.1111', expected: '>>> REDACTED <<<' },
    { name: 'should not redact a Luhn-invalid 16-digit run that is not a brand pattern', value: '1234567890123456', expected: '1234567890123456' },
    { name: 'should not redact a 13-digit epoch timestamp', value: '1756700000000', expected: '1756700000000' },
  ])('$name', ({ value, expected }: { value: string; expected: string }) => {
    expect(filter.redact({ value })).toBe(expected);
  });

  it('preserves number type when the input is a number and there is no match', () => {
    expect(filter.redact({ value: 1756700000000 })).toBe(1756700000000);
  });

  it('returns non string/number values unchanged', () => {
    const payload: { avid: string } = { avid: 'av_1' };
    expect(filter.redact({ value: payload })).toBe(payload);
  });

  it('redacts a Luhn-valid PAN inside surrounding text', () => {
    expect(filter.redact({ value: 'rejected 4111111111111111 from issuer' })).toBe(
      'rejected >>> REDACTED <<< from issuer',
    );
  });

  it('does not redact UUID-shaped request ids without a field name', () => {
    const requestId: string = '6f7a439b-e384-47c3-a904-786545718961';
    expect(filter.redact({ value: requestId })).toBe(requestId);
  });

  it.each(['awsRequestId', 'correlationId', 'traceId'])(
    'skips value scanning for context field %s',
    (fieldName: string) => {
      const requestId: string = '6f7a439b-e384-47c3-a904-786545718961';
      expect(filter.redact({ fieldName, value: requestId })).toBe(requestId);
    },
  );
});
