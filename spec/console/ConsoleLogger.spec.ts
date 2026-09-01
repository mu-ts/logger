import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, inOut, LoggerService, type LoggerConfig, type LoggerFactory, type LoggerFilter, type LogLevelString } from '../../src';
import { ConsoleLogger } from '../../src/console/ConsoleLogger';
import { resetEmitStateForTests } from '../../src/emit/format';
import { MUTS_LOG_FORMAT } from '../../src/packageMeta';

describe('ConsoleLogger', () => {
  let logger: ConsoleLogger;
  let mockFactory: LoggerFactory;
  let mockFilters: LoggerFilter[];
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let consoleDebugSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();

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
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();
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

    it('creates a child through LoggerService.named with the composed name', () => {
      const parent = LoggerService.named({
        name: 'SettleService',
        level: 'info',
        adornments: { app: 'payments' },
      });
      const child = parent.child('request');
      expect(child).toBeDefined();
      expect(child.getLevel()).toBe('info');
    });

    it('applies LOG_LEVEL to the composed child name', () => {
      vi.stubEnv('LOG_LEVEL', 'info;settleservice.request debug');
      LoggerService.resetFiltersForTests();
      const parent = LoggerService.named({ name: 'SettleService', level: 'info' });
      const child = parent.child('request');
      expect(child.getLevel()).toBe('debug');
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

    it('isDebug is true under info when the window is sampled', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      logger.setLevel('info');
      expect(logger.isDebug()).toBe(true);
    });

    it('isTrace stays false at info even when sampled', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      logger.setLevel('info');
      expect(logger.isTrace()).toBe(false);
    });

    it('does not elevate debug when level is warn even if sampled', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      logger.setLevel('warn');
      expect(logger.isDebug()).toBe(false);
    });
  });

  describe('LOG_SAMPLE_RATE', () => {
    it('emits debug when sampled even if the logger level is info', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      logger.setLevel('info');
      logger.debug('sampled debug');
      expect(consoleDebugSpy).toHaveBeenCalled();
    });

    it('does not emit debug when the rate is 0 and the level is info', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0');
      LoggerService.refreshSampling();
      logger.setLevel('info');
      logger.debug('not sampled');
      expect(consoleDebugSpy).not.toHaveBeenCalled();
    });

    it('does not emit debug when level is warn even if sampled', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      logger.setLevel('warn');
      logger.debug('warn blocks sample elevation');
      expect(consoleDebugSpy).not.toHaveBeenCalled();
    });

    it('does not elevate debug at info until refreshSampling runs', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      logger.setLevel('info');
      logger.debug('not yet refreshed');
      expect(consoleDebugSpy).not.toHaveBeenCalled();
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
      let response: { err?: { type?: string }; errs?: unknown[] } = (
        logger as unknown as { toStatement: (...args: unknown[]) => { err?: { type?: string }; errs?: unknown[] } }
      ).toStatement('info', new Error('Big problem'));
      expect(response.err?.type).toBe('Error');

      response = (
        logger as unknown as { toStatement: (...args: unknown[]) => { err?: { type?: string }; errs?: unknown[] } }
      ).toStatement('info', new Error('Big problem'), new Error('Big problem2'));
      expect(response.errs).toHaveLength(2);

      response = (
        logger as unknown as { toStatement: (...args: unknown[]) => { err?: { type?: string }; errs?: unknown[] } }
      ).toStatement('info', new Error('a'), new Error('b'), new Error('c'));
      expect(response.errs).toHaveLength(3);
    });

    it('skips null params without throwing', () => {
      const response: { msg?: string } = (
        logger as unknown as { toStatement: (...args: unknown[]) => { msg?: string } }
      ).toStatement('info', null, 'hello');
      expect(response.msg).toBe('hello');
    });

    it('does not let adornments overwrite level or fmt', () => {
      const guarded = new ConsoleLogger(
        {
          name: 'AdornGuard',
          level: 'info',
          adornments: {
            level: 'trace',
            fmt: 'hacked',
            svc: 'payments',
          },
        },
        mockFactory,
        mockFilters,
      );

      const response: { level?: string; fmt?: string; svc?: string } = (
        guarded as unknown as { toStatement: (...args: unknown[]) => { level?: string; fmt?: string; svc?: string } }
      ).toStatement('info', 'hello');

      expect(response.level).toBe('info');
      expect(response.fmt).toBe(MUTS_LOG_FORMAT);
      expect(response.svc).toBe('payments');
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

  describe('compact emit', () => {
    it('writes compact JSON with fmt muts-v4', () => {
      logger.info('settle()', 'provider accepted', { avid: 'av_123' });

      expect(consoleLogSpy).toHaveBeenCalled();
      const calls: unknown[][] = consoleLogSpy.mock.calls;
      const payloadLines: string[] = calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => line.includes('provider accepted'));

      expect(payloadLines).toHaveLength(1);
      expect(payloadLines[0].includes('\n')).toBe(false);

      const statement: Record<string, unknown> = JSON.parse(payloadLines[0]) as Record<string, unknown>;
      expect(statement.fmt).toBe(MUTS_LOG_FORMAT);
      expect(statement.func).toBe('settle()');
      expect(statement.msg).toBe('provider accepted');
    });

    it('pretty-prints when LOG_PRETTY=1', () => {
      vi.stubEnv('LOG_PRETTY', '1');
      logger.info('settle()', 'provider accepted');

      const calls: unknown[][] = consoleLogSpy.mock.calls;
      const payloadLines: string[] = calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => line.includes('provider accepted'));

      expect(payloadLines[0].includes('\n')).toBe(true);
    });

    it('emits a boot marker before the first application line', () => {
      logger.info('ready check');

      const lines: string[] = consoleLogSpy.mock.calls.map((args: unknown[]) => String(args[0]));
      expect(lines.length).toBeGreaterThanOrEqual(2);

      const boot: Record<string, unknown> = JSON.parse(lines[0]) as Record<string, unknown>;
      expect(boot.fmt).toBe(MUTS_LOG_FORMAT);
      expect(boot.msg).toBe('@mu-ts/logger ready');
    });

    it('redacts PAN values in msg as well as data', () => {
      logger.info('settle()', 'rejected 4111111111111111', { note: 'ok' });

      const payloadLines: string[] = consoleLogSpy.mock.calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => line.includes('rejected'));

      const statement: {
        msg?: string;
        data?: { note?: string };
      } = JSON.parse(payloadLines[0]) as { msg?: string; data?: { note?: string } };

      expect(statement.msg).toBe('rejected >>> REDACTED <<<');
      expect(statement.data?.note).toBe('ok');
    });

    it('caps the sealed line and sets _truncated when over LOG_MAX_BYTES', () => {
      vi.stubEnv('LOG_MAX_BYTES', '180');
      logger.info('x'.repeat(400));

      const payloadLines: string[] = consoleLogSpy.mock.calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => line.includes('_truncated'));

      expect(payloadLines).toHaveLength(1);
      expect(Buffer.byteLength(payloadLines[0], 'utf8')).toBeLessThanOrEqual(180);

      const statement: { _truncated?: boolean; msg?: string } = JSON.parse(payloadLines[0]) as {
        _truncated?: boolean;
        msg?: string;
      };
      expect(statement._truncated).toBe(true);
    });

    it('caps the pretty emitted line, not compact JSON only', () => {
      vi.stubEnv('LOG_PRETTY', '1');
      vi.stubEnv('LOG_MAX_BYTES', '220');
      logger.info('x'.repeat(400));

      const payloadLines: string[] = consoleLogSpy.mock.calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => line.includes('_truncated'));

      expect(payloadLines).toHaveLength(1);
      expect(Buffer.byteLength(payloadLines[0], 'utf8')).toBeLessThanOrEqual(220);
    });

    it('keeps an oversize err line at or under LOG_MAX_BYTES', () => {
      vi.stubEnv('LOG_MAX_BYTES', '240');
      logger.error(new Error('e'.repeat(5000)));

      const payloadLines: string[] = consoleErrorSpy.mock.calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => line.includes('_truncated') || line.includes('TestLogger'));

      expect(payloadLines.length).toBeGreaterThan(0);
      expect(Buffer.byteLength(payloadLines[payloadLines.length - 1], 'utf8')).toBeLessThanOrEqual(240);
    });

    it('emits the fallback when LOG_MAX_BYTES equals the fallback size', () => {
      const maxBytes: number = Buffer.byteLength('{"_truncated":true}', 'utf8');
      vi.stubEnv('LOG_MAX_BYTES', String(maxBytes));
      logger.info('x'.repeat(400));

      const payloadLines: string[] = consoleLogSpy.mock.calls
        .map((args: unknown[]) => String(args[0]))
        .filter((line: string) => !line.includes('@mu-ts/logger ready'));

      expect(payloadLines).toHaveLength(1);
      expect(payloadLines[0]).toBe('{"_truncated":true}');
      expect(Buffer.byteLength(payloadLines[0], 'utf8')).toBeLessThanOrEqual(maxBytes);
    });
  });

  it('sampled @inOut at debug does not emit argument values', () => {
    vi.stubEnv('LOG_LEVEL', 'info');
    vi.stubEnv('LOG_SAMPLE_RATE', '1');
    LoggerService.resetFiltersForTests();
    LoggerService.refreshSampling();

    class Wallet {
      public peek(secret: string): string {
        return secret;
      }
    }

    type MethodDecoratorFn = (
      target: object,
      propertyKey: string,
      descriptor: PropertyDescriptor | undefined,
    ) => PropertyDescriptor;

    const decorate: MethodDecoratorFn = inOut({ atLevel: 'debug' }) as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = decorate(
      Wallet.prototype,
      'peek',
      Object.getOwnPropertyDescriptor(Wallet.prototype, 'peek'),
    );

    const secret: string = 'super-secret-wallet-pin-9999';
    descriptor.value.call(new Wallet(), secret);

    const emitted: string = [
      ...consoleDebugSpy.mock.calls,
      ...consoleLogSpy.mock.calls,
    ].map((args: unknown[]) => String(args[0])).join('\n');

    expect(emitted).toContain('inOut -->');
    expect(emitted).not.toContain(secret);
  });
});
