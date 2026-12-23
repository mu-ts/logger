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
        traceId: 'Root=1-abc;Parent=def;Sampled=1',
      },
      () => {
        const ctx = getRequestContext();
        expect(ctx?.awsRequestId).toBe('aws-123');
        expect(ctx?.correlationId).toBe('corr-456');
        expect(ctx?.service).toBe('transaction-authorize');
        expect(ctx?.environment).toBe('integration');
        expect(ctx?.traceId).toBe('Root=1-abc;Parent=def;Sampled=1');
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

describe('MUTS.runFromLambda', () => {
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

  it('binds awsRequestId, env service/environment, and traceId', () => {
    vi.stubEnv('SERVICE_NAME', 'canary-service');
    vi.stubEnv('STAGE', 'development');
    vi.stubEnv('_X_AMZN_TRACE_ID', 'Root=1-trace;Sampled=1');

    MUTS.runFromLambda({}, { awsRequestId: 'lambda-req-1' }, () => {
      const ctx = getRequestContext();
      expect(ctx?.awsRequestId).toBe('lambda-req-1');
      expect(ctx?.service).toBe('canary-service');
      expect(ctx?.environment).toBe('development');
      expect(ctx?.traceId).toBe('Root=1-trace;Sampled=1');
    });
  });

  it('prefers SERVICE and ENVIRONMENT over SERVICE_NAME and STAGE', () => {
    vi.stubEnv('SERVICE', 'payments');
    vi.stubEnv('SERVICE_NAME', 'ignored');
    vi.stubEnv('ENVIRONMENT', 'production');
    vi.stubEnv('STAGE', 'development');

    MUTS.runFromLambda(undefined, { awsRequestId: 'aws-9' }, () => {
      const ctx = getRequestContext();
      expect(ctx?.service).toBe('payments');
      expect(ctx?.environment).toBe('production');
    });
  });

  it('applies overrides after env defaults', () => {
    vi.stubEnv('SERVICE_NAME', 'from-env');
    vi.stubEnv('STAGE', 'integration');

    MUTS.runFromLambda(
      {},
      { awsRequestId: 'aws-2' },
      () => {
        const ctx = getRequestContext();
        expect(ctx?.awsRequestId).toBe('override-req');
        expect(ctx?.service).toBe('override-service');
        expect(ctx?.correlationId).toBe('corr-1');
        expect(ctx?.environment).toBe('integration');
      },
      {
        awsRequestId: 'override-req',
        service: 'override-service',
        correlationId: 'corr-1',
      },
    );
  });

  it('leaves environment unset when ENVIRONMENT and STAGE are absent', () => {
    vi.stubEnv('ENVIRONMENT', undefined);
    vi.stubEnv('STAGE', undefined);

    expect(process.env.ENVIRONMENT).toBeUndefined();
    expect(process.env.STAGE).toBeUndefined();

    MUTS.runFromLambda({}, { awsRequestId: 'aws-4' }, () => {
      expect(getRequestContext()?.environment).toBeUndefined();
      expect(getRequestContext()?.awsRequestId).toBe('aws-4');
    });
  });

  it('ignores unrecognized STAGE values', () => {
    vi.stubEnv('STAGE', 'staging');

    MUTS.runFromLambda({}, { awsRequestId: 'aws-3' }, () => {
      expect(getRequestContext()?.environment).toBeUndefined();
    });
  });
});
