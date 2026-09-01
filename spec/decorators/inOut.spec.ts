import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { inOut, LoggerService, type LogLevelString } from '../../src';
import { resetDecoratorDeprecationForTests } from '../../src/decorators/deprecation';
import { MockLogger } from '../mock/MockLogger';
import { MockLoggerFactory } from '../mock/MockLoggerFactory';
import { MockLoggerStatement } from '../mock/MockLoggerStatement';

describe('@inOut', () => {
  const loggerFactory: MockLoggerFactory = new MockLoggerFactory();
  LoggerService.setLoggerFactory(loggerFactory);

  beforeEach(() => {
    resetDecoratorDeprecationForTests();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  type MethodDecoratorFn = (
    target: object,
    propertyKey: string,
    descriptor: PropertyDescriptor | undefined,
  ) => PropertyDescriptor;

  class TestClass {
    constructor() {}

    public doSync(value: string): string {
      return ` --> ${value}`;
    }

    public async doASync(value: string): Promise<string> {
      return new Promise(resolve => setTimeout(() => resolve(` --> ${value}`), 25));
    }
  }

  it('define without error.', () => {
    expect(inOut()).toBeDefined();
  });

  it('warns once per process on the factory, not on each method call', () => {
    const doInOut: MethodDecoratorFn = inOut() as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = doInOut(
      TestClass.prototype,
      'doSync',
      Object.getOwnPropertyDescriptor(TestClass.prototype, 'doSync'),
    );
    inOut();
    descriptor.value('test-1');
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(console.warn).mock.calls[0][0])).toMatch(/deprecated/);
  });

  describe('on synchronous functions', () => {
    const testSynchronous = (level?: LogLevelString) => {
      const functionName: string = 'doSync';
      const config = (level) ? { atLevel: level } : undefined;
      const doInOut: MethodDecoratorFn = inOut(config) as MethodDecoratorFn;
      const descriptor: PropertyDescriptor = doInOut(
        TestClass.prototype,
        functionName,
        Object.getOwnPropertyDescriptor(TestClass.prototype, functionName),
      );

      expect(descriptor).toBeDefined();

      const argument: string = 'test-1';

      const logger: MockLogger = LoggerService.named(`TestClass.inOut`) as MockLogger;
      logger.clearLogStatements();

      descriptor.value(argument);

      const statements: MockLoggerStatement[] = logger.getLogStatements();

      expect(statements).toHaveLength(2);

      expect(statements[0]).toHaveProperty('type', `log.${level || 'debug'}`);
      expect(statements[0]).toHaveProperty('params');
      const statementIn: any = statements[0].getParams()[0];
      expect(statementIn).toHaveProperty('func', `${functionName}()`);
      expect(statementIn).toHaveProperty('clazz', 'TestClass');
      expect(statementIn).toHaveProperty('msg', 'inOut -->');
      expect(statementIn).toHaveProperty('argCount', 1);
      expect(statementIn.args).toBeUndefined();

      expect(statements[1]).toHaveProperty('type', `log.${level || 'debug'}`);
      expect(statements[1]).toHaveProperty('params');
      const statementOut: any = statements[1].getParams()[0];
      expect(statementOut).toHaveProperty('func', `${functionName}()`);
      expect(statementOut).toHaveProperty('clazz', 'TestClass');
      expect(statementOut).toHaveProperty('msg', 'inOut <--');
      expect(statementOut).toHaveProperty('settled', true);
      expect(statementOut.result).toBeUndefined();
    };

    it('at default level (debug).', () => testSynchronous());
    it('at trace level.', () => testSynchronous('trace'));
    it('at debug level.', () => testSynchronous('debug'));
    it('at info level.', () => testSynchronous('info'));
    it('at warn level.', () => testSynchronous('warn'));
    it('at error level.', () => testSynchronous('error'));
    it('at fatal level.', () => testSynchronous('fatal'));
  });

  describe('on an asynchronous functions', () => {
    const testASynchronous = async (level?: LogLevelString) => {
      const functionName: string = 'doASync';
      const config = (level) ? { atLevel: level } : undefined;
      const doInOut: MethodDecoratorFn = inOut(config) as MethodDecoratorFn;
      const descriptor: PropertyDescriptor = doInOut(
        TestClass.prototype,
        functionName,
        Object.getOwnPropertyDescriptor(TestClass.prototype, functionName),
      );

      expect(descriptor).toBeDefined();

      const argument: string = 'test-1';

      const logger: MockLogger = LoggerService.named(`TestClass.inOut`) as MockLogger;
      logger.clearLogStatements();

      await descriptor.value(argument);

      const statements: MockLoggerStatement[] = logger.getLogStatements();

      expect(statements).toHaveLength(3);

      expect(statements[0]).toHaveProperty('type', `log.${level || 'debug'}`);
      expect(statements[0]).toHaveProperty('params');
      const statementIn: any = statements[0].getParams()[0];
      expect(statementIn).toHaveProperty('func', `${functionName}()`);
      expect(statementIn).toHaveProperty('clazz', 'TestClass');
      expect(statementIn).toHaveProperty('msg', 'inOut -->');
      expect(statementIn).toHaveProperty('argCount', 1);
      expect(statementIn.args).toBeUndefined();

      expect(statements[1]).toHaveProperty('type', `log.${level || 'debug'}`);
      expect(statements[1]).toHaveProperty('params');
      const statementMiddle: any = statements[1].getParams()[0];
      expect(statementMiddle).toHaveProperty('func', `${functionName}()`);
      expect(statementMiddle).toHaveProperty('clazz', 'TestClass');
      expect(statementMiddle).toHaveProperty('msg', 'inOut -- promisified function');
      expect(statementMiddle.result).toBeUndefined();

      expect(statements[2]).toHaveProperty('type', `log.${level || 'debug'}`);
      expect(statements[2]).toHaveProperty('params');
      const statementOut: any = statements[2].getParams()[0];
      expect(statementOut).toHaveProperty('func', `${functionName}()`);
      expect(statementOut).toHaveProperty('clazz', 'TestClass');
      expect(statementOut).toHaveProperty('msg', 'inOut <--');
      expect(statementOut).toHaveProperty('settled', true);
      expect(statementOut.result).toBeUndefined();
    };

    it('at default level (debug).', () => testASynchronous());
    it('at trace level.', () => testASynchronous('trace'));
    it('at debug level.', () => testASynchronous('debug'));
    it('at info level.', () => testASynchronous('info'));
    it('at warn level.', () => testASynchronous('warn'));
    it('at error level.', () => testASynchronous('error'));
    it('at fatal level.', () => testASynchronous('fatal'));
  });

  it('does not throw when the method returns null', () => {
    class NullableBox {
      public empty(): null {
        return null;
      }
    }

    const decorate: MethodDecoratorFn = inOut() as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = decorate(
      NullableBox.prototype,
      'empty',
      Object.getOwnPropertyDescriptor(NullableBox.prototype, 'empty'),
    );

    const logger: MockLogger = LoggerService.named('NullableBox.inOut') as MockLogger;
    logger.clearLogStatements();

    expect(descriptor.value.call(new NullableBox())).toBeNull();
    expect(logger.getLogStatements()).toHaveLength(2);
  });
});
