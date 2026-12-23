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
    { name: 'should redact a Visa PAN glued to letters', value: 'pan4111111111111111', expected: 'pan>>> REDACTED <<<' },
    { name: 'should redact an 18-digit Luhn-valid PAN', value: '400000000000000002', expected: '>>> REDACTED <<<' },
    { name: 'should redact a 19-digit Luhn-valid PAN', value: '4000000000000000006', expected: '>>> REDACTED <<<' },
    { name: 'should redact a 19-digit PAN before a trailing digit', value: '40000000000000000061', expected: '>>> REDACTED <<<1' },
    { name: 'should redact hyphenated Visa PAN', value: '4111-1111-1111-1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact dotted PAN after normalizing separators', value: '4111.1111.1111.1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact slash-separated Visa PAN', value: '4111/1111/1111/1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact colon-separated Visa PAN', value: '4111:1111:1111:1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact a slash PAN after a leading digit', value: '1/4111/1111/1111/1111', expected: '1/>>> REDACTED <<<' },
    { name: 'should redact a colon PAN after a leading digit', value: '1:4111:1111:1111:1111', expected: '1:>>> REDACTED <<<' },
    { name: 'should redact a dotted PAN after a leading digit', value: '1.4111.1111.1111.1111', expected: '1.>>> REDACTED <<<' },
    { name: 'should redact a slash PAN after two leading digits', value: '12/4111/1111/1111/1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact a slash PAN after four leading digits', value: '1234/4111/1111/1111/1111', expected: '1234/>>> REDACTED <<<' },
    { name: 'should redact a colon PAN after four leading digits', value: '1234:4111:1111:1111:1111', expected: '1234:>>> REDACTED <<<' },
    { name: 'should redact a 13-digit Visa before a later slash PAN', value: '4000/0000/0000/6/4111/1111/1111/1111', expected: '>>> REDACTED <<<' },
    { name: 'should redact two non-brand Luhn PANs in one slash run', value: '9000/0000/0000/0001/8000/0000/0000/0003', expected: '>>> REDACTED <<<' },
    { name: 'should redact a 19-digit Visa after a leading digit', value: '9/4000000000000000006', expected: '9/>>> REDACTED <<<' },
    { name: 'should redact a non-brand PAN at a digit-group boundary', value: '9400/0000/0000/0007/7', expected: '>>> REDACTED <<</7' },
    { name: 'should redact a non-brand PAN after a leading digit', value: '1/9000/0000/0000/0001', expected: '>>> REDACTED <<<' },
    { name: 'should redact fullwidth Visa digits', value: '４１１１１１１１１１１１１１１１', expected: '>>> REDACTED <<<' },
    { name: 'should not redact a Luhn-invalid 16-digit run that is not a brand pattern', value: '1234567890123456', expected: '1234567890123456' },
    { name: 'should not redact a separated run with no Luhn-valid window', value: '1234/5678/9012/3450', expected: '1234/5678/9012/3450' },
    { name: 'should redact a slash PAN before a trailing digit', value: '4111/1111/1111/1111/9', expected: '>>> REDACTED <<</9' },
    { name: 'should not redact a 13-digit epoch timestamp', value: '1756700000000', expected: '1756700000000' },
    { name: 'should not redact an ordinary slash/colon timestamp', value: '2024/12/23 10:17:26', expected: '2024/12/23 10:17:26' },
    { name: 'should not redact a long bare numeric identifier', value: '1234567890123456789012345', expected: '1234567890123456789012345' },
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
