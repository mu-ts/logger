import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MUTS } from '../../src';
import {
  buildEmfDimensions,
  buildEmfLine,
  resetEmfWarningsForTests,
  resolveEmfNamespace,
  sanitizeEmfMetricName,
  sanitizeEmfNamespace,
} from '../../src/emit/emf';

describe('emit/emf', () => {
  beforeEach(() => {
    resetEmfWarningsForTests();
    MUTS.resetMetricsForTests();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    resetEmfWarningsForTests();
    MUTS.resetMetricsForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('builds a parseable EMF count line with allowlisted dimensions', () => {
    const line: string | undefined = buildEmfLine({
      namespace: 'SettleService',
      metrics: [{ name: 'settle.retry', unit: 'Count', value: 2 }],
      dimensions: {
        name: 'SettleService',
        service: 'payments',
        environment: 'production',
        awsRequestId: 'must-not-emit',
      },
    });

    expect(line).toBeDefined();
    const parsed: Record<string, unknown> = JSON.parse(line ?? '{}') as Record<string, unknown>;
    expect(parsed['settle.retry']).toBe(2);
    expect(parsed.service).toBe('payments');
    expect(parsed.environment).toBe('production');
    expect(typeof parsed.name).toBe('string');
    expect(parsed.awsRequestId).toBeUndefined();
  });

  it('accepts slash namespaces and digit-leading metric names', () => {
    const line: string | undefined = buildEmfLine({
      namespace: 'Authvia/Payments',
      metrics: [{ name: '5xx.rate', unit: 'Count', value: 1 }],
      dimensions: { name: 'SettleService' },
    });

    expect(line).toBeDefined();
    const parsed: Record<string, unknown> = JSON.parse(line ?? '{}') as Record<string, unknown>;
    expect(parsed['5xx.rate']).toBe(1);
    const aws: { CloudWatchMetrics: { Namespace: string }[] } = (
      parsed._aws as { CloudWatchMetrics: { Namespace: string }[] }
    );
    expect(aws.CloudWatchMetrics[0]?.Namespace).toBe('Authvia/Payments');
  });

  it('rejects reserved metric names that collide with dimensions', () => {
    expect(sanitizeEmfMetricName('name')).toBeUndefined();
    expect(sanitizeEmfMetricName('service')).toBeUndefined();
    expect(sanitizeEmfMetricName('_aws')).toBeUndefined();

    const line: string | undefined = buildEmfLine({
      namespace: 'pay',
      metrics: [{ name: 'name', unit: 'Count', value: 9 }],
      dimensions: { name: 'pay' },
    });
    expect(line).toBeUndefined();
  });

  it('warns once when a reserved metric name is rejected', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    buildEmfLine({
      namespace: 'pay',
      metrics: [{ name: 'name', unit: 'Count', value: 1 }],
      dimensions: { name: 'pay' },
    });
    buildEmfLine({
      namespace: 'pay',
      metrics: [{ name: 'name', unit: 'Count', value: 2 }],
      dimensions: { name: 'pay' },
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain('reserved');
  });

  it('resolves invalid METRICS_NAMESPACE to component name with one warning', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const resolved: string = resolveEmfNamespace('not valid namespace!', 'SettleService');
    expect(resolved).toBe('SettleService');
    expect(sanitizeEmfNamespace('Authvia/Payments')).toBe('Authvia/Payments');

    resolveEmfNamespace('not valid namespace!', 'SettleService');
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('returns the trimmed fallback name when that name is not a valid namespace', () => {
    expect(resolveEmfNamespace(undefined, '  bad namespace!  ')).toBe('bad namespace!');
  });

  it('omits blank dimension values', () => {
    const dimensions = buildEmfDimensions('   ');
    expect(dimensions.name).toBeUndefined();

    const line: string | undefined = buildEmfLine({
      namespace: 'pay',
      metrics: [{ name: 'ok', unit: 'Count', value: 1 }],
      dimensions: { name: '  ', service: '' },
    });
    const parsed: Record<string, unknown> = JSON.parse(line ?? '{}') as Record<string, unknown>;
    expect(parsed.name).toBeUndefined();
    expect(parsed.service).toBeUndefined();
  });

  it('truncates oversized dimension values to 256 UTF-8 bytes', () => {
    const longService: string = 's'.repeat(400);
    const line: string | undefined = buildEmfLine({
      namespace: 'pay',
      metrics: [{ name: 'ok', unit: 'Count', value: 1 }],
      dimensions: { name: 'pay', service: longService },
    });

    expect(line).toBeDefined();
    const parsed: Record<string, unknown> = JSON.parse(line ?? '{}') as Record<string, unknown>;
    expect(Buffer.byteLength(String(parsed.service), 'utf8')).toBeLessThanOrEqual(256);
    expect(String(parsed.service).length).toBeLessThan(400);
  });

  it('pulls allowlisted dimensions from ALS context', () => {
    MUTS.run(
      {
        awsRequestId: 'aws-1',
        service: 'transaction-authorize',
        environment: 'integration',
      },
      () => {
        const dimensions = buildEmfDimensions('SettleService');
        expect(dimensions).toEqual({
          name: 'SettleService',
          service: 'transaction-authorize',
          environment: 'integration',
        });
        expect(dimensions.awsRequestId).toBeUndefined();
      },
    );
  });

  it('returns undefined for invalid metric names', () => {
    const line: string | undefined = buildEmfLine({
      namespace: 'pay',
      metrics: [{ name: 'bad name!', unit: 'Count', value: 1 }],
      dimensions: { name: 'pay' },
    });
    expect(line).toBeUndefined();
  });
});
