import { contextFromLambda, type LambdaInvokeContext } from './context/lambdaContext';
import type { RequestContext, RequestContextInput } from './context/requestContext';
import { normalizeRequestContextInput, runWithRequestContext } from './context/requestContext';
import { clearProcessSamplingState, parseSampleRate, rollSampled } from './emit/sampling';
import type { Logger } from './interfaces/Logger';
import type { LoggerConfig } from './interfaces/LoggerConfig';
import type { Metrics } from './interfaces/Metrics';
import { LoggerService } from './LoggerService';
import { EmfMetrics } from './metrics/EmfMetrics';

/**
 * Multi-signal facade: logs, metrics, and request context.
 */
export class MUTS {
  private static metricsCache: Record<string, Metrics> = {};

  /**
   * Named logger. Alias for LoggerService.named().
   */
  public static logger(name: string | LoggerConfig): Logger {
    return LoggerService.named(name);
  }

  /**
   * Thin EMF metrics writer for this component name.
   */
  public static metrics(name: string): Metrics {
    const key: string = name.toLowerCase();
    let metrics: Metrics | undefined = MUTS.metricsCache[key];
    if (!metrics) {
      metrics = new EmfMetrics(name);
      MUTS.metricsCache[key] = metrics;
    }
    return metrics;
  }

  /**
   * Clear metrics cache between tests.
   */
  public static resetMetricsForTests(): void {
    MUTS.metricsCache = {};
  }

  /**
   * Bind request context and roll one DEBUG sample for this invocation.
   * Call at Lambda handler entry. Context fields appear on every log line.
   */
  public static run<T>(context: RequestContextInput, fn: () => T): T {
    clearProcessSamplingState();
    try {
      const rate: number = parseSampleRate(process.env.LOG_SAMPLE_RATE);
      const normalized: RequestContextInput = normalizeRequestContextInput(context);
      const fullContext: RequestContext = {
        ...normalized,
        debugSampled: rollSampled(rate),
      };
      return runWithRequestContext(fullContext, fn);
    } finally {
      clearProcessSamplingState();
    }
  }

  /**
   * Bind context from Lambda invoke context and process env, then run fn.
   * Fills awsRequestId, service, environment, and traceId. Does not read authorizer claims.
   */
  public static runFromLambda<T>(
    event: unknown,
    lambdaContext: LambdaInvokeContext | undefined,
    fn: () => T,
    overrides?: Partial<RequestContextInput>,
  ): T {
    return MUTS.run(contextFromLambda(event, lambdaContext, overrides), fn);
  }
}
