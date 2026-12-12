import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import {
  Logger, LoggerFactory, LoggerFilter, LoggerService, LogLevelString,
} from '../../src';
import { CreditCardLoggerFilter } from '../../src/filters/CreditCardLoggerFilter';
import { SensitiveNameLoggerFilter } from '../../src/filters/SensitiveNameLoggerFilter';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Published test numbers already used by CreditCardLoggerFilter.spec.ts.
 * Each one is a pattern that filter redacts when the same text is a value.
 * 12 digits and 17 digits are disjoint from the 16-digit test PAN so a
 * leftover longer key cannot satisfy a shorter assertion.
 */
const VISA_TEST = '4111111111111111';
const BANK_12 = '111122223333';
const BANK_17 = '99998888777766665';
const SPACED_TEST = '4000 0000 0000 0002';
const DASHED_TEST = '4000-0000-0000-0002';
const EMBEDDED_KEY = `acct-${VISA_TEST}`;

describe('card numbers in logged property names', () => {
  let consoleLogSpy: sinon.SinonSpy;
  let consoleDebugSpy: sinon.SinonSpy;
  let consoleWarnSpy: sinon.SinonSpy;
  let consoleErrorSpy: sinon.SinonSpy;

  const loggerWith = (...filters: LoggerFilter[]): Logger => new ConsoleLoggerFactory().newLogger(
    { name: 'CardKeyRedaction', level: 'trace' },
    filters,
  );

  const outputOf = (write: () => void): string => {
    consoleLogSpy.resetHistory();
    consoleDebugSpy.resetHistory();
    consoleWarnSpy.resetHistory();
    consoleErrorSpy.resetHistory();
    write();
    return [consoleLogSpy, consoleDebugSpy, consoleWarnSpy, consoleErrorSpy]
      .flatMap((spy: sinon.SinonSpy) => spy.args as unknown[][])
      .map((args: unknown[]) => args.map((part: unknown) => String(part)).join(' '))
      .join('\n');
  };

  /**
   * The number must be gone from stdout, and the non-sensitive marker must
   * still be there, so a fix cannot pass by dropping the whole statement.
   */
  const expectNumberAbsent = (output: string, number: string, marker: string): void => {
    expect(output, `stdout still contains ${number}`).to.not.include(number);
    expect(output, `stdout dropped the logged entry (${marker})`).to.include(marker);
  };

  beforeEach(() => {
    consoleLogSpy = sinon.spy(console, 'log');
    consoleDebugSpy = sinon.spy(console, 'debug');
    consoleWarnSpy = sinon.spy(console, 'warn');
    consoleErrorSpy = sinon.spy(console, 'error');
  });

  afterEach(() => {
    consoleLogSpy.restore();
    consoleDebugSpy.restore();
    consoleWarnSpy.restore();
    consoleErrorSpy.restore();
  });

  describe('credit card filter is registered', () => {
    const levelWriters: Array<{ level: LogLevelString; write: (logger: Logger, payload: unknown) => void }> = [
      { level: 'trace', write: (logger, payload) => logger.trace(payload) },
      { level: 'debug', write: (logger, payload) => logger.debug(payload) },
      { level: 'info', write: (logger, payload) => logger.info(payload) },
      { level: 'warn', write: (logger, payload) => logger.warn(payload) },
      { level: 'error', write: (logger, payload) => logger.error(payload) },
      { level: 'fatal', write: (logger, payload) => logger.fatal(payload) },
    ];

    levelWriters.forEach(({ level, write }) => {
      it(`redacts a test PAN used as a key when logging at ${level}`, () => {
        const logger: Logger = loggerWith(new CreditCardLoggerFilter());
        const payload: unknown = JSON.parse(`{"${VISA_TEST}":"level-${level}-note"}`);
        const output: string = outputOf(() => write(logger, payload));
        expectNumberAbsent(output, VISA_TEST, `level-${level}-note`);
      });
    });

    it('redacts a test PAN used as a key when log() is called directly', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${VISA_TEST}":"direct-log-note"}`);
      const output: string = outputOf(() => logger.log('info', payload));
      expectNumberAbsent(output, VISA_TEST, 'direct-log-note');
    });

    it('redacts a test PAN key whose value is a short string', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${VISA_TEST}":"ok"}`);
      const output: string = outputOf(() => logger.info('captured account map', payload));
      expectNumberAbsent(output, VISA_TEST, 'ok');
    });

    it('redacts a test PAN key whose value is a short number', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${VISA_TEST}":4242}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, '4242');
    });

    it('redacts a test PAN key whose value is an object', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${VISA_TEST}":{"label":"object-value-note"}}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'object-value-note');
    });

    it('redacts a test PAN key whose value is null', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${VISA_TEST}":null,"label":"null-value-note"}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'null-value-note');
    });

    it('redacts a test PAN key whose value is a boolean', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${VISA_TEST}":true,"label":"boolean-value-note"}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'boolean-value-note');
    });

    it('redacts a 12-digit account number used as a key', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${BANK_12}":"bank-12-note"}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, BANK_12, 'bank-12-note');
    });

    it('redacts a 17-digit account number used as a key', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"${BANK_17}":"bank-17-note"}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, BANK_17, 'bank-17-note');
    });

    it('redacts a spaced test PAN used as a key', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: Record<string, string> = { [SPACED_TEST]: 'spaced-note' };
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, SPACED_TEST, 'spaced-note');
    });

    it('redacts a dashed test PAN used as a key', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: Record<string, string> = { [DASHED_TEST]: 'dashed-note' };
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, DASHED_TEST, 'dashed-note');
    });

    it('redacts a test PAN embedded in a longer property name', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: Record<string, string> = { [EMBEDDED_KEY]: 'embedded-note' };
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'embedded-note');
    });

    it('redacts test PAN keys at every nesting level', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(
        `{"${VISA_TEST}":{"${BANK_12}":{"label":"deep-note","${BANK_17}":"inner-note"}}}`,
      );
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'deep-note');
      expectNumberAbsent(output, BANK_12, 'inner-note');
      expectNumberAbsent(output, BANK_17, 'inner-note');
    });

    it('redacts a test PAN key nested inside an array element of a plain object', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`{"accounts":[{"${VISA_TEST}":"element-note"}]}`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'element-note');
    });

    it('redacts a test PAN key when the logged value is an array', () => {
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const payload: unknown = JSON.parse(`[{"${VISA_TEST}":"array-note"}]`);
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'array-note');
    });

    it('redacts a test PAN key on a class instance', () => {
      class PaymentRecord {
        public note: string;

        public constructor(note: string) {
          this.note = note;
        }
      }
      const record: PaymentRecord = new PaymentRecord('class-note');
      (record as unknown as Record<string, string>)[VISA_TEST] = 'class-key-note';
      const logger: Logger = loggerWith(new CreditCardLoggerFilter());
      const output: string = outputOf(() => logger.info(record));
      expectNumberAbsent(output, VISA_TEST, 'class-key-note');
    });

    it('redacts a test PAN key when LoggerService.registerFilter attached the filter', () => {
      const serviceState: { loggerFactory?: LoggerFactory; filters?: LoggerFilter[] } = LoggerService as unknown as {
        loggerFactory?: LoggerFactory;
        filters?: LoggerFilter[];
      };
      const previousFactory: LoggerFactory | undefined = serviceState.loggerFactory;
      const previousFilters: LoggerFilter[] | undefined = serviceState.filters;
      LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
      LoggerService.registerFilter(new CreditCardLoggerFilter());
      try {
        const logger: Logger = LoggerService.named({ name: 'CardKeyViaLoggerService', level: 'info' });
        const payload: unknown = JSON.parse(`{"${VISA_TEST}":"service-note"}`);
        const output: string = outputOf(() => logger.info(payload));
        expectNumberAbsent(output, VISA_TEST, 'service-note');
      } finally {
        serviceState.filters = previousFilters;
        if (previousFilters) previousFilters.pop();
        if (previousFactory) LoggerService.setLoggerFactory(previousFactory);
        else serviceState.loggerFactory = undefined;
      }
    });

    it('redacts test PAN keys when the sensitive-name filter is registered too', () => {
      const logger: Logger = loggerWith(
        new SensitiveNameLoggerFilter(),
        new CreditCardLoggerFilter(),
      );
      const payload: unknown = JSON.parse(
        `{"${VISA_TEST}":"both-filters-note","password":"not-a-number"}`,
      );
      const output: string = outputOf(() => logger.info(payload));
      expectNumberAbsent(output, VISA_TEST, 'both-filters-note');
    });
  });

  describe('the same numbers are redacted when they are values', () => {
    const logger = (): Logger => loggerWith(new CreditCardLoggerFilter());

    it('redacts a test PAN value', () => {
      const output: string = outputOf(() => logger().info({ reference: VISA_TEST }));
      expect(output).to.not.include(VISA_TEST);
      expect(output).to.include('>>> REDACTED <<<');
    });

    it('redacts a 12-digit account number value', () => {
      const output: string = outputOf(() => logger().info({ reference: BANK_12 }));
      expect(output).to.not.include(BANK_12);
      expect(output).to.include('>>> REDACTED <<<');
    });

    it('redacts a 17-digit account number value', () => {
      const output: string = outputOf(() => logger().info({ reference: BANK_17 }));
      expect(output).to.not.include(BANK_17);
      expect(output).to.include('>>> REDACTED <<<');
    });

    it('redacts a spaced test PAN value', () => {
      const output: string = outputOf(() => logger().info({ reference: SPACED_TEST }));
      expect(output).to.not.include(SPACED_TEST);
      expect(output).to.include('>>> REDACTED <<<');
    });

    it('redacts a dashed test PAN value', () => {
      const output: string = outputOf(() => logger().info({ reference: DASHED_TEST }));
      expect(output).to.not.include(DASHED_TEST);
      expect(output).to.include('>>> REDACTED <<<');
    });

    it('redacts a test PAN embedded in a longer string value', () => {
      const output: string = outputOf(() => logger().info({ reference: EMBEDDED_KEY }));
      expect(output).to.not.include(VISA_TEST);
      expect(output).to.include('>>> REDACTED <<<');
    });
  });
});
