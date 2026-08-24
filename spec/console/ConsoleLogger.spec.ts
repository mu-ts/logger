import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, type LoggerConfig, type LoggerFactory, type LoggerFilter, type LogLevelString } from '../../src';
import { ConsoleLogger } from '../../src/console/ConsoleLogger';

describe('ConsoleLogger', () => {
  let logger: ConsoleLogger;
  let mockFactory: LoggerFactory;
  let mockFilters: LoggerFilter[];
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let consoleDebugSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    mockFactory = {
      newLogger: vi.fn().mockReturnValue({}),
    };

    mockFilters = [
      new CreditCardLoggerFilter(),
    ];

    const config: LoggerConfig = {
      name: 'TestLogger',
      level: 'info',
      adornments: {
        framework: '@mu-ts',
      },
    };

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    consoleDebugSpy = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logger = new ConsoleLogger(config, mockFactory, mockFilters);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should throw an error if name is not provided', () => {
    expect(() => new ConsoleLogger({} as LoggerConfig, mockFactory)).toThrow();
  });

  describe('child', () => {
    it('should create a child logger', () => {
      const childLogger = logger.child('child');
      expect(childLogger).not.toBeNull();
    });
  });

  describe('start and stop', () => {
    it('should start and stop timers', () => {
      logger.start('label');
      logger.stop('label');
      expect(consoleLogSpy).toHaveBeenCalled();
    });
  });

  describe('setLevel and getLevel', () => {
    it('should set and get log level', () => {
      logger.setLevel('debug');
      expect(logger.getLevel()).toBe('debug');
    });
  });

  describe('Logging Methods', () => {
    it('should log info', () => {
      logger.info('Test info');
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    it('should log INFO', () => {
      logger.setLevel('INFO' as LogLevelString);
      logger.info('Test info');
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    it('should log trace', () => {
      logger.setLevel('trace');
      logger.trace('Test trace');
      expect(consoleDebugSpy).toHaveBeenCalled();
    });

    it('should log debug', () => {
      logger.setLevel('debug');
      logger.debug('Test debug');
      expect(consoleDebugSpy).toHaveBeenCalled();
    });

    it('should log warn', () => {
      logger.warn('Test warn');
      expect(consoleWarnSpy).toHaveBeenCalled();
    });

    it('should log error', () => {
      logger.error('Test error');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    it('should log fatal', () => {
      logger.fatal('Test fatal');
      expect(consoleErrorSpy).toHaveBeenCalled();
    });
  });

  describe('Log Level Checks', () => {
    it('should check if isTrace is true', () => {
      logger.setLevel('trace');
      expect(logger.isTrace()).toBe(true);
    });

    it('should check if isDebug is true', () => {
      logger.setLevel('debug');
      expect(logger.isDebug()).toBe(true);
    });

    it('should check if isInfo is true', () => {
      expect(logger.isInfo()).toBe(true);
    });

    it('should check if isWarn is true', () => {
      logger.setLevel('warn');
      expect(logger.isWarn()).toBe(true);
    });

    it('should check if isError is true', () => {
      logger.setLevel('error');
      expect(logger.isError()).toBe(true);
    });

    it('should check if isFatal is true', () => {
      expect(logger.isFatal()).toBe(true);
    });
  });

  it('should not log if the level is below the current logger level', () => {
    logger.setLevel('warn');
    logger.info('Should not be logged');
    expect(consoleLogSpy).not.toHaveBeenCalled();
  });

  describe('should handle various types of parameters in log function', () => {
    it('log array and objects', () => {
      logger.info('String', new Error('An error'), { an: 'object' }, ['an', 'array']);
      expect(consoleLogSpy).toHaveBeenCalled();
    });

    it('should log clazz', () => {
      const response: { clazz?: string } = (logger as unknown as { toStatement: (...args: unknown[]) => { clazz?: string } })
        .toStatement('info', { clazz: 'SpecialClass' });
      expect(response.clazz).toBe('SpecialClass');
    });

    it('should log error', () => {
      let response: { err?: { type?: string }; errs?: unknown } = (
        logger as unknown as { toStatement: (...args: unknown[]) => { err?: { type?: string }; errs?: unknown } }
      ).toStatement('info', new Error('Big problem'));
      expect(response.err?.type).toBe('Error');

      response = (
        logger as unknown as { toStatement: (...args: unknown[]) => { err?: { type?: string }; errs?: unknown } }
      ).toStatement('info', new Error('Big problem'), new Error('Big problem2'));
      expect(response.errs).toBeDefined();
    });

    it('should log function', () => {
      const response: { func?: string } = (logger as unknown as { toStatement: (...args: unknown[]) => { func?: string } })
        .toStatement('info', { func: 'specialFunc()' });
      expect(response.func).toBe('specialFunc()');
    });

    it('should log msg', () => {
      const response: { msg?: string } = (logger as unknown as { toStatement: (...args: unknown[]) => { msg?: string } })
        .toStatement('info', { msg: 'special msg' });
      expect(response.msg).toBe('special msg');
    });
  });
});
