import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import {
  CreditCardLoggerFilter,
  Logger,
  LoggerFactory,
  LoggerFilter,
  LoggerService,
  LogLevelString,
  SensitiveNameLoggerFilter,
} from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Child loggers must apply the same redaction as the logger they were created from.
 * Process-wide filters registered on LoggerService count when the parent was given none.
 * These assertions fail until that inheritance exists: a child currently prints structured
 * password fields and long digit runs that the parent removes.
 */
describe('ConsoleLogger child redaction filters', () => {
  const PASSWORD_PLACEHOLDER = 'placeholder-secret';
  const DIGIT_PLACEHOLDER = '0'.repeat(16);

  type MutableLoggerService = {
    filters?: LoggerFilter[];
    cache: Record<string, Logger>;
    loggerFactory?: LoggerFactory;
  };

  const serviceState: MutableLoggerService = LoggerService as unknown as MutableLoggerService;

  let filtersBefore: LoggerFilter[] | undefined;
  let filterCountBefore = 0;
  let factoryBefore: LoggerFactory | undefined;
  let cacheKeysBefore: Set<string>;

  let consoleLogSpy: sinon.SinonSpy;
  let consoleDebugSpy: sinon.SinonSpy;
  let consoleWarnSpy: sinon.SinonSpy;
  let consoleErrorSpy: sinon.SinonSpy;

  const paymentRecord = (): Record<string, unknown> => ({
    orderId: 'ord-1001',
    password: PASSWORD_PLACEHOLDER,
    note: DIGIT_PLACEHOLDER,
    customer: { secret: PASSWORD_PLACEHOLDER },
    attempts: [{ password: PASSWORD_PLACEHOLDER }],
  });

  const spyText = (spy: sinon.SinonSpy): string => spy.args.map((args: unknown[]) => args.map((arg) => String(arg)).join(' ')).join('\n');

  const resetSpies = (): void => {
    consoleLogSpy.resetHistory();
    consoleDebugSpy.resetHistory();
    consoleWarnSpy.resetHistory();
    consoleErrorSpy.resetHistory();
  };

  const assertRedacted = (text: string, where: string): void => {
    expect(text, `${where} did not emit a statement`).to.include('ord-1001');
    expect(text, `${where} wrote the password field to stdout`).to.not.include(PASSWORD_PLACEHOLDER);
    expect(text, `${where} wrote the digit run to stdout`).to.not.include(DIGIT_PLACEHOLDER);
    expect(text, `${where} did not redact`).to.include('>>> REDACTED <<<');
  };

  const registerStandardFilters = (): void => {
    LoggerService.registerFilter(new CreditCardLoggerFilter());
    LoggerService.registerFilter(new SensitiveNameLoggerFilter());
  };

  beforeEach(() => {
    filtersBefore = serviceState.filters;
    filterCountBefore = serviceState.filters?.length ?? 0;
    factoryBefore = serviceState.loggerFactory;
    cacheKeysBefore = new Set(Object.keys(serviceState.cache));
    serviceState.loggerFactory = new ConsoleLoggerFactory();

    consoleLogSpy = sinon.stub(console, 'log');
    consoleDebugSpy = sinon.stub(console, 'debug');
    consoleWarnSpy = sinon.stub(console, 'warn');
    consoleErrorSpy = sinon.stub(console, 'error');
  });

  afterEach(() => {
    consoleLogSpy.restore();
    consoleDebugSpy.restore();
    consoleWarnSpy.restore();
    consoleErrorSpy.restore();

    if (filtersBefore) {
      serviceState.filters = filtersBefore;
      filtersBefore.length = filterCountBefore;
    } else {
      serviceState.filters = undefined;
    }
    serviceState.loggerFactory = factoryBefore;
    Object.keys(serviceState.cache).forEach((key: string) => {
      if (!cacheKeysBefore.has(key)) delete serviceState.cache[key];
    });
  });

  it('redacts structured secrets on a logger created after filters are registered', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-parent-control', level: 'info' });

    parent.info('charge()', paymentRecord());

    assertRedacted(spyText(consoleLogSpy), 'parent logger');
  });

  it('keeps registered filters when payment code logs through a child logger', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-service', level: 'info' });

    parent.info('charge()', paymentRecord());
    assertRedacted(spyText(consoleLogSpy), 'parent logger');
    resetSpies();

    const child: Logger = parent.child('card');
    child.info('charge()', paymentRecord());

    const childOut: string = spyText(consoleLogSpy);
    expect(childOut).to.include('payment-service.card');
    assertRedacted(childOut, 'child logger');
  });

  it('keeps filters for a child created with a config object', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-config', level: 'info' });
    const child: Logger = parent.child({ name: 'card', level: 'debug' });

    child.info('charge()', paymentRecord());

    const childOut: string = spyText(consoleLogSpy);
    expect(childOut).to.include('payment-config.card');
    assertRedacted(childOut, 'config child logger');
  });

  it('keeps filters for the two-argument child call on the logger interface', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-interface', level: 'info' });
    const child: Logger = parent.child('card', { name: 'ignored-by-runtime', level: 'debug' });

    child.info('charge()', paymentRecord());

    const childOut: string = spyText(consoleLogSpy);
    expect(childOut).to.include('payment-interface.card');
    assertRedacted(childOut, 'interface child logger');
  });

  it('keeps filters on a grandchild logger', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-root', level: 'info' });
    const grandchild: Logger = parent.child('card').child('auth');

    grandchild.info('charge()', paymentRecord());

    const out: string = spyText(consoleLogSpy);
    expect(out).to.include('payment-root.card.auth');
    assertRedacted(out, 'grandchild logger');
  });

  it('keeps an explicit parent filter list even when the process registry is empty', () => {
    const parent: Logger = LoggerService.named({ name: 'payment-explicit', level: 'info' }, [
      new SensitiveNameLoggerFilter(),
    ]);
    const child: Logger = parent.child('card');

    child.info('charge()', { orderId: 'ord-1001', password: PASSWORD_PLACEHOLDER, customer: { secret: PASSWORD_PLACEHOLDER } });

    const childOut: string = spyText(consoleLogSpy);
    expect(childOut).to.include('payment-explicit.card');
    expect(childOut).to.include('ord-1001');
    expect(childOut, 'child logger wrote the password field to stdout').to.not.include(PASSWORD_PLACEHOLDER);
    expect(childOut).to.include('>>> REDACTED <<<');
  });

  it('uses the process-wide filter list when the parent logger was created with none', () => {
    const parent: Logger = LoggerService.named({ name: 'payment-early', level: 'info' });
    registerStandardFilters();
    const child: Logger = parent.child('card');

    child.info('charge()', paymentRecord());

    const childOut: string = spyText(consoleLogSpy);
    expect(childOut).to.include('payment-early.card');
    assertRedacted(childOut, 'child of an early parent');
  });

  it('keeps filters on a child built from a factory logger that was given filters directly', () => {
    const factory: ConsoleLoggerFactory = new ConsoleLoggerFactory();
    const parent: Logger = factory.newLogger({ name: 'factory-payment', level: 'info' }, [
      new CreditCardLoggerFilter(),
      new SensitiveNameLoggerFilter(),
    ]);
    const child: Logger = parent.child('card');

    child.info('charge()', paymentRecord());

    const childOut: string = spyText(consoleLogSpy);
    expect(childOut).to.include('factory-payment.card');
    assertRedacted(childOut, 'factory child logger');
  });

  it('redacts on every logging operation of a child logger', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-levels', level: 'trace' });
    const child: Logger = parent.child({ name: 'card', level: 'trace' });

    const operations: Array<{ name: string; run: () => void; spy: sinon.SinonSpy }> = [
      { name: 'trace', run: () => child.trace('charge()', paymentRecord()), spy: consoleDebugSpy },
      { name: 'debug', run: () => child.debug('charge()', paymentRecord()), spy: consoleDebugSpy },
      { name: 'info', run: () => child.info('charge()', paymentRecord()), spy: consoleLogSpy },
      { name: 'warn', run: () => child.warn('charge()', paymentRecord()), spy: consoleWarnSpy },
      { name: 'error', run: () => child.error('charge()', paymentRecord()), spy: consoleErrorSpy },
      { name: 'fatal', run: () => child.fatal('charge()', paymentRecord()), spy: consoleErrorSpy },
      { name: 'log-trace', run: () => child.log('trace', 'charge()', paymentRecord()), spy: consoleDebugSpy },
      { name: 'log-debug', run: () => child.log('debug', 'charge()', paymentRecord()), spy: consoleDebugSpy },
      { name: 'log-info', run: () => child.log('info', 'charge()', paymentRecord()), spy: consoleLogSpy },
      { name: 'log-warn', run: () => child.log('warn', 'charge()', paymentRecord()), spy: consoleWarnSpy },
      { name: 'log-error', run: () => child.log('error', 'charge()', paymentRecord()), spy: consoleErrorSpy },
      { name: 'log-fatal', run: () => child.log('fatal', 'charge()', paymentRecord()), spy: consoleErrorSpy },
    ];

    const leaked: string[] = [];
    operations.forEach((operation) => {
      resetSpies();
      operation.run();
      const text: string = spyText(operation.spy);
      const leakedSecret: boolean = text.includes(PASSWORD_PLACEHOLDER) || text.includes(DIGIT_PLACEHOLDER);
      const droppedStatement: boolean = !text.includes('ord-1001') || !text.includes('>>> REDACTED <<<');
      if (leakedSecret || droppedStatement) leaked.push(operation.name);
    });

    expect(leaked, `child logger leaked sensitive fields via: ${leaked.join(', ')}`).to.deep.equal([]);
  });

  it('still redacts when the child level is set with a string name on a trace parent', () => {
    registerStandardFilters();
    const parent: Logger = LoggerService.named({ name: 'payment-string-level', level: 'trace' as LogLevelString });
    const child: Logger = parent.child('card');

    child.trace('charge()', paymentRecord());
    assertRedacted(spyText(consoleDebugSpy), 'string child trace');
    resetSpies();

    child.fatal('charge()', paymentRecord());
    assertRedacted(spyText(consoleErrorSpy), 'string child fatal');
  });
});
