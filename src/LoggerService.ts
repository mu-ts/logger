import { ConsoleLoggerFactory } from './console/ConsoleLoggerFactory';
import { isDebugSampled, refreshSampling, resetSamplingForTests } from './emit/sampling';
import { CreditCardLoggerFilter } from './filters/CreditCardLoggerFilter';
import { SensitiveNameLoggerFilter } from './filters/SensitiveNameLoggerFilter';
import { SensitiveQueryLoggerFilter } from './filters/SensitiveQueryLoggerFilter';
import { DefaultLevels } from './interfaces/DefaultLevels';

import { Logger, LoggerConfig, LoggerFactory, LoggerFilter, LogLevelString } from './index';

const KNOWN_LEVELS: ReadonlySet<string> = new Set(['trace', 'debug', 'info', 'warn', 'error', 'fatal']);

function emptyRecord<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

interface LoggerCacheIdentity {
  adornmentsJson: string;
  extraFilterCount: number | undefined;
}

/**
 * All 'original' logger should be created from this service. It will ensure that when
 * they are created the proper level is assigned to them, from defaults and environment
 * variables.
 */
export class LoggerService {
  private static readonly DEFAULT_LEVEL_NAME: string = 'default_level';

  private static cache: Record<string, Logger> = emptyRecord<Logger>();

  private static cacheIdentity: Record<string, LoggerCacheIdentity> = emptyRecord<LoggerCacheIdentity>();

  private static defaultLevels: DefaultLevels | undefined;

  private static loggerFactory: LoggerFactory | undefined;

  private static filters?: LoggerFilter[];

  private static orgFiltersEnsured: boolean = false;

  /**
   *
   * @param filter will look at the value, attributes or contents of a statement and
   *               remove or replace (redact) it. This is used to avoid leaking sensitive
   *               data like passwords, credit cards or secrets.
   */
  public static registerFilter(filter: LoggerFilter): void {
    this.ensureOrgFilters();
    this.filters?.push(filter);
  }

  /**
   *
   * @param loggerFactory to use when creating new logger instances.
   */
  public static setLoggerFactory(loggerFactory: LoggerFactory) {
    if (!loggerFactory.newLogger) throw new Error('Logger factory is invalid.');
    this.loggerFactory = loggerFactory;
  }

  /**
   *
   * @param level to define on the default logger.
   */
  public static setLevel(level: LogLevelString): void {
    if (!this.defaultLevels) this.defaultLevels = this.getDefaultLevels();
    this.defaultLevels.default_level = level;
  }

  /**
   *
   * @return default level of all created loggers.
   */
  public static getLevel(): LogLevelString {
    if (!this.defaultLevels) this.defaultLevels = this.getDefaultLevels();
    return this.defaultLevels.default_level;
  }

  /**
   * Creates a named logger instance.
   *
   * @param name to grant this logger.
   * @param options optional attributes to attach to the logging instance.
   * @param filters optional extra filters merged with org defaults. Org filters always apply.
   */
  public static named(_options: string | LoggerConfig, filters?: LoggerFilter[]): Logger {
    this.ensureOrgFilters();

    const options: LoggerConfig = typeof _options === 'string' ? { name: _options } : _options;
    const { name } = options;

    if (!name) {
      throw new Error('A named logger requires a name as a part of the LoggerConfig.');
    }

    const safeName: string = name.toLowerCase();
    const defaultLevels: DefaultLevels = this.getDefaultLevels();

    /**
     * *** LEVEL **** ------>
     * Figure out what level to use for this logger. Only use environment configuration
     * if a level is not hard coded. If, an environment value is provided with an
     * exclamation point on the name, then override.
     */
    let { level } = options;

    const overrideKey: string = `!${safeName}`;
    if (Object.hasOwn(defaultLevels, overrideKey)) level = defaultLevels[overrideKey];
    if (!level && Object.hasOwn(defaultLevels, safeName)) level = defaultLevels[safeName];
    if (!level) level = defaultLevels[this.DEFAULT_LEVEL_NAME] || 'info';

    /**
     * *** LEVEL **** <------
     */

    let logger: Logger | undefined = Object.hasOwn(this.cache, safeName)
      ? this.cache[safeName]
      : undefined;

    if (logger) {
      const identity: LoggerCacheIdentity | undefined = Object.hasOwn(this.cacheIdentity, safeName)
        ? this.cacheIdentity[safeName]
        : undefined;
      if (this.providedFiltersDiffer(identity, filters)) {
        throw new Error(
          `Logger '${name}' already exists; filters cannot change after the first named() call.`,
        );
      }
      if (this.providedAdornmentsDiffer(identity, options.adornments)) {
        throw new Error(
          `Logger '${name}' already exists; adornments cannot change after the first named() call.`,
        );
      }
      if (logger.getLevel() !== level) {
        logger.setLevel(level);
      }
      return logger;
    }

    if (!this.loggerFactory) {
      this.loggerFactory = new ConsoleLoggerFactory();
    }

    const activeFilters: LoggerFilter[] = this.mergeFilters(filters);
    logger = this.loggerFactory.newLogger({ name, level, adornments: options.adornments }, activeFilters);
    this.cache[safeName] = logger;
    this.cacheIdentity[safeName] = {
      adornmentsJson: JSON.stringify(options.adornments ?? null),
      extraFilterCount: filters === undefined ? undefined : filters.length,
    };
    return logger;
  }

  /**
   * Roll one invocation-window DEBUG sample from LOG_SAMPLE_RATE.
   * Prefer MUTS.run() at Lambda handler entry. Legacy callers may still call this directly.
   */
  public static refreshSampling(): void {
    refreshSampling();
  }

  /**
   * Current invocation DEBUG sample. True after MUTS.run() or refreshSampling() rolled true.
   * Does not roll. Returns false outside ALS until refreshSampling() runs.
   */
  public static isDebugSampled(): boolean {
    return isDebugSampled();
  }

  /**
   * Reset filter, cache, factory, level, and sampling state between tests.
   */
  public static resetFiltersForTests(): void {
    this.filters = undefined;
    this.orgFiltersEnsured = false;
    this.cache = emptyRecord<Logger>();
    this.cacheIdentity = emptyRecord<LoggerCacheIdentity>();
    this.loggerFactory = undefined;
    this.defaultLevels = undefined;
    resetSamplingForTests();
  }

  /**
   * Org CreditCard, SensitiveName, and SensitiveQuery filters always apply. Extra filters append.
   */
  private static mergeFilters(extra?: LoggerFilter[]): LoggerFilter[] {
    this.ensureOrgFilters();
    const org: LoggerFilter[] = this.filters ?? [];
    return extra?.length ? [...org, ...extra] : [...org];
  }

  private static providedFiltersDiffer(
    identity: LoggerCacheIdentity | undefined,
    filters?: LoggerFilter[],
  ): boolean {
    if (filters === undefined) {
      return false;
    }
    const previous: number = identity?.extraFilterCount ?? 0;
    return previous !== filters.length;
  }

  private static providedAdornmentsDiffer(
    identity: LoggerCacheIdentity | undefined,
    adornments?: Record<string, string>,
  ): boolean {
    if (adornments === undefined) {
      return false;
    }
    return JSON.stringify(adornments) !== (identity?.adornmentsJson ?? 'null');
  }

  private static parseLevelToken(raw: string | undefined): LogLevelString {
    const token: string | undefined = raw?.trim().toLowerCase();
    if (token && KNOWN_LEVELS.has(token)) {
      return token as LogLevelString;
    }
    return 'info';
  }

  /**
   * Register CreditCard, SensitiveName, and SensitiveQuery filters once.
   */
  private static ensureOrgFilters(): void {
    if (this.orgFiltersEnsured) {
      return;
    }
    this.orgFiltersEnsured = true;
    const existing: LoggerFilter[] = this.filters ?? [];
    this.filters = [
      new CreditCardLoggerFilter(),
      new SensitiveNameLoggerFilter(),
      new SensitiveQueryLoggerFilter(),
      ...existing,
    ];
  }

  /**
   * Generates default logging levels for known values
   * in the LOG_LEVEL process.env attribute.
   */
  private static getDefaultLevels(): DefaultLevels {
    if (!this.defaultLevels) {
      const staticConfig: string = process.env.LOG_LEVEL || 'info';
      const configs: string[] = staticConfig.split(';').filter((level: string | undefined) => !!level);
      this.defaultLevels = Object.assign(emptyRecord<LogLevelString>(), {
        default_level: this.parseLevelToken(configs.shift()),
      });

      for (const config of configs) {
        const [_levelName, _levelType]: string[] = config.split(' ');
        const key: string = _levelName?.toLowerCase();
        if (key) {
          this.defaultLevels[key] = this.parseLevelToken(_levelType);
        }
      }
    }

    return this.defaultLevels;
  }
}
