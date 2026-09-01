import { emitBootMarkerOnce, stringifyLogLine } from '../emit/format';
import { parseMaxBytes, serializeWithinMaxBytes } from '../emit/limits';
import { applyAdornments, mergeRequestContext, sealLogStatement } from '../emit/pipeline';
import type { Logger } from '../interfaces/Logger';
import type { LoggerConfig } from '../interfaces/LoggerConfig';
import type { LoggerFactory } from '../interfaces/LoggerFactory';
import type { LoggerFilter } from '../interfaces/LoggerFilter';
import type { LoggerStatement } from '../interfaces/LoggerStatement';
import type { LogLevelString } from '../interfaces/LogLevelString';
import { LoggerService } from '../LoggerService';
import { MUTS_LOG_FORMAT } from '../packageMeta';

export class ConsoleLogger implements Logger {
  private _level: LogLevelString;

  private readonly name: string;

  private readonly adornments?: Record<string, string>;

  constructor(
    { name, level = 'info', adornments }: LoggerConfig,
    _loggerFactory: LoggerFactory,
    private readonly filters?: LoggerFilter[],
  ) {
    if (!name) throw new Error('Name must be provided in the options for a new ConsoleLogger.');
    this.name = name;
    this.level = level;
    this.adornments = adornments;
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

  public start(label: string): void {
    console.time(`${this.name}.${label}`);
  }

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
    switch (level) {
      case 'trace':
        if (this.isTrace()) console.debug(ConsoleLogger.toString(this.toStatement(level, ...params)));
        break;
      case 'debug':
        if (this.isDebug()) console.debug(ConsoleLogger.toString(this.toStatement(level, ...params)));
        break;
      case 'info':
        if (this.isInfo()) console.log(ConsoleLogger.toString(this.toStatement(level, ...params)));
        break;
      case 'warn':
        if (this.isWarn()) console.warn(ConsoleLogger.toString(this.toStatement(level, ...params)));
        break;
      case 'error':
        if (this.isError()) console.error(ConsoleLogger.toString(this.toStatement(level, ...params)));
        break;
      case 'fatal':
      default:
        if (this.isFatal()) console.error(ConsoleLogger.toString(this.toStatement(level, ...params)));
        break;
    }
  }

  /**
   *
   * @param params to format into a log statement.
   */
  private toStatement(level: LogLevelString, ...params: unknown[]): LoggerStatement {
    const statement: LoggerStatement = params
      .filter((param: unknown) => param !== undefined && param !== null)
      .reduce((accumulator: LoggerStatement, param: unknown): LoggerStatement => {
        if (!accumulator.at) accumulator.at = new Date();

        if (!accumulator.clazz && typeof param === 'object') {
          const maybeClazz: unknown = (param as LoggerStatement).clazz;
          if (typeof maybeClazz === 'string' || typeof maybeClazz === 'number') {
            accumulator.clazz = `${maybeClazz}`;
          }
        }

        if (!accumulator.func) {
          if (typeof param === 'string' && param.endsWith('()')) accumulator.func = param;
          else if (typeof param === 'object' && (param as LoggerStatement).func) {
            accumulator.func = `${(param as LoggerStatement).func}`;
          }
        }

        if (!accumulator.msg) {
          if (typeof param === 'string' && !param.endsWith('()')) accumulator.msg = param;
          else if (typeof param === 'object' && (param as LoggerStatement).msg) {
            accumulator.msg = `${(param as LoggerStatement).msg}`;
          } else if (typeof param === 'object' && (param as Error).message) {
            accumulator.msg = `${(param as Error).message}`;
          }
        }

        if (param instanceof Error) {
          const anError: Error = {
            ...{
              type: param.constructor.name,
              message: param.message,
              stack: param.stack,
            },
            ...param,
          };
          if (accumulator.errs) {
            accumulator.errs.push(anError);
          } else if (accumulator.err) {
            accumulator.errs = [accumulator.err, anError];
            delete accumulator.err;
          } else {
            accumulator.err = anError;
          }
        } else if (param !== null && typeof param === 'object') {
          if (!accumulator.data) accumulator.data = {};
          const ctorName: string = param.constructor.name;
          if (ctorName === 'Object') accumulator.data = { ...accumulator.data, ...param };
          else {
            accumulator.data[ctorName] = { ...param };
          }
        }

        return accumulator;
      }, {} as LoggerStatement);

    statement.name = this.name;
    statement.level = level;
    statement.fmt = MUTS_LOG_FORMAT;

    const contextual: LoggerStatement = mergeRequestContext(statement);
    const adorned: LoggerStatement = applyAdornments(contextual, this.adornments);
    return this.readableOutput(sealLogStatement(adorned, this.filters));
  }

  private static toString(statement: LoggerStatement): string {
    emitBootMarkerOnce();
    const maxBytes: number | undefined = parseMaxBytes(process.env.LOG_MAX_BYTES);
    if (maxBytes === undefined) {
      return stringifyLogLine(statement);
    }
    return serializeWithinMaxBytes(statement, maxBytes, stringifyLogLine);
  }

  private readableOutput(statement: LoggerStatement) {
    const {
      fmt, clazz, name, func, msg, data, at, ...rest
    } = statement;
    return {
      fmt, clazz, name, func, msg, data, ...rest, at,
    };
  }
}
