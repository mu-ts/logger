import { beforeEach, describe, expect, it } from 'vitest';

import { SensitiveNameLoggerFilter } from '../../src';

describe('SensitiveNameLoggerFilter', () => {
  let filter: SensitiveNameLoggerFilter;

  beforeEach(() => {
    filter = new SensitiveNameLoggerFilter();
  });

  it('should redact dangerous field names regardless of the value', () => {
    const dangerousFieldNames: string[] = [
      'account number',
      'account-number',
      'card',
      'password',
      'secret',
      'token',
      'authorization',
      'cvv',
      'api-key',
      'x-api-key',
      'cookie',
      'userPassword',
      'clientSecret',
      'card_number',
    ];

    dangerousFieldNames.forEach((fieldName: string) => {
      const result: unknown = filter.redact({ fieldName, value: 'anything' });
      expect(result).toBe('>>> REDACTED <<<');
    });
  });

  it('should not redact safe field names', () => {
    const safeFieldNames: string[] = [
      'username',
      'email',
      'phone',
    ];

    safeFieldNames.forEach((fieldName: string) => {
      const result: unknown = filter.redact({ fieldName, value: 'anything' });
      expect(result).toBe('anything');
    });
  });

  it('should be case-insensitive when redacting dangerous field names', () => {
    const fieldName: string = 'Account Number';
    const result: unknown = filter.redact({ fieldName, value: 'anything' });
    expect(result).toBe('>>> REDACTED <<<');
  });

  it('allowlists exact normalized names that are not secrets', () => {
    expect(filter.redact({ fieldName: 'idempotencyKey', value: 'idem-1' })).toBe('idem-1');
    expect(filter.redact({ fieldName: 'tokenType', value: 'Bearer' })).toBe('Bearer');
    expect(filter.redact({ fieldName: 'publicKey', value: 'pk_live' })).toBe('pk_live');
  });

  it('returns the value when fieldName is missing', () => {
    expect(filter.redact({ value: 'plain' })).toBe('plain');
  });

  it('redacts a fullwidth password field name', () => {
    expect(filter.redact({ fieldName: 'Ｐassword', value: 'PLACEHOLDER_SECRET' })).toBe('>>> REDACTED <<<');
  });
});
