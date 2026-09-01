import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService, MUTS } from '../src';
import { resetEmfWarningsForTests } from '../src/emit/emf';
import { resetEmitStateForTests } from '../src/emit/format';
import { resetSamplingForTests } from '../src/emit/sampling';

describe('MUTS facade', () => {
  beforeEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    resetSamplingForTests();
    resetEmfWarningsForTests();
    MUTS.resetMetricsForTests();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    resetSamplingForTests();
    resetEmfWarningsForTests();
    MUTS.resetMetricsForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('logger() returns the same instance as LoggerService.named for a string name', () => {
    const fromMuts = MUTS.logger('SettleService');
    const fromService = LoggerService.named('SettleService');
    expect(fromMuts).toBe(fromService);
  });

  it('metrics() emits one EMF line on stdout', () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    MUTS.run(
      {
        service: 'payments',
        environment: 'production',
      },
      () => {
        MUTS.metrics('SettleService').count('settle.retry', 3);
      },
    );

    expect(consoleLogSpy).toHaveBeenCalledTimes(1);
    const emfLine: string = String(consoleLogSpy.mock.calls[0]?.[0]);
    const parsed: Record<string, unknown> = JSON.parse(emfLine) as Record<string, unknown>;
    expect(parsed['settle.retry']).toBe(3);
    expect(parsed.service).toBe('payments');
    expect(parsed.environment).toBe('production');
    expect(parsed.name).toBe('SettleService');
    expect(parsed._aws).toBeDefined();
  });

  it('metrics() falls back when METRICS_NAMESPACE is invalid', () => {
    vi.stubEnv('METRICS_NAMESPACE', 'Authvia/Payments');
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    MUTS.run({ service: 'payments', environment: 'production' }, () => {
      MUTS.metrics('SettleService').count('settle.retry', 1);
    });

    const emfLine: string = String(consoleLogSpy.mock.calls[0]?.[0]);
    const parsed: Record<string, unknown> = JSON.parse(emfLine) as Record<string, unknown>;
    const aws: { CloudWatchMetrics: { Namespace: string }[] } = (
      parsed._aws as { CloudWatchMetrics: { Namespace: string }[] }
    );
    expect(aws.CloudWatchMetrics[0]?.Namespace).toBe('Authvia/Payments');
  });

  it('ignores non-finite count values', () => {
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    MUTS.run({ service: 'payments' }, () => {
      MUTS.metrics('SettleService').count('settle.retry', Number.NaN);
    });

    expect(consoleLogSpy).not.toHaveBeenCalled();
  });
});
