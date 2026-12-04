import type { LogLevelString } from '../interfaces/LogLevelString';

/**
 * Canonical capped emit: `line` is the UTF-8 JSON string used for LOG_MAX_BYTES;
 * `value` is the JSON-primitive tree that produced that line (ISO dates, no Date).
 */
export interface SerializedEmit {
  readonly line: string;
  readonly value: unknown;
}

/**
 * Writes a sealed, size-capped log after sealLogStatement and serializeStatement.
 * Console may pass `value` under ALC JSON, otherwise it writes `line`.
 */
export interface EmitSink {
  write(level: LogLevelString, emit: SerializedEmit): void;
}
