import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService, MUTS } from '../../src';
import { resetEmitStateForTests, stringifyLogLine } from '../../src/emit/format';
import { MUTS_LOG_FORMAT } from '../../src/packageMeta';

describe('emit/alc JSON mode matrix', () => {
  beforeEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([
    { pretty: undefined, label: 'compact default' },
    { pretty: '0', label: 'LOG_PRETTY=0' },
    { pretty: '1', label: 'LOG_PRETTY=1' },
  ])('emits parseable JSON for $label', ({ pretty }) => {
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

  it('writes context fields as top-level JSON keys through MUTS.run', () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);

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

    const bootLine: string = String(consoleLogSpy.mock.calls[0]?.[0]);
    const logLine: string = String(consoleLogSpy.mock.calls[1]?.[0]);
    expect(JSON.parse(bootLine)).toMatchObject({ fmt: MUTS_LOG_FORMAT });

    const parsed: Record<string, unknown> = JSON.parse(logLine) as Record<string, unknown>;
    expect(parsed.awsRequestId).toBe('aws-req-99');
    expect(parsed.correlationId).toBe('corr-88');
    expect(parsed.service).toBe('transaction-authorize');
    expect(parsed.environment).toBe('development');
    expect(parsed.msg).toBe('payment settled');
    expect(typeof parsed.data).toBe('object');
  });
});
