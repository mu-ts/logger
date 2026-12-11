import type { EmitSink } from '../emit/EmitSink';
import { ConsoleEmitSink } from '../emit/sinks/ConsoleEmitSink';
import { buildStatement, serializeStatement } from '../emit/statement';
import type { Logger } from '../interfaces/Logger';
import type { LoggerConfig } from '../interfaces/LoggerConfig';
import type { LoggerFactory } from '../interfaces/LoggerFactory';
import type { LoggerFilter } from '../interfaces/LoggerFilter';
import type { LogLevelString } from '../interfaces/LogLevelString';
import { LoggerService } from '../LoggerService';

export class ConsoleLogger implements Logger {
  private _level: LogLevelString;

  private readonly name: string;

  private readonly adornments?: Record<string, string>;

  private readonly sink: EmitSink;

  constructor(
    { name, level = 'info', adornments }: LoggerConfig,
    _loggerFactory: LoggerFactory,
    private readonly filters?: LoggerFilter[],
    sink?: EmitSink,
  ) {
    if (!name) throw new Error('Name must be provided in the options for a new ConsoleLogger.');
    this.name = name;
    this.level = level;
    this.adornments = adornments;
    this.sink = sink ?? new ConsoleEmitSink();
  }

  /**
   * Route children through LoggerService.named so LOG_LEVEL name tokens apply.
   * Org filters are applied at construct time. Extra parent filters are not
   * re-merged here; registerFilter only affects loggers created after it.
   *
   * @param name child logger name segment
   * @param options optional level and adornment overrides
   */
  public child(name: string, options?: LoggerConfig): Logger {
    return LoggerService.named({
      name: `${this.name}.${name}`,
      level: options?.level,
      adornments: options?.adornments ?? this.adornments,
    });
  }

  /**
   * @deprecated Planned removal in 5.0. Prefer `MUTS.metrics()` for timing.
   */
  public start(label: string): void {
    console.time(`${this.name}.${label}`);
  }

  /**
   * @deprecated Planned removal in 5.0. Prefer `MUTS.metrics()` for timing.
   */
  public stop(label: string): void {
    console.timeEnd(`${this.name}.${label}`);
  }

  public setLevel(level: LogLevelString): void {
    this.level = level;
  }

  private set level(level: LogLevelString) {
    this._level = level.toLowerCase() as LogLevelString;
  }

  private get level() {
    return this._level;
  }

  public getLevel(): LogLevelString {
    return this.level;
  }

  public isTrace() {
    return ['trace'].includes(this.level);
  }

  public isDebug() {
    return this.isInfo()
      && (['trace', 'debug'].includes(this.level) || LoggerService.isDebugSampled());
  }

  public isInfo() {
    return ['trace', 'debug', 'info'].includes(this.level);
  }

  public isWarn() {
    return ['trace', 'debug', 'info', 'warn'].includes(this.level);
  }

  public isError() {
    return ['trace', 'debug', 'info', 'warn', 'error'].includes(this.level);
  }

  public isFatal() {
    return true;
  }

  public trace(...params: unknown[]) {
    this.log('trace', ...params);
  }

  public debug(...params: unknown[]) {
    this.log('debug', ...params);
  }

  public info(...params: unknown[]) {
    this.log('info', ...params);
  }

  public warn(...params: unknown[]) {
    this.log('warn', ...params);
  }

  public error(...params: unknown[]) {
    this.log('error', ...params);
  }

  public fatal(...params: unknown[]) {
    this.log('fatal', ...params);
  }

  public log(level: LogLevelString, ...params: unknown[]): void {
    /**
     * Statements are not created until a logging statement is
     * actually requested to avoid unnecessary work.
     */
    const shouldEmit: boolean = (() => {
      switch (level) {
        case 'trace':
          return this.isTrace();
        case 'debug':
          return this.isDebug();
        case 'info':
          return this.isInfo();
        case 'warn':
          return this.isWarn();
        case 'error':
          return this.isError();
        case 'fatal':
        default:
          return this.isFatal();
      }
    })();

    if (!shouldEmit) {
      return;
    }

    const emit = serializeStatement(
      buildStatement(this.name, level, params, this.adornments, this.filters),
      (boot) => {
        this.sink.write('info', boot);
      },
    );
    this.sink.write(level, emit);
  }
}
