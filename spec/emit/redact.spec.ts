import { describe, expect, it } from 'vitest';

import { CreditCardLoggerFilter, SensitiveNameLoggerFilter } from '../../src';
import { redactDeep } from '../../src/emit/redact';

describe('emit/redact', () => {
  const filters = [
    new CreditCardLoggerFilter(),
    new SensitiveNameLoggerFilter(),
  ];

  it('clones without filters', () => {
    const input = { msg: 'ok', data: { avid: 'av_1' } };
    const output = redactDeep(input, undefined);
    expect(output).toEqual(input);
    expect(output).not.toBe(input);
  });

  it('redacts card numbers in msg', () => {
    const output = redactDeep({
      msg: 'card 4111111111111111 failed',
      data: { avid: 'av_1' },
    }, filters);

    expect(output.msg).toBe('card >>> REDACTED <<< failed');
    expect(output.data.avid).toBe('av_1');
  });

  it('redacts nested sensitive field names', () => {
    const output = redactDeep({
      data: {
        password: 'hunter2',
        nested: { token: 'abc' },
      },
    }, filters);

    expect(output.data.password).toBe('>>> REDACTED <<<');
    expect(output.data.nested.token).toBe('>>> REDACTED <<<');
  });

  it('redacts err.message when it contains a PAN', () => {
    const output = redactDeep({
      err: {
        type: 'Error',
        message: 'provider rejected 4111111111111111',
        stack: 'Error: provider rejected 4111111111111111\n    at settle',
      },
    }, filters);

    expect(output.err.message).toContain('>>> REDACTED <<<');
    expect(output.err.message).not.toContain('4111111111111111');
  });
});
