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
 * Roll one invocation-window decision from the current env rate.
 */
export function refreshSampling(): void {
  const rate: number = parseSampleRate(process.env.LOG_SAMPLE_RATE);
  state = {
    rate,
    // eslint-disable-next-line sonarjs/pseudo-random -- invocation-window sample, not a secret
    sampled: Math.random() < rate,
  };
}

/**
 * Current window decision. Lazy-rolls once if refreshSampling was never called.
 */
export function isDebugSampled(): boolean {
  if (state.sampled === undefined) {
    refreshSampling();
  }
  return state.sampled === true;
}

/**
 * Clear the process window so tests start unrolled.
 */
export function resetSamplingForTests(): void {
  state = {
    rate: 0,
    sampled: undefined,
  };
}
