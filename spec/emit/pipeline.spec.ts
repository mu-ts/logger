import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, MUTS } from '../../src';
import { applyAdornments, mergeRequestContext, RESERVED_ADORNMENT_KEYS, sealLogStatement } from '../../src/emit/pipeline';
import * as redact from '../../src/emit/redact';
import type { LoggerStatement } from '../../src/interfaces/LoggerStatement';
import { MUTS_LOG_FORMAT } from '../../src/packageMeta';

describe('emit/pipeline', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('mergeRequestContext', () => {
    it('returns the same statement when no ALS context is bound', () => {
      const statement: LoggerStatement = {
        name: 'pay',
        level: 'info',
        at: new Date(),
      };
      expect(mergeRequestContext(statement)).toBe(statement);
    });

    it('merges ALS context fields onto the statement', () => {
      MUTS.run(
        {
          awsRequestId: 'aws-1',
          correlationId: 'corr-2',
          service: 'payments',
          environment: 'production',
        },
        () => {
          const merged: LoggerStatement = mergeRequestContext({
            name: 'pay',
            level: 'info',
            at: new Date(),
          });
          expect(merged.awsRequestId).toBe('aws-1');
          expect(merged.correlationId).toBe('corr-2');
          expect(merged.service).toBe('payments');
          expect(merged.environment).toBe('production');
        },
      );
    });
  });

  describe('applyAdornments', () => {
    it('returns the same statement when adornments are omitted', () => {
      const statement: LoggerStatement = {
        name: 'pay',
        level: 'info',
        at: new Date(),
      };
      expect(applyAdornments(statement)).toBe(statement);
    });

    it('skips reserved keys and never overwrites core fields', () => {
      const statement: LoggerStatement = {
        name: 'pay',
        level: 'info',
        fmt: MUTS_LOG_FORMAT,
        msg: 'provider accepted',
        func: 'settle()',
        at: new Date(),
      };

      const adorned: LoggerStatement & Record<string, string> = applyAdornments(statement, {
        level: 'trace',
        fmt: 'hacked',
        name: 'other',
        msg: 'nope',
        func: 'other()',
        svc: 'payments',
      }) as LoggerStatement & Record<string, string>;

      expect(adorned.level).toBe('info');
      expect(adorned.fmt).toBe(MUTS_LOG_FORMAT);
      expect(adorned.name).toBe('pay');
      expect(adorned.msg).toBe('provider accepted');
      expect(adorned.func).toBe('settle()');
      expect(adorned.svc).toBe('payments');
    });

    it('lists the reserved core keys', () => {
      expect(RESERVED_ADORNMENT_KEYS.has('level')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('clazz')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('data')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('err')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('errs')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('at')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('_truncated')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('awsRequestId')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('correlationId')).toBe(true);
      expect(RESERVED_ADORNMENT_KEYS.has('traceId')).toBe(true);
    });
  });

  describe('sealLogStatement', () => {
    it('redacts the full statement including a string-like at field', () => {
      const sealed: LoggerStatement = sealLogStatement({
        name: 'pay',
        level: 'info',
        fmt: MUTS_LOG_FORMAT,
        msg: 'ok',
        at: '4111111111111111' as unknown as Date,
      }, [new CreditCardLoggerFilter()]);

      expect(String(sealed.at)).toBe('>>> REDACTED <<<');
      expect(sealed.msg).toBe('ok');
    });

    it('preserves context fields when redaction throws', () => {
      vi.spyOn(redact, 'redactDeep').mockImplementationOnce(() => {
        throw new Error('boom');
      });

      const at: Date = new Date();
      const sealed: LoggerStatement = sealLogStatement({
        name: 'pay',
        level: 'warn',
        fmt: MUTS_LOG_FORMAT,
        msg: 'should not leak',
        func: 'settle()',
        at,
        awsRequestId: 'aws-99',
        correlationId: 'corr-88',
        service: 'payments',
        environment: 'integration',
      });

      expect(sealed).toEqual({
        fmt: MUTS_LOG_FORMAT,
        name: 'pay',
        level: 'warn',
        msg: 'log serialization failed',
        func: 'settle()',
        at,
        awsRequestId: 'aws-99',
        correlationId: 'corr-88',
        service: 'payments',
        environment: 'integration',
      });
    });

    it('preserves the envelope when redaction throws', () => {
      vi.spyOn(redact, 'redactDeep').mockImplementationOnce(() => {
        throw new Error('boom');
      });

      const at: Date = new Date();
      const sealed: LoggerStatement = sealLogStatement({
        name: 'pay',
        level: 'warn',
        fmt: MUTS_LOG_FORMAT,
        msg: 'should not leak',
        func: 'settle()',
        at,
      });

      expect(sealed).toEqual({
        fmt: MUTS_LOG_FORMAT,
        name: 'pay',
        level: 'warn',
        msg: 'log serialization failed',
        func: 'settle()',
        at,
      });
    });

    it('uses a fresh Date when at is not a Date on failure', () => {
      vi.spyOn(redact, 'redactDeep').mockImplementationOnce(() => {
        throw new Error('boom');
      });

      const sealed: LoggerStatement = sealLogStatement({
        name: 'pay',
        level: 'error',
        at: 'not-a-date' as unknown as Date,
      });

      expect(sealed.at).toBeInstanceOf(Date);
      expect(sealed.msg).toBe('log serialization failed');
    });
  });
});
