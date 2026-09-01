import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, SensitiveNameLoggerFilter } from '../../src';
import { capLogStatement, parseMaxBytes } from '../../src/emit/limits';
import { sealLogStatement } from '../../src/emit/pipeline';
import type { LoggerStatement } from '../../src/interfaces/LoggerStatement';
import { MUTS_LOG_FORMAT } from '../../src/packageMeta';

function envelope(overrides: Partial<LoggerStatement> = {}): LoggerStatement {
  return {
    fmt: MUTS_LOG_FORMAT,
    name: 'pay',
    level: 'info',
    msg: 'ok',
    at: new Date('2020-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function lineBytes(statement: LoggerStatement): number {
  return Buffer.byteLength(JSON.stringify(statement), 'utf8');
}

describe('emit/limits', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('parseMaxBytes', () => {
    it('returns undefined when missing, invalid, or not a positive integer', () => {
      expect(parseMaxBytes(undefined)).toBeUndefined();
      expect(parseMaxBytes('')).toBeUndefined();
      expect(parseMaxBytes('nope')).toBeUndefined();
      expect(parseMaxBytes('1.5')).toBeUndefined();
      expect(parseMaxBytes('0')).toBeUndefined();
      expect(parseMaxBytes('-10')).toBeUndefined();
    });

    it('accepts a positive integer', () => {
      expect(parseMaxBytes('256')).toBe(256);
      expect(parseMaxBytes('  80  ')).toBe(80);
    });
  });

  describe('capLogStatement', () => {
    it('returns the same statement when under the cap', () => {
      const statement: LoggerStatement = envelope({ msg: 'provider accepted' });
      expect(capLogStatement(statement, 10_000)).toBe(statement);
      expect(statement._truncated).toBeUndefined();
    });

    it('drops data and sets _truncated when over the cap', () => {
      const statement: LoggerStatement = envelope({
        msg: 'ok',
        data: { pad: 'x'.repeat(2000) },
      });
      const maxBytes: number = lineBytes(envelope({ msg: 'ok' })) + 40;
      const capped: LoggerStatement = capLogStatement(statement, maxBytes);

      expect(capped._truncated).toBe(true);
      expect(capped.data).toBeUndefined();
      expect(capped.msg).toBe('ok');
      expect(lineBytes(capped)).toBeLessThanOrEqual(maxBytes);
      expect(() => JSON.parse(JSON.stringify(capped))).not.toThrow();
    });

    it('truncates msg after data is gone when still over the cap', () => {
      const statement: LoggerStatement = envelope({
        msg: 'm'.repeat(2000),
      });
      const capped: LoggerStatement = capLogStatement(statement, 180);

      expect(capped._truncated).toBe(true);
      expect(capped.msg).toBeDefined();
      expect((capped.msg ?? '').length).toBeLessThan(2000);
      expect(lineBytes(capped)).toBeLessThanOrEqual(180);
    });

    it('emits a minimal envelope when err still overflows after dropping data and shrinking msg', () => {
      const statement: LoggerStatement = envelope({
        msg: 'hi',
        data: { pad: 'x'.repeat(4000) },
        err: { message: 'failed', stack: 's'.repeat(4000) } as Error,
      });
      const capped: LoggerStatement = capLogStatement(statement, 160);

      expect(capped).toEqual({
        fmt: MUTS_LOG_FORMAT,
        name: 'pay',
        level: 'info',
        msg: '[truncated]',
        _truncated: true,
        at: statement.at,
      });
      expect(() => JSON.parse(JSON.stringify(capped))).not.toThrow();
    });

    it('measures UTF-8 bytes, not character length', () => {
      const statement: LoggerStatement = envelope({
        msg: '😀'.repeat(20),
      });
      const compact: string = JSON.stringify(statement);
      const charLength: number = compact.length;
      const utf8Bytes: number = Buffer.byteLength(compact, 'utf8');
      expect(utf8Bytes).toBeGreaterThan(charLength);

      const floor: number = lineBytes({
        ...statement,
        msg: '',
        _truncated: true,
      });
      expect(charLength).toBeGreaterThan(floor);

      const capped: LoggerStatement = capLogStatement(statement, charLength);
      expect(capped._truncated).toBe(true);
      expect(capped.msg).not.toBe(statement.msg);
      expect(lineBytes(capped)).toBeLessThanOrEqual(charLength);
    });

    it('redacts a large secret before the size check', () => {
      const secret: string = `secret-${'x'.repeat(4000)}`;
      const sealed: LoggerStatement = sealLogStatement(envelope({
        msg: 'login',
        data: { password: secret },
      }), [new SensitiveNameLoggerFilter(), new CreditCardLoggerFilter()]);

      expect(JSON.stringify(sealed)).not.toContain(secret);
      const redactedBytes: number = lineBytes(sealed);
      const capped: LoggerStatement = capLogStatement(sealed, redactedBytes + 16);

      expect(capped._truncated).toBeUndefined();
      expect(capped).toBe(sealed);
    });
  });
});
