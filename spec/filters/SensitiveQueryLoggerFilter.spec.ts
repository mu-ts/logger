import { beforeEach, describe, expect, it } from 'vitest';

import { SensitiveQueryLoggerFilter } from '../../src';

const REDACTED: string = '>>> REDACTED <<<';

describe('SensitiveQueryLoggerFilter', () => {
  let filter: SensitiveQueryLoggerFilter;

  beforeEach(() => {
    filter = new SensitiveQueryLoggerFilter();
  });

  it.each([
    [
      'password query on a URL',
      'https://auth.example.test/token?grant_type=password&username=alice&password=PLACEHOLDER_PASSWORD',
      `https://auth.example.test/token?grant_type=password&username=alice&password=${REDACTED}`,
    ],
    [
      'access_token query',
      'https://api.example.test/billtos/42?access_token=PLACEHOLDER_ACCESS_TOKEN',
      `https://api.example.test/billtos/42?access_token=${REDACTED}`,
    ],
    [
      'apiKey query',
      'https://api.example.test/billtos/42?apiKey=PLACEHOLDER_API_KEY',
      `https://api.example.test/billtos/42?apiKey=${REDACTED}`,
    ],
    [
      'client_secret in a form body string',
      'grant_type=client_credentials&client_id=app&client_secret=PLACEHOLDER_CLIENT_SECRET',
      `grant_type=client_credentials&client_id=app&client_secret=${REDACTED}`,
    ],
    [
      'refresh_token query',
      'grant_type=refresh_token&refresh_token=PLACEHOLDER_REFRESH_TOKEN',
      `grant_type=refresh_token&refresh_token=${REDACTED}`,
    ],
  ])('redacts %s in place', (_label: string, input: string, expected: string) => {
    expect(filter.redact({ fieldName: 'url', value: input })).toBe(expected);
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it('redacts Authorization Bearer tokens in header-shaped strings', () => {
    const input: string = 'Authorization: Bearer PLACEHOLDER_TOKEN';
    expect(filter.redact({ fieldName: 'headers', value: input })).toBe(
      `Authorization: Bearer ${REDACTED}`,
    );
  });

  it('redacts Authorization Bearer tokens in JSON-shaped header dumps', () => {
    const input: string = '{"Authorization":"Bearer PLACEHOLDER_TOKEN"}';
    expect(filter.redact({ value: input })).toBe(
      `{"Authorization":"Bearer ${REDACTED}"}`,
    );
  });

  it('redacts Authorization Basic tokens in header form', () => {
    const input: string = 'Authorization: Basic PLACEHOLDER_BASIC';
    expect(filter.redact({ value: input })).toBe(`Authorization: Basic ${REDACTED}`);
  });

  it('redacts authorization= values via the query path', () => {
    const input: string = 'authorization=Basic%20PLACEHOLDER_BASIC';
    expect(filter.redact({ value: input })).toBe(`authorization=${REDACTED}`);
  });

  it('redacts authorization=Bearer through the query delimiter path', () => {
    const input: string = 'ok=1&authorization=Bearer PLACEHOLDER_TOKEN avid=av_1';
    expect(filter.redact({ value: input })).toBe(`ok=1&authorization=${REDACTED}`);
  });

  it('redacts unencoded Token and DPoP schemes through the query delimiter path', () => {
    expect(filter.redact({ value: 'authorization=Token PLACEHOLDER_TOKEN' })).toBe(
      `authorization=${REDACTED}`,
    );
    expect(filter.redact({ value: '?ok=1&authorization=DPoP PLACEHOLDER_DPOP' })).toBe(
      `?ok=1&authorization=${REDACTED}`,
    );
  });

  it('keeps prose that mentions password without a query assignment', () => {
    const value: string = 'Customer asked to reset their password';
    expect(filter.redact({ fieldName: 'msg', value })).toBe(value);
  });

  it('redacts password= after whitespace in a free-form message', () => {
    const input: string = 'login failed password=PLACEHOLDER_PASSWORD avid=av_1';
    expect(filter.redact({ fieldName: 'msg', value: input })).toBe(
      `login failed password=${REDACTED} avid=av_1`,
    );
  });

  it.each([404, true, null, undefined, { password: 'x' }])(
    'leaves non-string value %j unchanged',
    (value: unknown) => {
      expect(filter.redact({ fieldName: 'url', value })).toBe(value);
    },
  );
});
