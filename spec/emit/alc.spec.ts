import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService, MUTS } from '../../src';
import { isAlcJsonMode, shouldEmitAlcObject } from '../../src/emit/alc';
import { resetEmitStateForTests, stringifyLogLine } from '../../src/emit/format';
import { resetResolveSinkForTests, resolveEmitSink } from '../../src/emit/resolveSink';
import { ConsoleEmitSink } from '../../src/emit/sinks/ConsoleEmitSink';
import { MUTS_LOG_FORMAT } from '../../src/packageMeta';

function asRecord(arg: unknown): Record<string, unknown> {
  if (typeof arg === 'string') {
    return JSON.parse(arg) as Record<string, unknown>;
  }
  return arg as Record<string, unknown>;
}

function simulatedAlcEnvelope(arg: unknown): {
  timestamp: string;
  level: string;
  requestId: string;
  message: unknown;
} {
  return {
    timestamp: '2026-09-01T12:00:00.000Z',
    level: 'INFO',
    requestId: 'aws-req-99',
    message: typeof arg === 'string' ? arg : arg,
  };
}

describe('emit/alc', () => {
  beforeEach(() => {
    resetEmitStateForTests();
    resetResolveSinkForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    resetEmitStateForTests();
    resetResolveSinkForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('isAlcJsonMode / shouldEmitAlcObject', () => {
    it('accepts JSON casing and whitespace', () => {
      vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', ' JSON ');
      expect(isAlcJsonMode()).toBe(true);
      expect(shouldEmitAlcObject()).toBe(true);
      vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'json');
      expect(isAlcJsonMode()).toBe(true);
    });

    it('is false for Text and unset', () => {
      expect(isAlcJsonMode()).toBe(false);
      vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'Text');
      expect(isAlcJsonMode()).toBe(false);
    });

    it('honors LOG_ALC_OBJECT=0 kill switch', () => {
      vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
      vi.stubEnv('LOG_ALC_OBJECT', '0');
      expect(isAlcJsonMode()).toBe(true);
      expect(shouldEmitAlcObject()).toBe(false);
    });
  });

  it.each([
    { pretty: undefined, label: 'compact default' },
    { pretty: '0', label: 'LOG_PRETTY=0' },
    { pretty: '1', label: 'LOG_PRETTY=1' },
  ])('emits parseable JSON for $label without ALC', ({ pretty }) => {
    if (pretty !== undefined) {
      vi.stubEnv('LOG_PRETTY', pretty);
    }

    const line: string = stringifyLogLine({
      fmt: MUTS_LOG_FORMAT,
      name: 'SettleService',
      level: 'info',
      msg: 'payment settled',
      func: 'settle()',
      at: new Date('2026-09-01T12:00:00.000Z'),
    });

    expect(line.startsWith('"')).toBe(false);
    const parsed: Record<string, unknown> = JSON.parse(line) as Record<string, unknown>;
    expect(parsed.fmt).toBe(MUTS_LOG_FORMAT);
    expect(parsed.msg).toBe('payment settled');
  });

  it('writes context fields through MUTS.run as a string line by default', () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const logger = LoggerService.named('SettleService');

    MUTS.run(
      {
        awsRequestId: 'aws-req-99',
        correlationId: 'corr-88',
        service: 'transaction-authorize',
        environment: 'development',
      },
      () => {
        logger.info('settle()', 'payment settled', { avid: 'av_1' });
      },
    );

    const boot = asRecord(consoleLogSpy.mock.calls[0]?.[0]);
    const parsed = asRecord(consoleLogSpy.mock.calls[1]?.[0]);
    expect(boot).toMatchObject({ fmt: MUTS_LOG_FORMAT });
    expect(typeof consoleLogSpy.mock.calls[1]?.[0]).toBe('string');
    expect(parsed.awsRequestId).toBe('aws-req-99');
    expect(parsed.correlationId).toBe('corr-88');
    expect(parsed.service).toBe('transaction-authorize');
    expect(parsed.environment).toBe('development');
    expect(parsed.msg).toBe('payment settled');
    expect(typeof parsed.data).toBe('object');
  });

  it('passes one object to console under ALC JSON with ISO at and round-trip parity', () => {
    vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const logger = LoggerService.named('SettleService');
    MUTS.run(
      {
        awsRequestId: 'aws-req-99',
        correlationId: 'corr-88',
        service: 'transaction-authorize',
        environment: 'development',
      },
      () => {
        logger.info('settle()', 'payment settled', { avid: 'av_1' });
      },
    );

    expect(consoleLogSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    const bootArg = consoleLogSpy.mock.calls[0]?.[0];
    const logArg = consoleLogSpy.mock.calls[1]?.[0];
    expect(consoleLogSpy.mock.calls[0]).toHaveLength(1);
    expect(consoleLogSpy.mock.calls[1]).toHaveLength(1);
    expect(typeof bootArg).toBe('object');
    expect(typeof logArg).toBe('object');

    const parsed = asRecord(logArg);
    expect(parsed.fmt).toBe(MUTS_LOG_FORMAT);
    expect(parsed.msg).toBe('payment settled');
    expect(typeof parsed.at).toBe('string');
    expect(JSON.stringify(logArg)).toBe(JSON.stringify(JSON.parse(JSON.stringify(logArg))));

    const envelope = simulatedAlcEnvelope(logArg);
    expect(typeof envelope.message).toBe('object');
    expect(asRecord(envelope.message).fmt).toBe(MUTS_LOG_FORMAT);
  });

  it('falls back to console when pino is selected under ALC JSON', () => {
    vi.stubEnv('LOG_EMIT_ENGINE', 'pino');
    vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(resolveEmitSink()).toBeInstanceOf(ConsoleEmitSink);
    expect(warnSpy).toHaveBeenCalledWith(
      '@mu-ts/logger: LOG_EMIT_ENGINE=pino with AWS_LAMBDA_LOG_FORMAT=JSON falls back to console so ALC can nest message as an object.',
    );
  });
});
