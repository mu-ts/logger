import { describe, expect, it } from 'vitest';

import { duration, LoggerService } from '../../src';
import { MockLogger } from '../mock/MockLogger';
import { MockLoggerFactory } from '../mock/MockLoggerFactory';
import { MockLoggerStatement } from '../mock/MockLoggerStatement';

describe('@duration', () => {
  const loggerFactory: MockLoggerFactory = new MockLoggerFactory();
  LoggerService.setLoggerFactory(loggerFactory);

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
});
