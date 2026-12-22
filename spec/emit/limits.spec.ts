import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, SensitiveNameLoggerFilter } from '../../src';
import { stringifyLogLine } from '../../src/emit/format';
import { parseMaxBytes, serializeWithinMaxBytes, TRUNCATED_FALLBACK_LINE } from '../../src/emit/limits';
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

function compact(statement: unknown): string {
  return JSON.stringify(statement);
}

function compactBytes(statement: unknown): number {
  return Buffer.byteLength(compact(statement), 'utf8');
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

  describe('serializeWithinMaxBytes', () => {
    it('returns the serialized statement when under the cap', () => {
      const statement: LoggerStatement = envelope({ msg: 'provider accepted' });
      expect(serializeWithinMaxBytes(statement, 10_000, compact)).toBe(compact(statement));
    });

    it('drops data and sets _truncated when over the cap', () => {
      const statement: LoggerStatement = envelope({
        msg: 'ok',
        data: { pad: 'x'.repeat(2000) },
      });
      const maxBytes: number = compactBytes(envelope({ msg: 'ok' })) + 40;
      const line: string = serializeWithinMaxBytes(statement, maxBytes, compact);
      const capped: { _truncated?: boolean; data?: unknown; msg?: string } = JSON.parse(line) as {
        _truncated?: boolean;
        data?: unknown;
        msg?: string;
      };

      expect(capped._truncated).toBe(true);
      expect(capped.data).toBeUndefined();
      expect(capped.msg).toBe('ok');
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(maxBytes);
      expect(() => JSON.parse(line)).not.toThrow();
    });

    it('strips stacks on errs as well as err', () => {
      const statement: LoggerStatement = envelope({
        msg: 'capture failed',
        errs: [
          { type: 'Error', message: 'first', stack: 's'.repeat(4000) } as Error,
          { type: 'Error', message: 'second', stack: 's'.repeat(4000) } as Error,
        ],
      });
      const withoutStacks: LoggerStatement = envelope({
        msg: 'capture failed',
        errs: [
          { type: 'Error', message: 'first' } as Error,
          { type: 'Error', message: 'second' } as Error,
        ],
        _truncated: true,
      });
      const maxBytes: number = compactBytes(withoutStacks) + 16;
      const line: string = serializeWithinMaxBytes(statement, maxBytes, compact);
      const capped: { errs?: Array<{ message?: string; stack?: string }> } = JSON.parse(line) as {
        errs?: Array<{ message?: string; stack?: string }>;
      };

      expect(capped.errs).toHaveLength(2);
      expect(capped.errs?.[0]?.message).toBe('first');
      expect(capped.errs?.[1]?.message).toBe('second');
      expect(capped.errs?.[0]?.stack).toBeUndefined();
      expect(capped.errs?.[1]?.stack).toBeUndefined();
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(maxBytes);
    });

    it('keeps primitive entries in errs while stripping stacks', () => {
      const statement: LoggerStatement = envelope({
        msg: 'capture failed',
        errs: [
          'plain failure',
          { type: 'Error', message: 'second', stack: 's'.repeat(4000) },
        ] as unknown as Error[],
      });
      const line: string = serializeWithinMaxBytes(statement, 220, compact);
      const capped: { errs?: unknown[]; _truncated?: boolean } = JSON.parse(line) as {
        errs?: unknown[];
        _truncated?: boolean;
      };

      expect(capped._truncated).toBe(true);
      expect(capped.errs?.[0]).toBe('plain failure');
      expect(capped.errs?.[1]).toMatchObject({ type: 'Error', message: 'second' });
      expect((capped.errs?.[1] as { stack?: string }).stack).toBeUndefined();
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(220);
    });

    it('strips err stacks before shrinking msg', () => {
      const statement: LoggerStatement = envelope({
        msg: 'capture failed',
        err: { type: 'Error', message: 'failed', stack: 's'.repeat(4000) } as Error,
      });
      const withoutStack: LoggerStatement = envelope({
        msg: 'capture failed',
        err: { type: 'Error', message: 'failed' } as Error,
        _truncated: true,
      });
      const maxBytes: number = compactBytes(withoutStack) + 8;
      const line: string = serializeWithinMaxBytes(statement, maxBytes, compact);
      const capped: {
        err?: { type?: string; message?: string; stack?: string };
        msg?: string;
      } = JSON.parse(line) as {
        err?: { type?: string; message?: string; stack?: string };
        msg?: string;
      };

      expect(capped.msg).toBe('capture failed');
      expect(capped.err?.type).toBe('Error');
      expect(capped.err?.message).toBe('failed');
      expect(capped.err?.stack).toBeUndefined();
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(maxBytes);
    });

    it('truncates msg after data is gone when still over the cap', () => {
      const statement: LoggerStatement = envelope({
        msg: 'm'.repeat(2000),
      });
      const line: string = serializeWithinMaxBytes(statement, 180, compact);
      const capped: { _truncated?: boolean; msg?: string } = JSON.parse(line) as {
        _truncated?: boolean;
        msg?: string;
      };

      expect(capped._truncated).toBe(true);
      expect(capped.msg).toBeDefined();
      expect((capped.msg ?? '').length).toBeLessThan(2000);
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(180);
    });

    it('emits a minimal envelope when err still overflows after dropping data and shrinking msg', () => {
      const statement: LoggerStatement = envelope({
        msg: 'hi',
        data: { pad: 'x'.repeat(4000) },
        err: { message: 'f'.repeat(4000), stack: 's'.repeat(4000) } as Error,
      });
      const line: string = serializeWithinMaxBytes(statement, 160, compact);
      const capped: unknown = JSON.parse(line);

      expect(capped).toEqual({
        fmt: MUTS_LOG_FORMAT,
        name: 'pay',
        level: 'info',
        msg: '[truncated]',
        _truncated: true,
        at: statement.at.toISOString(),
      });
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(160);
    });

    it('keeps bound context fields on the minimal envelope', () => {
      const statement: LoggerStatement = envelope({
        msg: 'hi',
        awsRequestId: 'aws-ctx-1',
        correlationId: 'corr-ctx-2',
        service: 'payments',
        environment: 'production',
        data: { pad: 'x'.repeat(4000) },
        err: { message: 'f'.repeat(4000), stack: 's'.repeat(4000) } as Error,
      });
      const line: string = serializeWithinMaxBytes(statement, 220, compact);
      const capped: Record<string, unknown> = JSON.parse(line) as Record<string, unknown>;

      expect(capped.msg).toBe('[truncated]');
      expect(capped.awsRequestId).toBe('aws-ctx-1');
      expect(capped.correlationId).toBe('corr-ctx-2');
      expect(capped.service).toBe('payments');
      expect(capped.environment).toBe('production');
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(220);
    });

    it('keeps an oversize err path at or under maxBytes', () => {
      const statement: LoggerStatement = envelope({
        msg: 'boom',
        err: { type: 'Error', message: 'e'.repeat(8000), stack: 's'.repeat(8000) } as Error,
      });
      const line: string = serializeWithinMaxBytes(statement, 200, compact);
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(200);
      expect(() => JSON.parse(line)).not.toThrow();
    });

    it('measures the pretty emitted line, not compact JSON only', () => {
      vi.stubEnv('LOG_PRETTY', '1');
      const statement: LoggerStatement = envelope({
        msg: 'ok',
        data: { pad: 'x'.repeat(400) },
      });
      const compactSize: number = compactBytes(statement);
      expect(Buffer.byteLength(stringifyLogLine(statement), 'utf8')).toBeGreaterThan(compactSize);

      const maxBytes: number = compactSize;
      const line: string = serializeWithinMaxBytes(statement, maxBytes, stringifyLogLine);

      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(maxBytes);
      expect(JSON.parse(line)._truncated).toBe(true);
    });

    it('shortens name when the minimal envelope still overflows', () => {
      const longName: string = 'n'.repeat(80);
      const statement: LoggerStatement = envelope({
        name: longName,
        msg: 'hi',
        err: { message: 'f'.repeat(4000), stack: 's'.repeat(4000) } as Error,
      });
      const fullEnvelope: Record<string, unknown> = {
        fmt: statement.fmt,
        name: longName,
        level: statement.level,
        msg: '[truncated]',
        _truncated: true,
        at: statement.at,
      };
      const maxBytes: number = compactBytes(fullEnvelope) - 24;
      const line: string = serializeWithinMaxBytes(statement, maxBytes, compact);
      const capped: { name?: string; msg?: string; _truncated?: boolean } = JSON.parse(line) as {
        name?: string;
        msg?: string;
        _truncated?: boolean;
      };

      expect(capped._truncated).toBe(true);
      expect(capped.msg).toBe('[truncated]');
      expect((capped.name ?? '').length).toBeLessThan(longName.length);
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(maxBytes);
    });

    it('emits the fallback at or under maxBytes when the cap is the fallback size', () => {
      const statement: LoggerStatement = envelope({
        name: 'n'.repeat(200),
        msg: 'm'.repeat(200),
        data: { pad: 'x'.repeat(200) },
      });
      const maxBytes: number = Buffer.byteLength(TRUNCATED_FALLBACK_LINE, 'utf8');
      const line: string = serializeWithinMaxBytes(statement, maxBytes, stringifyLogLine);

      expect(line).toBe(TRUNCATED_FALLBACK_LINE);
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(maxBytes);
    });

    it('still emits the fallback when maxBytes is smaller than the fallback', () => {
      const statement: LoggerStatement = envelope({ msg: 'm'.repeat(200) });
      const line: string = serializeWithinMaxBytes(statement, 5, compact);
      expect(line).toBe(TRUNCATED_FALLBACK_LINE);
    });

    it('measures UTF-8 bytes, not character length', () => {
      const statement: LoggerStatement = envelope({
        msg: '😀'.repeat(20),
      });
      const compactLine: string = compact(statement);
      const charLength: number = compactLine.length;
      const utf8Bytes: number = Buffer.byteLength(compactLine, 'utf8');
      expect(utf8Bytes).toBeGreaterThan(charLength);

      const floor: number = compactBytes({
        ...statement,
        msg: '',
        _truncated: true,
      });
      expect(charLength).toBeGreaterThan(floor);

      const line: string = serializeWithinMaxBytes(statement, charLength, compact);
      const capped: { _truncated?: boolean; msg?: string } = JSON.parse(line) as {
        _truncated?: boolean;
        msg?: string;
      };
      expect(capped._truncated).toBe(true);
      expect(capped.msg).not.toBe(statement.msg);
      expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(charLength);
    });

    it('redacts a large secret before the size check', () => {
      const secret: string = `secret-${'x'.repeat(4000)}`;
      const sealed: LoggerStatement = sealLogStatement(envelope({
        msg: 'login',
        data: { password: secret },
      }), [new SensitiveNameLoggerFilter(), new CreditCardLoggerFilter()]);

      expect(JSON.stringify(sealed)).not.toContain(secret);
      const redactedBytes: number = compactBytes(sealed);
      const line: string = serializeWithinMaxBytes(sealed, redactedBytes + 16, compact);

      expect(line).toBe(compact(sealed));
    });
  });
});
