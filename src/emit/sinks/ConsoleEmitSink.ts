import type { LogLevelString } from '../../interfaces/LogLevelString';
import { shouldEmitAlcObject } from '../alc';
import type { EmitSink, SerializedEmit } from '../EmitSink';

/**
 * Maps log levels to console methods (default emit path).
 * Under ALC JSON (unless LOG_ALC_OBJECT=0), passes the canonical object so
 * Lambda nests muts-v4 under `message` instead of an escaped string.
 */
export class ConsoleEmitSink implements EmitSink {
  public write(level: LogLevelString, emit: SerializedEmit): void {
    const payload: unknown = shouldEmitAlcObject() ? emit.value : emit.line;
    switch (level) {
      case 'trace':
      case 'debug':
        console.debug(payload);
        break;
      case 'info':
        console.log(payload);
        break;
      case 'warn':
        console.warn(payload);
        break;
      case 'error':
      case 'fatal':
      default:
        console.error(payload);
        break;
    }
  }
}
