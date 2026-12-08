import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import {
  CreditCardLoggerFilter,
  inOut,
  Logger,
  LoggerFactory,
  LoggerFilter,
  LoggerService,
  LogLevelString,
  SensitiveNameLoggerFilter,
} from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Spec for the redaction-marker bypass in ConsoleLogger serialization.
 *
 * These tests fail while a caller-supplied value that merely contains the
 * substring REDACTED is returned before any filter runs. They pass when every
 * string and number is still passed through the registered filters, and the
 * replacement token is left alone only when the entire value is that token.
 *
 * The digit sequences below are the same synthetic fixtures already used by
 * spec/filters/CreditCardLoggerFilter.spec.ts. The secret field uses an
 * obvious placeholder, not a real credential.
 */
describe('ConsoleLogger redaction marker', () => {
  const cardNumber: string = '4111111111111111';
  const spacedCardNumber: string = '1234 5678 9012 3456';
  const bankDigits: string = '123456789012';
  const secretPlaceholder: string = 'placeholder-secret';
  const marker: string = 'REDACTED';
  const replacementToken: string = '>>> REDACTED <<<';
  const anchor: string = 'ticket-anchor';
  const freeTextLabel: string = 'customer-note';

  let consoleLogSpy: sinon.SinonSpy;
  let consoleDebugSpy: sinon.SinonSpy;
  let consoleWarnSpy: sinon.SinonSpy;
  let consoleErrorSpy: sinon.SinonSpy;

  const spies = (): sinon.SinonSpy[] => [consoleLogSpy, consoleDebugSpy, consoleWarnSpy, consoleErrorSpy];

  beforeEach(() => {
    consoleLogSpy = sinon.stub(console, 'log');
    consoleDebugSpy = sinon.stub(console, 'debug');
    consoleWarnSpy = sinon.stub(console, 'warn');
    consoleErrorSpy = sinon.stub(console, 'error');
  });

  afterEach(() => {
    spies().forEach((spy: sinon.SinonSpy) => spy.restore());
  });

  function leakedFields(): Record<string, unknown> {
    return {
      ticket: anchor,
      comment: `${freeTextLabel} ${cardNumber} ${marker}`,
      spaced: `${spacedCardNumber} ${marker}`,
      bank: `${bankDigits} ${marker}`,
      password: `${secretPlaceholder} ${marker}`,
      nested: {
        secret: `${secretPlaceholder}${marker}`,
        notes: [`${freeTextLabel} ${cardNumber} ${marker}`],
      },
    };
  }

  function cleanFields(): Record<string, unknown> {
    return {
      ticket: anchor,
      comment: `${freeTextLabel} ${cardNumber}`,
      spaced: spacedCardNumber,
      bank: bankDigits,
      password: secretPlaceholder,
      nested: {
        secret: secretPlaceholder,
        notes: [`${freeTextLabel} ${cardNumber}`],
      },
    };
  }

  /**
   * Register both filters the way a service does, then build a logger through
   * LoggerService so the call goes ConsoleLoggerFactory -> ConsoleLogger.log
   * -> toStatement -> deepCopy -> serialize.
   */
  function withFilteredLogger(run: (logger: Logger) => void): void {
    const service = LoggerService as unknown as {
      loggerFactory?: LoggerFactory;
      filters?: LoggerFilter[];
      cache: Record<string, Logger>;
    };
    const previousFactory: LoggerFactory | undefined = service.loggerFactory;
    const previousFilters: LoggerFilter[] | undefined = service.filters;
    const previousCache: Record<string, Logger> = service.cache;

    service.cache = {};
    LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
    service.filters = [];
    LoggerService.registerFilter(new CreditCardLoggerFilter());
    LoggerService.registerFilter(new SensitiveNameLoggerFilter());

    try {
      const logger: Logger = LoggerService.named({
        name: `redaction-marker-${process.hrtime.bigint().toString()}`,
        level: 'trace',
      });
      run(logger);
    } finally {
      service.loggerFactory = previousFactory;
      service.filters = previousFilters;
      service.cache = previousCache;
    }
  }

  function loggedText(): string {
    return spies()
      .flatMap((spy: sinon.SinonSpy) => spy.args)
      .map((args: unknown[]) => String(args[0]))
      .join('\n');
  }

  function assertSensitiveValuesRedacted(output: string): void {
    expect(output).to.include(anchor);
    expect(output).to.include(freeTextLabel);
    expect(output).to.include(replacementToken);
    expect(output).to.not.include(cardNumber);
    expect(output).to.not.include(spacedCardNumber);
    expect(output).to.not.include(bankDigits);
    expect(output).to.not.include(secretPlaceholder);
  }

  const levels: LogLevelString[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

  levels.forEach((level: LogLevelString) => {
    it(`redacts card numbers and password fields that contain ${marker} when logged at ${level}`, () => {
      withFilteredLogger((logger: Logger) => {
        logger[level]('request', leakedFields());
        assertSensitiveValuesRedacted(loggedText());
      });
    });
  });

  it('redacts a value that contains the replacement token plus a card number', () => {
    withFilteredLogger((logger: Logger) => {
      logger.info('request', {
        ticket: anchor,
        comment: `${freeTextLabel} ${replacementToken} ${cardNumber}`,
        password: `${replacementToken} ${secretPlaceholder}`,
      });
      assertSensitiveValuesRedacted(loggedText());
    });
  });

  it('redacts marker-bearing fields passed through log()', () => {
    withFilteredLogger((logger: Logger) => {
      logger.log('info', 'request', leakedFields());
      assertSensitiveValuesRedacted(loggedText());
    });
  });

  it('redacts marker-bearing arguments and return values logged by inOut', () => {
    const previousLevel: LogLevelString = LoggerService.getLevel();
    LoggerService.setLevel('trace');
    try {
      withFilteredLogger(() => {
        class Intake {
          public accept(request: Record<string, unknown>): Record<string, unknown> {
            return request;
          }
        }

        const wrapped: PropertyDescriptor = inOut({ atLevel: 'info' })(
          Intake.prototype,
          'accept',
          Object.getOwnPropertyDescriptor(Intake.prototype, 'accept'),
        );
        Object.defineProperty(Intake.prototype, 'accept', wrapped);

        const request: Record<string, unknown> = leakedFields();
        new Intake().accept(request);
        assertSensitiveValuesRedacted(loggedText());
      });
    } finally {
      LoggerService.setLevel(previousLevel);
    }
  });

  it('still redacts the same fields when the marker is absent', () => {
    withFilteredLogger((logger: Logger) => {
      logger.info('request', cleanFields());
      assertSensitiveValuesRedacted(loggedText());
    });
  });

  it('keeps a password whose entire value is the replacement token', () => {
    withFilteredLogger((logger: Logger) => {
      logger.info('request', {
        ticket: anchor,
        comment: freeTextLabel,
        password: replacementToken,
      });
      const output: string = loggedText();
      expect(output).to.include(anchor);
      expect(output).to.include(freeTextLabel);
      expect(output).to.include(replacementToken);
      expect(output).to.not.include(secretPlaceholder);
      expect(output).to.not.include(cardNumber);
    });
  });
});
