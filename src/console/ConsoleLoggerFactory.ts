import type { EmitSink } from '../emit/EmitSink';
import { resolveEmitSink } from '../emit/resolveSink';
import { Logger, LoggerConfig, LoggerFactory, LoggerFilter } from '../index';
import { ConsoleLogger } from './ConsoleLogger';

/**
 * Default implementation of the LoggerFactory to return instances of
 * ConsoleLogger with a shared EmitSink per factory instance.
 */
export class ConsoleLoggerFactory implements LoggerFactory {
  private sink: EmitSink | undefined;

  public newLogger(options: LoggerConfig, filters?: LoggerFilter[]): Logger {
    if (!options.name) throw new Error('Name must be provided in options, when calling newLogger().');
    if (!this.sink) {
      this.sink = resolveEmitSink();
    }
    return new ConsoleLogger(options, this, filters, this.sink);
  }
}
