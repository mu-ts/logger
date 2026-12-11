import { LoggerConfig } from './LoggerConfig';
import { LogLevelString } from './LogLevelString';

/**
 * Each logger instance should be created via the LoggerService using 'named'. The value
 * for 'named' will determine the optional `process.env.LOG_LEVEL` that can be provided
 * to change the level for a specific logger, rather than having to programmatically
 * define the level for each individual logger.
 *
 * For example:
 *
 * process.env.LOG_LEVEL = 'info';
 * const logger: Logger = LoggerService.named('my')
 * const otherLogger: Logger = LoggerService.named('my.other')
 *
 * In the case of the two loggers above, each has a name associated to them, and use
 * the default logging level defined ('info').
 *
 * I can change the logging level of 'my.other' by adding another statement to the
 * LOG_LEVEL environment variable. The example below changes 'my.other' logging level
 * to trace.
 *
 * process.env.LOG_LEVEL = 'info;my.other trace';
 *
 */
export interface Logger {
  /**
   * Records a `console.time` label. Output is not muts-v4 JSON.
   *
   * @deprecated Removed from the recommended surface in 4.0. Planned removal in 5.0.
   * Prefer `MUTS.metrics()` for timing. Do not use `@duration` either; it is also deprecated.
   *
   * @param label of the time tracker.
   */
  start(label: string): void;

  /**
   * Ends a `console.time` label via `console.timeEnd`. Output is not muts-v4 JSON.
   *
   * @deprecated Removed from the recommended surface in 4.0. Planned removal in 5.0.
   * Prefer `MUTS.metrics()` for timing. Do not use `@duration` either; it is also deprecated.
   *
   * @param label
   * @param level unused by the console implementation; kept for interface compatibility.
   */
  stop(label: string, level?: LogLevelString): void;

  /**
   *
   * @param level to set the log get to.
   */
  setLevel(level: LogLevelString): void;

  /**
   * Returns the current logging level of this logger.
   */
  getLevel(): LogLevelString;

  /**
   * Creates a child instance from this logger. Depending on the underlying implementation
   * it will attempt to keep track of, and report, the hierarchy of this logger.
   *
   * @param name
   * @param options to set on each logger statement.
   */
  child(name: string, options?: LoggerConfig): Logger;

  /**
   * Returns a boolean: is the `trace` level enabled?
   */
  isTrace(): boolean;

  /**
   * Lowest level, will only show if trace is enabled for this logger.
   *
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  trace(...params: unknown[]): void;

  /**
   * Returns a boolean: is the `debug` level enabled?
   */
  isDebug(): boolean;

  /**
   * Second-lowest level, will only show if trace or debug is enabled for this logger.
   *
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  debug(...params: unknown[]): void;

  /**
   * Returns a boolean: is the `info` level enabled?
   */
  isInfo(): boolean;

  /**
   * 3rd tier logging, so will only show if info, trace or debug are enabled.
   *
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  info(...params: unknown[]): void;

  /**
   * Returns a boolean: is the `warn` level enabled?
   */
  isWarn(): boolean;

  /**
   * 4th tier logging, so will only show if 'warn', 'info', 'trace' or 'debug' are enabled. This level
   * of logging statements output to the console under the `.warn` level if it is available
   * as it is with the default console logger.
   *
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  warn(...params: unknown[]): void;

  /**
   * Returns a boolean: is the `error` level enabled?
   */
  isError(): boolean;

  /**
   * 5th tier, shows when error, warn, info, debug or trace is enabled. At this level
   * or higher the statements are printed out with higher urgency. Meaning, for the
   * default logger `console.error` is used instead of `console.log`.
   *
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  error(...params: unknown[]): void;

  /**
   * Returns a boolean: is the `fatal` level enabled.
   */
  isFatal(): boolean;

  /**
   * Highest tier of logging that always shows. Statements are printed out with higher
   * urgency. Meaning, for the default logger `console.error` is used instead of `console.log`.
   *
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  fatal(...params: unknown[]): void;

  /**
   * Logs a statement out at the level specified. The rules specified in the documentation for
   * each log level are respected for this specific log level.
   *
   * @param level to log this statement out at.
   * @param params Any collection of string, errors or objects to be printed to the console.
   */
  log(level: LogLevelString, ...params: unknown[]): void;
}
