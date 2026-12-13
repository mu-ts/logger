import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { inOut, LoggerService, SensitiveNameLoggerFilter } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Placeholders stand in for credentials a caller passes to, or receives from,
 * a method decorated with inOut. They are not real secrets.
 */
const POSITIONAL_SECRET = 'PLACEHOLDER_POSITIONAL_SECRET';
const RETURN_SECRET = 'PLACEHOLDER_RETURN_SECRET';
const NAMED_FIELD_SECRET = 'PLACEHOLDER_NAMED_FIELD_SECRET';
const ASYNC_POSITIONAL_SECRET = 'PLACEHOLDER_ASYNC_POSITIONAL_SECRET';
const ASYNC_RETURN_SECRET = 'PLACEHOLDER_ASYNC_RETURN_SECRET';
const NUMERIC_SECRET = 900000001;
const NUMERIC_RETURN = 900000002;

/**
 * LoggerService keeps process-wide factory, level, filter, and instance state.
 * Reset it so each case exercises ConsoleLogger and the registered name filter
 * at the requested LOG_LEVEL, independent of other specs in the same process.
 */
type LoggerServiceState = {
  logLevel: string | undefined;
  cache: Record<string, unknown>;
  defaultLevels?: unknown;
  filters?: unknown;
  loggerFactory?: unknown;
};

function loggerServiceState(): LoggerServiceState {
  const service = LoggerService as unknown as LoggerServiceState;
  return {
    logLevel: process.env.LOG_LEVEL,
    cache: service.cache,
    defaultLevels: service.defaultLevels,
    filters: service.filters,
    loggerFactory: service.loggerFactory,
  };
}

function restoreLoggerService(state: LoggerServiceState): void {
  const service = LoggerService as unknown as LoggerServiceState;
  if (state.logLevel === undefined) delete process.env.LOG_LEVEL;
  else process.env.LOG_LEVEL = state.logLevel;
  service.cache = state.cache;
  service.defaultLevels = state.defaultLevels;
  service.filters = state.filters;
  service.loggerFactory = state.loggerFactory;
}

function useRealLogger(logLevel: string): LoggerServiceState {
  const previous: LoggerServiceState = loggerServiceState();
  process.env.LOG_LEVEL = logLevel;
  const service = LoggerService as unknown as LoggerServiceState;
  service.cache = {};
  service.defaultLevels = undefined;
  service.filters = undefined;
  service.loggerFactory = undefined;
  LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
  LoggerService.registerFilter(new SensitiveNameLoggerFilter());
  return previous;
}

/**
 * Applies @inOut() the same way the TypeScript decorator emit does: call inOut()
 * with the prototype, method name, and property descriptor, then install the result.
 * The class is decorated only after the real console logger and filter are in place.
 */
function decorateInOut(prototype: object, methodName: string): void {
  const descriptor: PropertyDescriptor | undefined = Object.getOwnPropertyDescriptor(prototype, methodName);
  if (!descriptor) {
    throw new Error(`Missing method ${methodName}`);
  }
  const decorated: PropertyDescriptor = inOut()(prototype, methodName, descriptor);
  Object.defineProperty(prototype, methodName, decorated);
}

function captureConsole(): { text: () => string; restore: () => void } {
  const methods = ['debug', 'log', 'info', 'warn', 'error'] as const;
  const spies = methods.map((method) => sinon.spy(console, method));
  return {
    text: () => spies
      .flatMap((spy) => spy.args.map((args) => args.map((part) => String(part)).join(' ')))
      .join('\n'),
    restore: () => {
      spies.forEach((spy) => spy.restore());
    },
  };
}

describe('inOut call tracing secret disclosure', () => {
  afterEach(() => {
    sinon.restore();
  });

  it('does not write a positional argument or the return value when the process level is debug', () => {
    const previous: LoggerServiceState = useRealLogger('debug');

    class Gateway {
      public accept(label: string, positional: string, details: { password: string }): string {
        expect(label).to.equal('caller-label');
        expect(details.password).to.equal(NAMED_FIELD_SECRET);
        return RETURN_SECRET;
      }
    }

    decorateInOut(Gateway.prototype, 'accept');

    const capture = captureConsole();
    try {
      const returned: string = new Gateway().accept('caller-label', POSITIONAL_SECRET, {
        password: NAMED_FIELD_SECRET,
      });
      expect(returned).to.equal(RETURN_SECRET);
      const written: string = capture.text();
      expect(written).to.not.include(POSITIONAL_SECRET);
      expect(written).to.not.include(RETURN_SECRET);
      expect(written).to.not.include(NAMED_FIELD_SECRET);
    } finally {
      capture.restore();
      restoreLoggerService(previous);
    }
  });

  it('does not write a positional argument or the resolved return value of an async method at debug', async () => {
    const previous: LoggerServiceState = useRealLogger('debug');

    class Gateway {
      public async accept(positional: string): Promise<string> {
        expect(positional).to.equal(ASYNC_POSITIONAL_SECRET);
        return ASYNC_RETURN_SECRET;
      }
    }

    decorateInOut(Gateway.prototype, 'accept');

    const capture = captureConsole();
    try {
      const returned: string = await new Gateway().accept(ASYNC_POSITIONAL_SECRET);
      expect(returned).to.equal(ASYNC_RETURN_SECRET);
      const written: string = capture.text();
      expect(written).to.not.include(ASYNC_POSITIONAL_SECRET);
      expect(written).to.not.include(ASYNC_RETURN_SECRET);
    } finally {
      capture.restore();
      restoreLoggerService(previous);
    }
  });

  it('does not write a numeric positional argument or numeric return value when the process level is trace', () => {
    const previous: LoggerServiceState = useRealLogger('trace');

    class Gateway {
      public accept(positional: number): number {
        expect(positional).to.equal(NUMERIC_SECRET);
        return NUMERIC_RETURN;
      }
    }

    decorateInOut(Gateway.prototype, 'accept');

    const capture = captureConsole();
    try {
      const returned: number = new Gateway().accept(NUMERIC_SECRET);
      expect(returned).to.equal(NUMERIC_RETURN);
      const written: string = capture.text();
      expect(written).to.not.include(String(NUMERIC_SECRET));
      expect(written).to.not.include(String(NUMERIC_RETURN));
    } finally {
      capture.restore();
      restoreLoggerService(previous);
    }
  });
});
