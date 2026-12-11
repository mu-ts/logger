import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { duration, LoggerService } from '../../src';
import { resetDecoratorDeprecationForTests } from '../../src/decorators/deprecation';
import { MockLogger } from '../mock/MockLogger';
import { MockLoggerFactory } from '../mock/MockLoggerFactory';
import { MockLoggerStatement } from '../mock/MockLoggerStatement';

describe('@duration', () => {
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
    expect(duration()).toBeDefined();
  });

  it('warns once per process on the factory, not on each method call', () => {
    const doduration: MethodDecoratorFn = duration() as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = doduration(
      TestClass.prototype.constructor,
      'doSync',
      Object.getOwnPropertyDescriptor(TestClass.prototype, 'doSync'),
    );
    duration();
    descriptor.value('test');
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(String(vi.mocked(console.warn).mock.calls[0][0])).toMatch(/deprecated/);
  });

  it('measure a synchronous function', () => {
    const functionName: string = 'doSync';
    const doduration: MethodDecoratorFn = duration() as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = doduration(
      TestClass.prototype.constructor,
      functionName,
      Object.getOwnPropertyDescriptor(TestClass.prototype, functionName),
    );

    expect(descriptor).toBeDefined();

    const logger: MockLogger = LoggerService.named(`TestClass.duration`) as MockLogger;
    logger.clearLogStatements();

    descriptor.value('test');

    const statements: MockLoggerStatement[] = logger.getLogStatements();

    expect(statements).toHaveLength(2);
    expect(statements[0]).toHaveProperty('type', 'start');
    expect(statements[0]).toHaveProperty('params');
    expect(statements[0].getParams()[0]).toHaveProperty('label', functionName);

    expect(statements[1]).toHaveProperty('type', 'stop');
    expect(statements[1]).toHaveProperty('params');
    expect(statements[1].getParams()[0]).toHaveProperty('label', functionName);
  });

  it('measure an asynchronous function', async () => {
    const functionName: string = 'doASync';
    const doduration: MethodDecoratorFn = duration() as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = doduration(
      TestClass.prototype.constructor,
      functionName,
      Object.getOwnPropertyDescriptor(TestClass.prototype, functionName),
    );

    expect(descriptor).toBeDefined();

    const logger: MockLogger = LoggerService.named(`TestClass.duration`) as MockLogger;
    logger.clearLogStatements();

    await descriptor.value('test');

    const statements: MockLoggerStatement[] = logger.getLogStatements();

    expect(statements).toHaveLength(2);
    expect(statements[0]).toHaveProperty('type', 'start');
    expect(statements[0]).toHaveProperty('params');
    expect(statements[0].getParams()[0]).toHaveProperty('label', functionName);

    expect(statements[1]).toHaveProperty('type', 'stop');
    expect(statements[1]).toHaveProperty('params');
    expect(statements[1].getParams()[0]).toHaveProperty('label', functionName);
  });

  it('does not throw when the decorated method returns null', () => {
    class NullReturn {
      public run(): null {
        return null;
      }
    }

    const doduration: MethodDecoratorFn = duration() as MethodDecoratorFn;
    const descriptor: PropertyDescriptor = doduration(
      NullReturn.prototype.constructor,
      'run',
      Object.getOwnPropertyDescriptor(NullReturn.prototype, 'run'),
    );

    expect(() => descriptor.value.call(new NullReturn())).not.toThrow();
    expect(descriptor.value.call(new NullReturn())).toBeNull();
  });
});
