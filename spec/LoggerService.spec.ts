import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CreditCardLoggerFilter,
  LoggerService,
  SensitiveNameLoggerFilter,
  SensitiveQueryLoggerFilter,
  type Logger,
  type LoggerFactory,
  type LoggerFilter,
  type LogLevelString,
} from '../src';
import { MockLoggerFactory } from './mock/MockLoggerFactory';

process.env.LOG_LEVEL = 'info;TestForTrace trace;TestForDebug debug;TestForInfo info;TestForWarn warn;TestForError error;TestForFatal fatal;';

describe('LoggerService', () => {
  beforeEach(() => {
    LoggerService.resetFiltersForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    LoggerService.resetFiltersForTests();
  });
  describe('setLoggerFactory()', () => {
    it('set a valid LoggerFactory', () => {
      expect(() => LoggerService.setLoggerFactory(new MockLoggerFactory())).not.toThrow();
    });

    it('fail if LoggerFactory is invalid', () => {
      expect(() => LoggerService.setLoggerFactory({} as LoggerFactory)).toThrow(Error);
    });
  });

  describe('setLevel()', () => {
    const testGetLevel = (toLevel: LogLevelString, level?: LogLevelString) => {
      LoggerService.setLevel(level);
      LoggerService.setLevel(toLevel);
      const theLevel: LogLevelString = LoggerService.getLevel();
      expect(theLevel).toBe(toLevel);
    };

    describe('from default', () => {
      it('to trace level', () => testGetLevel('trace'));
      it('to debug level', () => testGetLevel('debug'));
      it('to info level', () => testGetLevel('info'));
      it('to warn level', () => testGetLevel('warn'));
      it('to error level', () => testGetLevel('error'));
      it('to fatal level', () => testGetLevel('fatal'));
    });

    describe('from trace', () => {
      it('to debug level', () => testGetLevel('debug', 'trace'));
      it('to info level', () => testGetLevel('info', 'trace'));
      it('to warn level', () => testGetLevel('warn', 'trace'));
      it('to error level', () => testGetLevel('error', 'trace'));
      it('to fatal level', () => testGetLevel('fatal', 'trace'));
    });

    describe('from debug', () => {
      it('to trace level', () => testGetLevel('trace', 'debug'));
      it('to info level', () => testGetLevel('info', 'debug'));
      it('to warn level', () => testGetLevel('warn', 'debug'));
      it('to error level', () => testGetLevel('error', 'debug'));
      it('to fatal level', () => testGetLevel('fatal', 'debug'));
    });

    describe('from info', () => {
      it('to trace level', () => testGetLevel('trace', 'info'));
      it('to debug level', () => testGetLevel('debug', 'info'));
      it('to warn level', () => testGetLevel('warn', 'info'));
      it('to error level', () => testGetLevel('error', 'info'));
      it('to fatal level', () => testGetLevel('fatal', 'info'));
    });

    describe('from warn', () => {
      it('to trace level', () => testGetLevel('trace', 'warn'));
      it('to debug level', () => testGetLevel('debug', 'warn'));
      it('to info level', () => testGetLevel('info', 'warn'));
      it('to error level', () => testGetLevel('error', 'warn'));
      it('to fatal level', () => testGetLevel('fatal', 'warn'));
    });

    describe('from error', () => {
      it('to trace level', () => testGetLevel('trace', 'error'));
      it('to debug level', () => testGetLevel('debug', 'error'));
      it('to info level', () => testGetLevel('info', 'error'));
      it('to warn level', () => testGetLevel('warn', 'error'));
      it('to fatal level', () => testGetLevel('fatal', 'error'));
    });

    describe('from fatal', () => {
      it('to trace level', () => testGetLevel('trace', 'fatal'));
      it('to debug level', () => testGetLevel('debug', 'fatal'));
      it('to info level', () => testGetLevel('info', 'fatal'));
      it('to warn level', () => testGetLevel('warn', 'fatal'));
      it('to error level', () => testGetLevel('error', 'fatal'));
    });
  });

  describe('getLevel()', () => {
    const testGetLevel = (level?: LogLevelString) => {
      LoggerService.setLevel(level || 'info');
      const theLevel: LogLevelString = LoggerService.getLevel();
      expect(theLevel).toBe(level || 'info');

      LoggerService.setLevel('info');
    };

    it('at default level', () => testGetLevel());
    it('at trace level', () => testGetLevel('trace'));
    it('at debug level', () => testGetLevel('debug'));
    it('at info level', () => testGetLevel('info'));
    it('at warn level', () => testGetLevel('warn'));
    it('at error level', () => testGetLevel('error'));
    it('at fatal level', () => testGetLevel('fatal'));
  });

  describe('named()', () => {
    const newNamedLogger = (label?: string, level?: LogLevelString) => {
      const logger: Logger = LoggerService.named({ name: label, level });
      expect(logger).toBeDefined();
      expect(logger.getLevel()).toBe(level || 'info');
    };

    it('named "testx", at default level', () => newNamedLogger('testx'));
    it('named "test1", at trace level', () => newNamedLogger('test1', 'trace'));
    it('named "test2", at debug level', () => newNamedLogger('test2', 'debug'));
    it('named "test3", at info level', () => newNamedLogger('test3', 'info'));
    it('named "test4", at warn level', () => newNamedLogger('test4', 'warn'));
    it('named "test5", at error level', () => newNamedLogger('test5', 'error'));
    it('named "test6", at fatal level', () => newNamedLogger('test6', 'fatal'));

    it('reads TestForTrace level from LOG_LEVEL', () => {
      expect(LoggerService.named('TestForTrace').getLevel()).toBe('trace');
    });
    it('reads TestForDebug level from LOG_LEVEL', () => {
      expect(LoggerService.named('TestForDebug').getLevel()).toBe('debug');
    });
    it('reads TestForInfo level from LOG_LEVEL', () => {
      expect(LoggerService.named('TestForInfo').getLevel()).toBe('info');
    });
    it('reads TestForWarn level from LOG_LEVEL', () => {
      expect(LoggerService.named('TestForWarn').getLevel()).toBe('warn');
    });
    it('reads TestForError level from LOG_LEVEL', () => {
      expect(LoggerService.named('TestForError').getLevel()).toBe('error');
    });
    it('reads TestForFatal level from LOG_LEVEL', () => {
      expect(LoggerService.named('TestForFatal').getLevel()).toBe('fatal');
    });

    it('lets a !name LOG_LEVEL token override a level set in code', () => {
      vi.stubEnv('LOG_LEVEL', 'info;!ForcedLevel warn');
      LoggerService.resetFiltersForTests();
      expect(LoggerService.named({ name: 'ForcedLevel', level: 'debug' }).getLevel()).toBe('warn');
    });

    it('should throw exception when name is missing', () => {
      expect(() => LoggerService.named({})).toThrow(
        'A named logger requires a name as a part of the LoggerConfig.',
      );
      expect(() => LoggerService.named({ level: 'debug' })).toThrow(
        'A named logger requires a name as a part of the LoggerConfig.',
      );
    });

    it('applies org filters by default without registerFilter', () => {
      expect.assertions(4);
      LoggerService.setLoggerFactory({
        newLogger: (_options, filters) => {
          expect(filters?.length).toBeGreaterThanOrEqual(3);
          expect(filters?.some((filter) => filter instanceof CreditCardLoggerFilter)).toBe(true);
          expect(filters?.some((filter) => filter instanceof SensitiveNameLoggerFilter)).toBe(true);
          expect(filters?.some((filter) => filter instanceof SensitiveQueryLoggerFilter)).toBe(true);
          return {
            getLevel: () => 'info',
            setLevel: () => undefined,
          } as unknown as Logger;
        },
      });

      LoggerService.named('OrgFilterDefaultCheck');
    });

    it('keeps org filters when an extra filter list is passed', () => {
      const seen: LoggerFilter[][] = [];
      LoggerService.setLoggerFactory({
        newLogger: (_options, filters) => {
          seen.push(filters ?? []);
          return {
            getLevel: () => 'info',
            setLevel: () => undefined,
          } as unknown as Logger;
        },
      });

      class ExtraFilter {
        public redact({ value }: { value?: unknown }): unknown {
          return value;
        }
      }

      LoggerService.named('MergeOrgFilters', [new ExtraFilter() as unknown as LoggerFilter]);
      expect(seen[0].length).toBeGreaterThanOrEqual(4);
      expect(seen[0].some((filter) => filter instanceof CreditCardLoggerFilter)).toBe(true);
      expect(seen[0].some((filter) => filter instanceof SensitiveQueryLoggerFilter)).toBe(true);
    });

    it('returns the cached logger when extra filters are omitted or empty on the second call', () => {
      LoggerService.setLoggerFactory(new MockLoggerFactory());
      const first: Logger = LoggerService.named('CacheFilterSame');
      const second: Logger = LoggerService.named('CacheFilterSame', []);
      expect(second).toBe(first);
    });

    it('throws when filters change after the first named() call', () => {
      LoggerService.setLoggerFactory(new MockLoggerFactory());
      LoggerService.named('CacheFilterLock');
      const extra: LoggerFilter = {
        redact({ value }: { value?: unknown }): unknown {
          return value;
        },
      };
      expect(() => LoggerService.named('CacheFilterLock', [extra])).toThrow(/filters cannot change/);
    });

    it('returns the cached logger when named() is called again with identical adornments', () => {
      LoggerService.setLoggerFactory(new MockLoggerFactory());
      const first: Logger = LoggerService.named({ name: 'SameAdorn', adornments: { app: 'pay' } });
      const second: Logger = LoggerService.named({ name: 'SameAdorn', adornments: { app: 'pay' } });
      expect(second).toBe(first);
    });

    it('throws when named() is called again with different adornments', () => {
      LoggerService.setLoggerFactory(new MockLoggerFactory());
      LoggerService.named({ name: 'DiffAdorn', adornments: { app: 'pay' } });
      expect(() => LoggerService.named({ name: 'DiffAdorn', adornments: { app: 'other' } })).toThrow(
        /adornments cannot change/,
      );
    });

    it('applies registerFilter only to loggers created after it', () => {
      const seen: LoggerFilter[][] = [];
      LoggerService.setLoggerFactory({
        newLogger: (_options, filters) => {
          seen.push(filters ?? []);
          return {
            getLevel: () => 'info',
            setLevel: () => undefined,
          } as unknown as Logger;
        },
      });

      class ExtraFilter {
        public redact({ value }: { value?: unknown }): unknown {
          return value;
        }
      }

      LoggerService.named('BeforeRegister');
      LoggerService.registerFilter(new ExtraFilter() as unknown as LoggerFilter);
      LoggerService.named('AfterRegister');

      expect(seen[0].some((filter: LoggerFilter) => filter instanceof ExtraFilter)).toBe(false);
      expect(seen[1].some((filter: LoggerFilter) => filter instanceof ExtraFilter)).toBe(true);
    });

    it('updates level on a cached logger when named() is called with a new level', () => {
      LoggerService.setLoggerFactory(new MockLoggerFactory());
      const first: Logger = LoggerService.named({ name: 'LevelChange', level: 'info' });
      const second: Logger = LoggerService.named({ name: 'LevelChange', level: 'debug' });
      expect(second).toBe(first);
      expect(second.getLevel()).toBe('debug');
    });

    it('falls back to info when LOG_LEVEL tokens are invalid', () => {
      vi.stubEnv('LOG_LEVEL', 'bogus;Widget banana');
      LoggerService.resetFiltersForTests();
      expect(LoggerService.getLevel()).toBe('info');
      expect(LoggerService.named('Widget').getLevel()).toBe('info');
    });

    it.each(['constructor', '__proto__', 'Constructor'])(
      'returns a working logger for inherited name %s',
      (name: string) => {
        const logger: Logger = LoggerService.named(name);
        expect(logger.getLevel()).toBe('info');
        expect(LoggerService.named(name)).toBe(logger);
      },
    );

    it('honors LOG_LEVEL tokens named constructor and __proto__', () => {
      vi.stubEnv('LOG_LEVEL', 'info;constructor warn;__proto__ debug;!constructor error');
      LoggerService.resetFiltersForTests();
      expect(LoggerService.named('constructor').getLevel()).toBe('error');
      expect(LoggerService.named('__proto__').getLevel()).toBe('debug');
    });
  });
});
