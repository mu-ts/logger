import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import {
  CreditCardLoggerFilter,
  inOut,
  Logger,
  LoggerFilter,
  LoggerService,
  LogLevelString,
  SensitiveNameLoggerFilter,
  ToRedact,
} from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';
import { MockLoggerFactory } from '../mock/MockLoggerFactory';

/**
 * Redaction spec for loggers created before LoggerService.registerFilter().
 * Cached decorator and named loggers keep the empty filter list from creation
 * time, so these tests fail until filters registered later are applied.
 */

const CARD_PLACEHOLDER = '0000000000000000';
const SECRET_PLACEHOLDER = 'placeholder-token';
const API_TOKEN_PLACEHOLDER = 'placeholder-api-token';

type ConsoleMethod = 'debug' | 'log' | 'warn' | 'error';

const CONSOLE_METHOD: Record<LogLevelString, ConsoleMethod> = {
  trace: 'debug',
  debug: 'debug',
  info: 'log',
  warn: 'warn',
  error: 'error',
  fatal: 'error',
};

class TokenFieldFilter implements LoggerFilter {
  public redact({ fieldName, value }: ToRedact): unknown {
    if (fieldName === 'apiToken') return '>>> REDACTED <<<';
    return value;
  }
}

class PlaceholderValueFilter implements LoggerFilter {
  public redact({ value }: ToRedact): unknown {
    if (value === SECRET_PLACEHOLDER) return '>>> REDACTED <<<';
    return value;
  }
}

function applyInOut(
  ctor: new (...args: never[]) => unknown,
  methodName: string,
  config?: { atLevel?: LogLevelString },
): void {
  const descriptor: PropertyDescriptor | undefined = Object.getOwnPropertyDescriptor(ctor.prototype, methodName);
  const wrapped: PropertyDescriptor = inOut(config)(ctor.prototype, methodName, descriptor);
  Object.defineProperty(ctor.prototype, methodName, wrapped);
}

function captured(method: ConsoleMethod, run: () => void): string {
  const stub = sinon.stub(console, method);
  try {
    run();
  } finally {
    stub.restore();
  }
  return stub.getCalls().map((call) => call.args.map((part) => String(part)).join(' ')).join('\n');
}

async function capturedAsync(method: ConsoleMethod, run: () => Promise<void>): Promise<string> {
  const stub = sinon.stub(console, method);
  try {
    await run();
  } finally {
    stub.restore();
  }
  return stub.getCalls().map((call) => call.args.map((part) => String(part)).join(' ')).join('\n');
}

function expectRedacted(output: string, ...rawValues: string[]): void {
  expect(output, 'expected a log line').to.not.equal('');
  rawValues.forEach((raw: string) => {
    expect(output, 'sensitive value reached the log stream').to.not.include(raw);
  });
  expect(output).to.include('>>> REDACTED <<<');
}

class EarlyRaisedPayment {
  public submit(card: string, body: { secret: string }): { card: string; secret: string } {
    return { card, secret: body.secret };
  }
}

class EarlySyncPayment {
  public submit(card: string, body: { password: string }): { card: string; password: string } {
    return { card, password: body.password };
  }
}

class EarlyAsyncPayment {
  public submit(card: string): Promise<{ card: string }> {
    return Promise.resolve({ card });
  }
}

class EarlyTracePayment {
  public submit(card: string): string {
    return card;
  }
}

class LateSyncPayment {
  public submit(card: string): string {
    return card;
  }
}

describe('early logger creation drops later redaction filters', () => {
  let levelBefore: LogLevelString;
  let earlyInfoLogger: Logger;
  let earlyExplicitLogger: Logger;

  before(() => {
    LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
    levelBefore = LoggerService.getLevel();

    earlyInfoLogger = LoggerService.named({ name: 'EarlyModuleLogger', level: 'info' });
    earlyExplicitLogger = LoggerService.named({ name: 'EarlyExplicitLogger', level: 'debug' });

    applyInOut(EarlyRaisedPayment, 'submit');

    LoggerService.setLevel('debug');
    applyInOut(EarlySyncPayment, 'submit');
    applyInOut(EarlyAsyncPayment, 'submit');

    LoggerService.setLevel('trace');
    applyInOut(EarlyTracePayment, 'submit', { atLevel: 'trace' });

    LoggerService.setLevel(levelBefore);

    LoggerService.registerFilter(new CreditCardLoggerFilter());
    LoggerService.registerFilter(new SensitiveNameLoggerFilter());
  });

  after(() => {
    LoggerService.setLevel(levelBefore);
    LoggerService.setLoggerFactory(new MockLoggerFactory());
  });

  it('redacts sync inOut arguments and return values when filters are registered after decoration', () => {
    const output: string = captured('debug', () => {
      const returned = new EarlySyncPayment().submit(CARD_PLACEHOLDER, { password: SECRET_PLACEHOLDER });
      expect(returned.card).to.equal(CARD_PLACEHOLDER);
      expect(returned.password).to.equal(SECRET_PLACEHOLDER);
    });

    expectRedacted(output, CARD_PLACEHOLDER, SECRET_PLACEHOLDER);
  });

  it('redacts async inOut arguments and resolved values when filters are registered after decoration', async () => {
    const output: string = await capturedAsync('debug', async () => {
      const returned = await new EarlyAsyncPayment().submit(CARD_PLACEHOLDER);
      expect(returned.card).to.equal(CARD_PLACEHOLDER);
    });

    expectRedacted(output, CARD_PLACEHOLDER);
  });

  it('redacts inOut arguments after startup raises the cached decorator logger to debug', () => {
    LoggerService.named({ name: 'EarlyRaisedPayment.inOut', level: 'debug' });

    const output: string = captured('debug', () => {
      const returned = new EarlyRaisedPayment().submit(CARD_PLACEHOLDER, { secret: SECRET_PLACEHOLDER });
      expect(returned.card).to.equal(CARD_PLACEHOLDER);
      expect(returned.secret).to.equal(SECRET_PLACEHOLDER);
    });

    expectRedacted(output, CARD_PLACEHOLDER, SECRET_PLACEHOLDER);
  });

  it('redacts inOut trace arguments and return values when filters are registered after decoration', () => {
    const output: string = captured('debug', () => {
      const returned = new EarlyTracePayment().submit(CARD_PLACEHOLDER);
      expect(returned).to.equal(CARD_PLACEHOLDER);
    });

    expectRedacted(output, CARD_PLACEHOLDER);
  });

  (['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as LogLevelString[]).forEach((level: LogLevelString) => {
    it(`redacts ${level} data on a named logger created before registerFilter`, () => {
      earlyInfoLogger.setLevel(level);
      const output: string = captured(CONSOLE_METHOD[level], () => {
        earlyInfoLogger.log(level, {
          cardNumber: CARD_PLACEHOLDER,
          password: SECRET_PLACEHOLDER,
        });
      });
      earlyInfoLogger.setLevel('info');

      expectRedacted(output, CARD_PLACEHOLDER, SECRET_PLACEHOLDER);
    });
  });

  it('applies a filter registered after the cached logger has already written a statement', () => {
    earlyInfoLogger.setLevel('info');
    captured('log', () => {
      earlyInfoLogger.info({ note: 'warmup' });
    });

    LoggerService.registerFilter(new PlaceholderValueFilter());

    const output: string = captured('log', () => {
      earlyInfoLogger.info({ note: SECRET_PLACEHOLDER });
    });

    expectRedacted(output, SECRET_PLACEHOLDER);
  });

  it('applies filters passed to a later named() call for an already cached logger', () => {
    LoggerService.named({ name: 'EarlyExplicitLogger', level: 'debug' }, [new TokenFieldFilter()]);

    const output: string = captured('debug', () => {
      earlyExplicitLogger.debug({ apiToken: API_TOKEN_PLACEHOLDER });
    });

    expectRedacted(output, API_TOKEN_PLACEHOLDER);
  });

  it('redacts inOut payloads when the decorator runs after filters are registered', () => {
    LoggerService.setLevel('debug');
    applyInOut(LateSyncPayment, 'submit');
    LoggerService.setLevel(levelBefore);

    const output: string = captured('debug', () => {
      const returned = new LateSyncPayment().submit(CARD_PLACEHOLDER);
      expect(returned).to.equal(CARD_PLACEHOLDER);
    });

    expectRedacted(output, CARD_PLACEHOLDER);
  });
});
