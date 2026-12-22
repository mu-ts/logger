import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, MUTS } from '../../src';
import { resetEmitStateForTests } from '../../src/emit/format';
import { buildStatement, serializeStatement } from '../../src/emit/statement';
import { MUTS_LOG_FORMAT } from '../../src/packageMeta';

describe('emit/statement', () => {
  afterEach(() => {
    resetEmitStateForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('buildStatement', () => {
    it('merges ALS context and redacts sensitive fields', () => {
      MUTS.run(
        { awsRequestId: 'aws-1', service: 'payments', environment: 'integration' },
        () => {
          const statement = buildStatement(
            'SettleService',
            'info',
            ['settle()', 'accepted', { cardNumber: '4111111111111111' }],
            undefined,
            [new CreditCardLoggerFilter()],
          );
          expect(statement.fmt).toBe(MUTS_LOG_FORMAT);
          expect(statement.name).toBe('SettleService');
          expect(statement.func).toBe('settle()');
          expect(statement.msg).toBe('accepted');
          expect(statement.awsRequestId).toBe('aws-1');
          expect(statement.service).toBe('payments');
          expect(JSON.stringify(statement)).toContain('>>> REDACTED <<<');
          expect(JSON.stringify(statement)).not.toContain('4111111111111111');
        },
      );
    });

    it('serializes human fields first, then at, with fmt last', () => {
      const statement = buildStatement(
        'SettleService',
        'info',
        ['settle()', 'accepted', { avid: 'av_123' }],
        { service: 'payments' },
        undefined,
      );
      const keys: string[] = Object.keys(serializeStatement(statement).value as Record<string, unknown>);
      expect(keys.slice(0, 4)).toEqual(['name', 'func', 'msg', 'data']);
      expect(keys.slice(-2)).toEqual(['at', 'fmt']);
    });

    it('does not throw when a logged object owns constructor: null', () => {
      const poisoned: Record<string, unknown> = JSON.parse('{"constructor":null,"avid":"av_1"}') as Record<string, unknown>;
      expect(() => buildStatement('SettleService', 'info', ['ok', poisoned], undefined, undefined)).not.toThrow();
      const statement = buildStatement('SettleService', 'info', ['ok', poisoned], undefined, undefined);
      expect(statement.msg).toBe('ok');
      expect(statement.data).toMatchObject({ avid: 'av_1' });
    });

    it('does not throw for a null-prototype logged object', () => {
      const bare: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      bare.avid = 'av_1';
      expect(() => buildStatement('SettleService', 'info', ['ok', bare], undefined, undefined)).not.toThrow();
      const statement = buildStatement('SettleService', 'info', ['ok', bare], undefined, undefined);
      expect(statement.data).toMatchObject({ avid: 'av_1' });
    });

    it('keeps Error type from the prototype when own constructor is poisoned', () => {
      const err: Error = new Error('boom');
      Object.defineProperty(err, 'constructor', { value: null, configurable: true });
      expect(() => buildStatement('SettleService', 'error', [err], undefined, undefined)).not.toThrow();
      const statement = buildStatement('SettleService', 'error', [err], undefined, undefined);
      expect(statement.err).toMatchObject({ type: 'Error', message: 'boom' });
    });

    it('does not throw when msg is a non-string object with a broken toString', () => {
      const brokenMsg: { toString: number } = { toString: 0 };
      expect(() => buildStatement(
        'SettleService',
        'info',
        [{ msg: brokenMsg as unknown as string }],
        undefined,
        undefined,
      )).not.toThrow();
    });

    it('uses numeric and boolean msg and func fields as strings', () => {
      const statement = buildStatement(
        'SettleService',
        'info',
        [{ func: 42, msg: true }],
        undefined,
        undefined,
      );
      expect(statement.func).toBe('42');
      expect(statement.msg).toBe('true');
    });

    it('ignores symbol, missing toString, and non-string toString results on msg', () => {
      const symbolMsg = buildStatement(
        'SettleService',
        'info',
        [{ msg: Symbol('hidden') as unknown as string }],
        undefined,
        undefined,
      );
      expect(symbolMsg.msg).toBeUndefined();

      const noToString: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
      const missing = buildStatement(
        'SettleService',
        'info',
        [{ msg: noToString as unknown as string }],
        undefined,
        undefined,
      );
      expect(missing.msg).toBeUndefined();

      const nonString = buildStatement(
        'SettleService',
        'info',
        [{ msg: { toString: () => 7 } as unknown as string }],
        undefined,
        undefined,
      );
      expect(nonString.msg).toBeUndefined();
    });

    it('does not throw when reading toString itself throws', () => {
      const hostile: Record<string, unknown> = {};
      Object.defineProperty(hostile, 'toString', {
        enumerable: false,
        configurable: true,
        get(): never {
          throw new Error('getter boom');
        },
      });
      expect(() => buildStatement(
        'SettleService',
        'info',
        [{ msg: hostile as unknown as string }],
        undefined,
        undefined,
      )).not.toThrow();
    });
  });

  describe('serializeStatement', () => {
    it('emits compact JSON by default', () => {
      const emit = serializeStatement({
        name: 'pay',
        level: 'info',
        msg: 'ok',
        fmt: MUTS_LOG_FORMAT,
        at: new Date('2026-01-01T00:00:00.000Z'),
      });
      expect(emit.line).toContain('"fmt":"muts-v4"');
      expect(emit.line).not.toMatch(/\n\s+"/);
      expect(emit.value).toMatchObject({ fmt: MUTS_LOG_FORMAT, msg: 'ok' });
      expect(JSON.stringify(emit.value)).toBe(emit.line);
    });

    it('pretty-prints when LOG_PRETTY is set', () => {
      vi.stubEnv('LOG_PRETTY', '1');
      const emit = serializeStatement({
        name: 'pay',
        level: 'info',
        msg: 'ok',
        fmt: MUTS_LOG_FORMAT,
        at: new Date('2026-01-01T00:00:00.000Z'),
      });
      expect(emit.line).toContain('\n  "msg"');
    });

    it('forces compact under ALC JSON even when LOG_PRETTY is set', () => {
      vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
      vi.stubEnv('LOG_PRETTY', '1');
      const emit = serializeStatement({
        name: 'pay',
        level: 'info',
        msg: 'ok',
        fmt: MUTS_LOG_FORMAT,
        at: new Date('2026-01-01T00:00:00.000Z'),
      });
      expect(emit.line).not.toMatch(/\n\s+"/);
      expect(JSON.stringify(emit.value)).toBe(emit.line);
    });
  });
});
