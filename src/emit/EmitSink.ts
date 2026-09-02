import type { LogLevelString } from '../interfaces/LogLevelString';

/**
 * Writes a pre-serialized log line after sealLogStatement and serializeStatement.
 */
export interface EmitSink {
  write(level: LogLevelString, line: string): void;
}
