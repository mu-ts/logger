import { getRequestContext } from '../context/requestContext';
import { randomUnitFloat } from './randomUnit';

export interface SamplingState {
  rate: number;
  sampled: boolean | undefined;
}

let state: SamplingState = {
  rate: 0,
  sampled: undefined,
};

/**
 * Parse LOG_SAMPLE_RATE. Missing or invalid values become 0 (no elevation).
 * Numeric values outside [0, 1] are invalid.
 */
export function parseSampleRate(raw: string | undefined): number {
  if (raw === undefined) {
    return 0;
  }
  const trimmed: string = raw.trim();
  if (trimmed === '') {
    return 0;
  }
  const parsed: number = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    return 0;
  }
  return parsed;
}

/**
 * One DEBUG sample decision for the given rate in [0, 1].
 */
export function rollSampled(rate: number): boolean {
  if (rate <= 0) {
    return false;
  }
  if (rate >= 1) {
    return true;
  }
  return randomUnitFloat() < rate;
}

/**
 * Roll one invocation-window decision from the current env rate.
 * Prefer MUTS.run() at handler entry. When already inside ALS, updates that store.
 */
export function refreshSampling(): void {
  const rate: number = parseSampleRate(process.env.LOG_SAMPLE_RATE);
  const sampled: boolean = rollSampled(rate);
  const ctx = getRequestContext();
  if (ctx) {
    ctx.debugSampled = sampled;
    return;
  }
  state = {
    rate,
    sampled,
  };
}

/**
 * Current invocation decision. True only when MUTS.run() or refreshSampling() rolled true.
 * Does not roll. Returns false outside ALS until refreshSampling() runs.
 */
export function isDebugSampled(): boolean {
  const ctx = getRequestContext();
  if (ctx) {
    return ctx.debugSampled === true;
  }
  return state.sampled === true;
}

/**
 * Clear the process-wide sample window. Called at MUTS.run() boundaries so legacy
 * state does not leak across warm invocations.
 */
export function clearProcessSamplingState(): void {
  state = {
    rate: 0,
    sampled: undefined,
  };
}

/**
 * Clear the process window so tests start unrolled.
 */
export function resetSamplingForTests(): void {
  clearProcessSamplingState();
}
