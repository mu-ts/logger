import type { LogLevelString } from '../../interfaces/LogLevelString';
import type { EmitSink } from '../EmitSink';

/**
 * Maps log levels to console methods (default emit path).
 */
export class ConsoleEmitSink implements EmitSink {
  public write(level: LogLevelString, line: string): void {
    switch (level) {
      case 'trace':
      case 'debug':
        console.debug(line);
        break;
      case 'info':
        console.log(line);
        break;
      case 'warn':
        console.warn(line);
        break;
      case 'error':
      case 'fatal':
      default:
        console.error(line);
        break;
    }
  }
}
