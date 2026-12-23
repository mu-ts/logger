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
    expect(output.err.stack).not.toContain('4111111111111111');
  });

  it('still redacts when the value already contains REDACTED', () => {
    const output = redactDeep({
      msg: 'REDACTED earlier; pan 4111111111111111',
      data: { password: 'REDACTED?? hunter2' },
    }, filters);

    expect(output.msg).not.toContain('4111111111111111');
    expect(output.data.password).toBe('>>> REDACTED <<<');
  });

  it('redacts object and array values under sensitive keys', () => {
    const output = redactDeep({
      data: {
        authorization: ['Bearer supersecret'],
        password: { value: 'hunter2' },
        token: 'plainsecret',
      },
    }, filters);

    expect(output.data.authorization).toBe('>>> REDACTED <<<');
    expect(output.data.password).toBe('>>> REDACTED <<<');
    expect(output.data.token).toBe('>>> REDACTED <<<');
  });

  it('marks a circular array without throwing', () => {
    const cycle: unknown[] = [];
    cycle.push(cycle);

    const output = redactDeep({ data: { cycle } }, filters) as {
      data: { cycle: unknown[] };
    };

    expect(output.data.cycle[0]).toBe('[Circular]');
  });

  it('returns [unserializable] when a filter throws', () => {
    const throwing = {
      redact(): unknown {
        throw new Error('boom');
      },
    };

    const output = redactDeep({ data: { avid: 'av_1' } }, [throwing]) as {
      data: string;
    };

    expect(output.data).toBe('[unserializable]');
  });

  it('keeps the original key when a key filter throws', () => {
    const throwingOnPanKey = {
      redact({ value }: { value?: unknown }): unknown {
        if (value === '4111111111111111') {
          throw new Error('boom');
        }
        return value;
      },
    };

    const output = redactDeep({
      data: { '4111111111111111': 'acct' },
    }, [throwingOnPanKey]) as { data: Record<string, unknown> };

    expect(output.data['4111111111111111']).toBe('acct');
  });

  it('handles circular references without throwing', () => {
    const cycle: Record<string, unknown> = { avid: 'av_1' };
    cycle.self = cycle;

    const output = redactDeep({ data: cycle }, filters) as {
      data: { avid: string; self: string };
    };

    expect(output.data.avid).toBe('av_1');
    expect(output.data.self).toBe('[Circular]');
  });

  it('does not treat a shared reference as circular', () => {
    const shared: { avid: string } = { avid: 'av_1' };
    const output = redactDeep({ data: { a: shared, b: shared } }, filters) as {
      data: { a: { avid: string }; b: { avid: string } };
    };

    expect(output.data.a.avid).toBe('av_1');
    expect(output.data.b.avid).toBe('av_1');
  });

  it('replaces Buffer and ArrayBufferView values with a byte-length marker', () => {
    const output = redactDeep({
      data: {
        blob: Buffer.from('hi'),
        view: new Uint8Array([1, 2, 3]),
      },
    }, filters) as { data: { blob: string; view: string } };

    expect(output.data.blob).toBe('[binary 2b]');
    expect(output.data.view).toBe('[binary 3b]');
  });

  it('walks toJSON() on non-Date objects', () => {
    const wrapped: { toJSON: () => { password: string; avid: string } } = {
      toJSON: () => ({ password: 'hunter2', avid: 'av_1' }),
    };
    const output = redactDeep({ data: { wrapped } }, filters) as {
      data: { wrapped: { password: string; avid: string } };
    };

    expect(output.data.wrapped.password).toBe('>>> REDACTED <<<');
    expect(output.data.wrapped.avid).toBe('av_1');
  });

  it('keeps Date instances instead of walking toJSON', () => {
    const at: Date = new Date('2026-09-01T00:00:00.000Z');
    const output = redactDeep({ at }, filters) as { at: Date };
    expect(output.at).toBeInstanceOf(Date);
    expect(output.at.toISOString()).toBe(at.toISOString());
  });

  it('summarizes Map and Set instead of walking entries', () => {
    const output = redactDeep({
      data: {
        map: new Map([['password', 'hunter2']]),
        set: new Set([1, 2]),
      },
    }, filters) as { data: { map: string; set: string } };

    expect(output.data.map).toBe('[Map size=1]');
    expect(output.data.set).toBe('[Set size=2]');
  });

  it('replaces a throwing getter with [unserializable]', () => {
    const obj: Record<string, unknown> = {};
    Object.defineProperty(obj, 'bad', {
      enumerable: true,
      get(): never {
        throw new Error('nope');
      },
    });

    const output = redactDeep({ data: obj }, filters) as { data: { bad: string } };
    expect(output.data.bad).toBe('[unserializable]');
  });

  it('does not run value filters on objects via String()', () => {
    const boxed: { toString: () => string } = {
      toString: () => '4111111111111111',
    };
    const output = redactDeep({ data: { boxed } }, [new CreditCardLoggerFilter()]) as {
      data: { boxed: Record<string, unknown> };
    };

    expect(output.data.boxed).not.toBe('>>> REDACTED <<<');
    expect(output.data.boxed).not.toBe('4111111111111111');
  });

  it('does not short-circuit a container when a value filter stringifies it', () => {
    const stringifyFilter = {
      redact({ value }: { value?: unknown }): unknown {
        return String(value);
      },
    };

    const output = redactDeep({
      data: { items: [1, 2] },
    }, [stringifyFilter]) as { data: { items: string[] } };

    expect(output.data.items).toEqual(['1', '2']);
  });

  it('accepts a replaced object subtree from a name filter', () => {
    const replaceTree = {
      redact({ fieldName, value }: { fieldName?: string; value?: unknown }): unknown {
        if (fieldName === 'secretBlob') {
          return { gone: true };
        }
        return value;
      },
    };

    const output = redactDeep({
      data: { secretBlob: { password: 'hunter2' }, avid: 'av_1' },
    }, [replaceTree]) as { data: { secretBlob: { gone: boolean }; avid: string } };

    expect(output.data.secretBlob).toEqual({ gone: true });
    expect(output.data.avid).toBe('av_1');
  });

  it('stringifies bigint leaves', () => {
    const output = redactDeep({ data: { n: 10n } }, filters) as { data: { n: string } };
    expect(output.data.n).toBe('10');
  });

  it('clones without filters and still walks structure', () => {
    const input = { msg: 'ok', data: { avid: 'av_1' } };
    const output = redactDeep(input, []);
    expect(output).toEqual(input);
    expect(output).not.toBe(input);
  });

  it('redacts PAN object keys at the top level and when nested', () => {
    const pan: string = '4111111111111111';
    const output = redactDeep({
      data: {
        [pan]: 'acct',
        nested: { [pan]: 'x' },
      },
    }, filters) as {
      data: Record<string, unknown> & { nested: Record<string, unknown> };
    };

    expect(JSON.stringify(output)).not.toContain(pan);
    expect(output.data['>>> REDACTED <<<']).toBe('acct');
    expect(output.data.nested['>>> REDACTED <<<']).toBe('x');
  });

  it('keeps both entries when two PAN keys redact to the same text', () => {
    const output = redactDeep({
      data: {
        '4111111111111111': 'first',
        '4012888888881881': 'second',
        '4222222222222': 'third',
      },
    }, filters) as { data: Record<string, unknown> };

    const values: unknown[] = Object.values(output.data);
    expect(values).toContain('first');
    expect(values).toContain('second');
    expect(values).toContain('third');
    expect(JSON.stringify(output)).not.toContain('4111111111111111');
    expect(JSON.stringify(output)).not.toContain('4012888888881881');
    expect(JSON.stringify(output)).not.toContain('4222222222222');
  });

  it('does not let a __proto__ key replace the walked object prototype', () => {
    const input: unknown = JSON.parse('{"__proto__":{"polluted":true},"ok":1}');
    const output = redactDeep(input, filters) as { ok: number; polluted?: boolean };

    expect(output.ok).toBe(1);
    expect(output.polluted).toBeUndefined();
    expect(Object.getPrototypeOf(output)).not.toEqual({ polluted: true });
    expect(Object.prototype).not.toHaveProperty('polluted');
  });

  it('preserves UUID-shaped awsRequestId and correlationId', () => {
    const requestId: string = '6f7a439b-e384-47c3-a904-786545718961';
    const output = redactDeep({
      msg: 'application created',
      awsRequestId: requestId,
      correlationId: requestId,
      data: { applicationId: '0d9a330c-aa10-4cc4-b175-ef0fa9d10040' },
    }, filters) as {
      awsRequestId: string;
      correlationId: string;
      data: { applicationId: string };
    };

    expect(output.awsRequestId).toBe(requestId);
    expect(output.correlationId).toBe(requestId);
    expect(output.data.applicationId).toBe('0d9a330c-aa10-4cc4-b175-ef0fa9d10040');
  });
});
