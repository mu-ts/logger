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
