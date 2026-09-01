import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService, MUTS } from '../src';
import { getRequestContext } from '../src/context/requestContext';
import { resetEmitStateForTests } from '../src/emit/format';
import * as randomUnitModule from '../src/emit/randomUnit';
import { resetSamplingForTests } from '../src/emit/sampling';

describe('MUTS.run', () => {
  beforeEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    resetSamplingForTests();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    resetSamplingForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('binds context for the invocation', () => {
    MUTS.run(
      {
        awsRequestId: 'aws-123',
        correlationId: 'corr-456',
        service: 'transaction-authorize',
        environment: 'integration',
      },
      () => {
        const ctx = getRequestContext();
        expect(ctx?.awsRequestId).toBe('aws-123');
        expect(ctx?.correlationId).toBe('corr-456');
        expect(ctx?.service).toBe('transaction-authorize');
        expect(ctx?.environment).toBe('integration');
      },
    );
  });

  it('rolls one debugSampled decision per run', () => {
    vi.stubEnv('LOG_SAMPLE_RATE', '0.5');
    const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
    unit.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);

    MUTS.run({ awsRequestId: 'aws-1' }, () => {
      expect(LoggerService.isDebugSampled()).toBe(true);
    });

    MUTS.run({ awsRequestId: 'aws-2' }, () => {
      expect(LoggerService.isDebugSampled()).toBe(false);
    });
  });

  it('does not roll debugSampled on read outside run', () => {
    vi.stubEnv('LOG_SAMPLE_RATE', '1');
    const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
    expect(LoggerService.isDebugSampled()).toBe(false);
    expect(unit).not.toHaveBeenCalled();
  });

  it('bounds oversized context fields at bind time', () => {
    const longId: string = 'c'.repeat(400);
    MUTS.run({ awsRequestId: longId, correlationId: 'ok' }, () => {
      const ctx = getRequestContext();
      expect(ctx?.correlationId).toBe('ok');
      expect(ctx?.awsRequestId).toBeDefined();
      expect(Buffer.byteLength(ctx?.awsRequestId ?? '', 'utf8')).toBeLessThanOrEqual(256);
      expect((ctx?.awsRequestId ?? '').length).toBeLessThan(400);
    });
  });

  it('does not expose debugSampled on emitted log lines', () => {
    vi.stubEnv('LOG_SAMPLE_RATE', '1');
    const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);

    const logger = LoggerService.named('SettleService');
    MUTS.run({ awsRequestId: 'aws-1', service: 'pay' }, () => {
      logger.info('settle()', 'payment settled');
    });

    const logLine: string = String(consoleLogSpy.mock.calls[1]?.[0]);
    const parsed: Record<string, unknown> = JSON.parse(logLine) as Record<string, unknown>;
    expect(parsed.debugSampled).toBeUndefined();
  });

  it('propagates context through async work', async () => {
    await MUTS.run({ awsRequestId: 'async-req' }, async () => {
      await Promise.resolve();
      expect(getRequestContext()?.awsRequestId).toBe('async-req');
    });
  });
});
