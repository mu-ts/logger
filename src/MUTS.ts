import type { RequestContext, RequestContextInput } from './context/requestContext';
import { normalizeRequestContextInput, runWithRequestContext } from './context/requestContext';
import { clearProcessSamplingState, parseSampleRate, rollSampled } from './emit/sampling';

/**
 * Multi-signal facade entry point. Phase 4 exports run() only.
 * logger() and metrics() ship in a later beta.
 */
export class MUTS {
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
}
