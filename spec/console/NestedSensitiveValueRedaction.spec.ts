import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import {
  CreditCardLoggerFilter,
  Logger,
  LoggerFactory,
  LoggerFilter,
  LoggerService,
  SensitiveNameLoggerFilter,
  inOut,
} from '../../src';
import { ConsoleLogger } from '../../src/console/ConsoleLogger';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';
import { DefaultLevels } from '../../src/interfaces/DefaultLevels';

/**
 * Spec for name redaction of nested log values.
 *
 * SensitiveNameLoggerFilter redacts any value whose field name is sensitive.
 * ConsoleLogger.serialize must apply that decision to objects and arrays
 * before it walks children, and must keep walking every other object and array
 * so nested sensitive names are still checked.
 *
 * Paths that do not share this serializer check are not covered here:
 * - ConsoleLogger.child() never forwards filters.
 * - Error objects are copied onto statement.err and printed by toString
 *   without the replacer.
 * - duration() records timer labels only.
 * - statement.msg is not passed through serialize.
 * - booleans and other non-string, non-number leaves are returned before
 *   the name filter, and the object/array fix does not cover them.
 */

const REDACTED = '>>> REDACTED <<<';
const PASSWORD_OBJECT = 'placeholder-password-object';
const SECRET_ARRAY = 'placeholder-secret-array';
const BANK_ACCOUNT = 'placeholder-bank-account';
const CARD_CVV = 'placeholder-card-cvv';
const PASSWORD_STRING = 'placeholder-password-string';
const PWD_STRING = 'placeholder-pwd-string';
const VISIBLE_NOTE = 'visible-note';
const VISIBLE_LABEL = 'visible-label';
const VISIBLE_NAME = 'visible-name';

type Sink = 'debug' | 'log' | 'warn' | 'error';

interface LoggerServiceState {
  filters?: LoggerFilter[];
  loggerFactory?: LoggerFactory;
  cache: Record<string, Logger>;
  defaultLevels?: DefaultLevels;
}

function serviceState(): LoggerServiceState {
  return LoggerService as unknown as LoggerServiceState;
}

function restoreLoggerService(previous: LoggerServiceState): void {
  const state: LoggerServiceState = serviceState();
  state.filters = previous.filters;
  state.loggerFactory = previous.loggerFactory;
  state.cache = previous.cache;
  state.defaultLevels = previous.defaultLevels;
}

function snapshotLoggerService(): LoggerServiceState {
  const state: LoggerServiceState = serviceState();
  return {
    filters: state.filters ? [...state.filters] : undefined,
    loggerFactory: state.loggerFactory,
    cache: state.cache,
    defaultLevels: state.defaultLevels ? { ...state.defaultLevels } : undefined,
  };
}

function withRealLogger<T>(run: () => T): T {
  const previous: LoggerServiceState = snapshotLoggerService();
  const state: LoggerServiceState = serviceState();
  state.cache = { ...state.cache };
  LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
  try {
    const result: T = run();
    if (result && typeof (result as unknown as { then?: unknown }).then === 'function') {
      return (result as unknown as Promise<unknown>).finally(() => restoreLoggerService(previous)) as T;
    }
    restoreLoggerService(previous);
    return result;
  } catch (error: unknown) {
    restoreLoggerService(previous);
    throw error;
  }
}

let sequence = 0;

function nextName(): string {
  sequence += 1;
  return `nested-sensitive-${sequence}`;
}

function sensitiveFilter(): SensitiveNameLoggerFilter {
  return new SensitiveNameLoggerFilter();
}

function createLogger(filters: LoggerFilter[] = [sensitiveFilter()]): ConsoleLogger {
  return new ConsoleLogger(
    { name: nextName(), level: 'trace' },
    new ConsoleLoggerFactory(),
    filters,
  );
}

function writtenLines(spy: sinon.SinonStub): string {
  return spy.args.map((args: unknown[]) => args.map((part: unknown) => String(part)).join(' ')).join('\n');
}

function capture(sink: Sink, write: () => void): string {
  const spy: sinon.SinonStub = sinon.stub(console, sink);
  try {
    write();
    expect(spy.called, `console.${sink} was not called`).to.equal(true);
    return writtenLines(spy);
  } finally {
    spy.restore();
  }
}

async function captureAsync(sink: Sink, write: () => Promise<void>): Promise<string> {
  const spy: sinon.SinonStub = sinon.stub(console, sink);
  try {
    await write();
    expect(spy.called, `console.${sink} was not called`).to.equal(true);
    return writtenLines(spy);
  } finally {
    spy.restore();
  }
}

function expectRedacted(output: string, secrets: string[], kept: string[] = []): void {
  expect(output, output).to.include(REDACTED);
  secrets.forEach((secret: string) => {
    expect(output, output).to.not.include(secret);
  });
  kept.forEach((value: string) => {
    expect(output, output).to.include(value);
  });
}

function passwordObject(): Record<string, unknown> {
  return {
    username: VISIBLE_NAME,
    password: { innerPlain: PASSWORD_OBJECT },
  };
}

function secretArray(): Record<string, unknown> {
  return {
    username: VISIBLE_NAME,
    secret: [SECRET_ARRAY],
  };
}

function bankObject(): Record<string, unknown> {
  return {
    username: VISIBLE_NAME,
    bank: { account: BANK_ACCOUNT, routing: 'placeholder-routing' },
  };
}

function cardObject(): Record<string, unknown> {
  return {
    username: VISIBLE_NAME,
    card: { cvv: CARD_CVV, holder: 'placeholder-holder' },
  };
}

describe('Nested sensitive values are redacted before they are written', () => {
  const methods: Array<{ name: string; sink: Sink; call: (logger: ConsoleLogger, payload: unknown) => void }> = [
    { name: 'trace', sink: 'debug', call: (logger, payload) => logger.trace('payment body', payload) },
    { name: 'debug', sink: 'debug', call: (logger, payload) => logger.debug('payment body', payload) },
    { name: 'info', sink: 'log', call: (logger, payload) => logger.info('payment body', payload) },
    { name: 'warn', sink: 'warn', call: (logger, payload) => logger.warn('payment body', payload) },
    { name: 'error', sink: 'error', call: (logger, payload) => logger.error('payment body', payload) },
    { name: 'fatal', sink: 'error', call: (logger, payload) => logger.fatal('payment body', payload) },
    { name: 'log', sink: 'log', call: (logger, payload) => logger.log('info', 'payment body', payload) },
  ];

  methods.forEach(({ name, sink, call }) => {
    it(`${name} redacts a sensitive object, a sensitive array, and nested sensitive strings`, () => {
      const logger: ConsoleLogger = createLogger();
      const payload: Record<string, unknown> = {
        username: VISIBLE_NAME,
        password: { innerPlain: PASSWORD_OBJECT },
        secret: [SECRET_ARRAY],
        bank: { account: BANK_ACCOUNT },
        card: { cvv: CARD_CVV },
        note: VISIBLE_NOTE,
        profile: {
          password: PASSWORD_STRING,
          attempts: [{ pwd: PWD_STRING, label: VISIBLE_LABEL }],
        },
      };
      const original: string = JSON.stringify(payload);

      const output: string = capture(sink, () => call(logger, payload));

      expect(JSON.stringify(payload), 'logging must not change the caller object').to.equal(original);
      expectRedacted(
        output,
        [PASSWORD_OBJECT, SECRET_ARRAY, BANK_ACCOUNT, CARD_CVV, PASSWORD_STRING, PWD_STRING],
        [VISIBLE_NAME, VISIBLE_NOTE, VISIBLE_LABEL],
      );
    });
  });

  it('info redacts a password object when the sensitive-name filter is the only filter', () => {
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', passwordObject()));
    expectRedacted(output, [PASSWORD_OBJECT], [VISIBLE_NAME]);
    expect(output, output).to.not.include('innerPlain');
  });

  it('info redacts a secret array of strings', () => {
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', secretArray()));
    expectRedacted(output, [SECRET_ARRAY], [VISIBLE_NAME]);
  });

  it('info redacts a bank object instead of judging its inner field names', () => {
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', bankObject()));
    expectRedacted(output, [BANK_ACCOUNT, 'placeholder-routing'], [VISIBLE_NAME]);
    expect(output, output).to.not.include('"account"');
  });

  it('info redacts a card object and a password array of objects', () => {
    const logger: ConsoleLogger = createLogger();
    const payload: Record<string, unknown> = {
      ...cardObject(),
      password: [{ innerPlain: PASSWORD_OBJECT }],
      Secret: [SECRET_ARRAY],
      'shared secret': { innerPlain: 'placeholder-shared-secret' },
      pwd: { innerPlain: 'placeholder-pwd-object' },
    };
    const output: string = capture('log', () => logger.info('payment body', payload));
    expectRedacted(
      output,
      [CARD_CVV, 'placeholder-holder', PASSWORD_OBJECT, SECRET_ARRAY, 'placeholder-shared-secret', 'placeholder-pwd-object'],
      [VISIBLE_NAME],
    );
  });

  it('info replaces an empty sensitive object and an empty sensitive array with the redaction token', () => {
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', { password: {}, secret: [] }));
    expect(output, output).to.include(REDACTED);
    expect(output, output).to.not.include('"password": {}');
    expect(output, output).to.not.include('"secret": []');
  });

  it('info leaves a null sensitive field in place and still redacts string and number values', () => {
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', {
      password: null,
      secret: PASSWORD_STRING,
      bank: 900001,
      username: VISIBLE_NAME,
    }));
    expect(output, output).to.include('"password": null');
    expectRedacted(output, [PASSWORD_STRING, '900001'], [VISIBLE_NAME]);
  });

  it('keeps walking non-sensitive objects when a credit-card filter is also registered', () => {
    const logger: ConsoleLogger = createLogger([
      new CreditCardLoggerFilter(),
      sensitiveFilter(),
    ]);
    const payload: Record<string, unknown> = {
      username: VISIBLE_NAME,
      note: VISIBLE_NOTE,
      password: { innerPlain: PASSWORD_OBJECT },
      profile: {
        password: PASSWORD_STRING,
        label: VISIBLE_LABEL,
      },
    };
    const output: string = capture('log', () => logger.info('payment body', payload));
    expectRedacted(output, [PASSWORD_OBJECT, PASSWORD_STRING], [VISIBLE_NAME, VISIBLE_NOTE, VISIBLE_LABEL]);
    expect(output, output).to.not.include('[object Object]');
  });

  it('redacts a sensitive object stored on a class instance', () => {
    class PaymentDraft {
      public username: string = VISIBLE_NAME;

      public bank: { account: string } = { account: BANK_ACCOUNT };
    }
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', new PaymentDraft()));
    expectRedacted(output, [BANK_ACCOUNT], [VISIBLE_NAME]);
  });

  it('redacts a sensitive array nested in a top-level array argument', () => {
    const logger: ConsoleLogger = createLogger();
    const output: string = capture('log', () => logger.info('payment body', [{ secret: [SECRET_ARRAY], username: VISIBLE_NAME }]));
    expectRedacted(output, [SECRET_ARRAY], [VISIBLE_NAME]);
  });

  it('redacts nested sensitive values when filters are passed to LoggerService.named', () => {
    withRealLogger(() => {
      const logger: Logger = LoggerService.named(
        { name: nextName(), level: 'trace' },
        [sensitiveFilter()],
      );
      const output: string = capture('log', () => logger.info('payment body', passwordObject()));
      expectRedacted(output, [PASSWORD_OBJECT], [VISIBLE_NAME]);
    });
  });

  it('redacts nested sensitive values when the filter is registered on LoggerService', () => {
    withRealLogger(() => {
      LoggerService.registerFilter(sensitiveFilter());
      const logger: Logger = LoggerService.named({ name: nextName(), level: 'trace' });
      const output: string = capture('log', () => logger.info('payment body', secretArray()));
      expectRedacted(output, [SECRET_ARRAY], [VISIBLE_NAME]);
    });
  });

  it('redacts nested sensitive arguments and results logged by synchronous inOut', () => {
    withRealLogger(() => {
      LoggerService.registerFilter(sensitiveFilter());

      class NestedSecretProbe {
        public accept(body: unknown): unknown {
          return body;
        }
      }

      const decorator: PropertyDescriptor = inOut({ atLevel: 'fatal' })(
        NestedSecretProbe.prototype,
        'accept',
        Object.getOwnPropertyDescriptor(NestedSecretProbe.prototype, 'accept'),
      );
      const output: string = capture('error', () => {
        decorator.value.call(new NestedSecretProbe(), passwordObject());
      });
      expectRedacted(output, [PASSWORD_OBJECT], [VISIBLE_NAME]);
    });
  });

  it('redacts nested sensitive arguments and results logged by async inOut', async () => {
    await withRealLogger(async () => {
      LoggerService.registerFilter(sensitiveFilter());

      class NestedSecretProbeAsync {
        public async acceptLater(body: unknown): Promise<unknown> {
          return body;
        }
      }

      const decorator: PropertyDescriptor = inOut({ atLevel: 'fatal' })(
        NestedSecretProbeAsync.prototype,
        'acceptLater',
        Object.getOwnPropertyDescriptor(NestedSecretProbeAsync.prototype, 'acceptLater'),
      );
      const output: string = await captureAsync('error', async () => {
        await decorator.value.call(new NestedSecretProbeAsync(), secretArray());
      });
      expectRedacted(output, [SECRET_ARRAY], [VISIBLE_NAME]);
    });
  });
});
