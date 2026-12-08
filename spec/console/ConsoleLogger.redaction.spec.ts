import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { CreditCardLoggerFilter, LogLevelString, Logger } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * These tests exercise ConsoleLogger the way LoggerService.named() does:
 * ConsoleLoggerFactory.newLogger() receives the registered filters and the
 * logging methods print one JSON statement through console.
 *
 * They fail while card and bank numbers in messages and errors are copied
 * onto the statement without the credit-card filter. Structured data is
 * already filtered, and the control test below covers that path.
 */
const TEST_PAN = '4111111111111111';
const TEST_BANK = '123456789012';
const TEST_PAN_SPACED = '1234 5678 9012 3456';
const REDACTED = '>>> REDACTED <<<';

type ConsoleMethod = 'log' | 'debug' | 'warn' | 'error';

interface PrintedError {
  message?: string;
  stack?: string;
  detail?: string;
  account?: unknown;
  response?: { body?: string };
}

interface PrintedStatement {
  msg?: string;
  func?: string;
  clazz?: string;
  err?: PrintedError;
  errs?: PrintedError[];
  data?: Record<string, unknown>;
}

describe('ConsoleLogger credit-card redaction of messages and errors', () => {
  const factory = new ConsoleLoggerFactory();
  let logger: Logger;
  let spies: sinon.SinonSpy[];

  beforeEach(() => {
    spies = [];
    logger = factory.newLogger(
      { name: 'payment-logger', level: 'trace' },
      [new CreditCardLoggerFilter()],
    );
  });

  afterEach(() => {
    spies.forEach((spy: sinon.SinonSpy) => spy.restore());
  });

  function capture(method: ConsoleMethod): sinon.SinonSpy {
    const spy: sinon.SinonSpy = sinon.stub(console, method);
    spies.push(spy);
    return spy;
  }

  function printedStatement(spy: sinon.SinonSpy): { raw: string; statement: PrintedStatement } {
    expect(spy.calledOnce, 'expected one console write').to.equal(true);
    const raw: string = String(spy.firstCall.args[0]);
    return { raw, statement: JSON.parse(raw) as PrintedStatement };
  }

  function expectCardRemoved(raw: string, secret: string): void {
    expect(raw).to.include(REDACTED);
    expect(raw).to.not.include(secret);
  }

  const levels: Array<{
    method: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';
    level: LogLevelString;
    consoleMethod: ConsoleMethod;
  }> = [
    { method: 'trace', level: 'trace', consoleMethod: 'debug' },
    { method: 'debug', level: 'debug', consoleMethod: 'debug' },
    { method: 'info', level: 'info', consoleMethod: 'log' },
    { method: 'warn', level: 'warn', consoleMethod: 'warn' },
    { method: 'error', level: 'error', consoleMethod: 'error' },
    { method: 'fatal', level: 'fatal', consoleMethod: 'error' },
  ];

  for (const entry of levels) {
    it(`redacts a card number passed as the ${entry.method}() message`, () => {
      const spy: sinon.SinonSpy = capture(entry.consoleMethod);
      logger[entry.method](`payment failed for ${TEST_PAN}`);
      const { raw, statement } = printedStatement(spy);
      expect(statement.msg).to.be.a('string');
      expect(statement.msg).to.not.include(TEST_PAN);
      expectCardRemoved(raw, TEST_PAN);
    });

    it(`redacts a card number passed to log('${entry.level}', message)`, () => {
      const spy: sinon.SinonSpy = capture(entry.consoleMethod);
      logger.log(entry.level, `payment failed for ${TEST_PAN}`);
      const { raw, statement } = printedStatement(spy);
      expect(statement.msg).to.be.a('string');
      expect(statement.msg).to.not.include(TEST_PAN);
      expectCardRemoved(raw, TEST_PAN);
    });
  }

  it('redacts a card number in the message when structured data on the same call is already redacted', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info(`payment failed for ${TEST_PAN}`, { gatewayMessage: TEST_PAN });
    const { raw, statement } = printedStatement(spy);
    expect(statement.data?.gatewayMessage).to.equal(REDACTED);
    expect(statement.msg).to.not.include(TEST_PAN);
    expectCardRemoved(raw, TEST_PAN);
  });

  it('redacts a card number stored on structured data', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info('provider failed', { gatewayMessage: TEST_PAN });
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.equal('provider failed');
    expect(statement.data?.gatewayMessage).to.equal(REDACTED);
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a card number embedded in a message that also contains the redaction marker', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info(`card ${TEST_PAN} note ${REDACTED}`);
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.not.include(TEST_PAN);
    expectCardRemoved(raw, TEST_PAN);
  });

  it('redacts a bank-account number in a message', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info(`settlement account ${TEST_BANK} closed`);
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.not.include(TEST_BANK);
    expectCardRemoved(raw, TEST_BANK);
  });

  it('redacts a spaced card number in a message', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info(`card ${TEST_PAN_SPACED} used`);
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.not.include(TEST_PAN_SPACED);
    expectCardRemoved(raw, TEST_PAN_SPACED);
  });

  it('redacts a card number copied from a statement msg field', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info({ msg: `card ${TEST_PAN}` });
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.not.include(TEST_PAN);
    expectCardRemoved(raw, TEST_PAN);
  });

  it('redacts a card number copied from an object message field', () => {
    const spy: sinon.SinonSpy = capture('error');
    logger.error({ message: `declined ${TEST_PAN}`, code: '05' });
    const { raw, statement } = printedStatement(spy);
    expect(String(statement.data?.message)).to.not.include(TEST_PAN);
    expect(statement.msg).to.not.include(TEST_PAN);
    expectCardRemoved(raw, TEST_PAN);
  });

  it('does not print a later string argument that contains a card number', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info('provider failed', TEST_PAN);
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.equal('provider failed');
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a card number stored on the func field', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info(`${TEST_PAN}()`);
    const { raw, statement } = printedStatement(spy);
    expect(statement.func).to.be.a('string');
    expect(statement.func).to.not.include(TEST_PAN);
    expectCardRemoved(raw, TEST_PAN);
  });

  it('redacts a card number stored on the clazz field', () => {
    const spy: sinon.SinonSpy = capture('log');
    logger.info({ clazz: TEST_PAN, msg: 'provider failed' });
    const { raw, statement } = printedStatement(spy);
    expect(statement.clazz).to.be.a('string');
    expect(statement.clazz).to.not.include(TEST_PAN);
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a card number that appears only on a logged Error message and stack', () => {
    const spy: sinon.SinonSpy = capture('error');
    logger.error('settle()', 'provider failed', new Error(`declined ${TEST_PAN}`));
    const { raw, statement } = printedStatement(spy);
    expect(statement.func).to.equal('settle()');
    expect(statement.msg).to.equal('provider failed');
    expect(statement.err?.message).to.not.include(TEST_PAN);
    expect(statement.err?.message).to.include(REDACTED);
    expect(statement.err?.stack).to.not.include(TEST_PAN);
    expect(statement.err?.stack).to.include(REDACTED);
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a card number written only into an Error stack', () => {
    const failure: Error = new Error('gateway declined');
    failure.stack = `GatewayError: gateway declined\n    at charge (${TEST_PAN})`;
    const spy: sinon.SinonSpy = capture('error');
    logger.error('provider failed', failure);
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.equal('provider failed');
    expect(statement.err?.stack).to.not.include(TEST_PAN);
    expect(statement.err?.stack).to.include(REDACTED);
    expect(statement.err?.message).to.equal('gateway declined');
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a card number on an enumerable Error property', () => {
    const failure: Error & { detail: string } = new Error('gateway declined') as Error & { detail: string };
    failure.detail = `account ${TEST_PAN}`;
    const spy: sinon.SinonSpy = capture('error');
    logger.error('provider failed', failure);
    const { raw, statement } = printedStatement(spy);
    expect(statement.err?.detail).to.not.include(TEST_PAN);
    expect(statement.err?.detail).to.include(REDACTED);
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a card number nested on an Error property', () => {
    const failure: Error & { response: { body: string } } = new Error('gateway declined') as Error & { response: { body: string } };
    failure.response = { body: `id ${TEST_PAN}` };
    const spy: sinon.SinonSpy = capture('error');
    logger.error(failure);
    const { raw, statement } = printedStatement(spy);
    expect(statement.err?.response?.body).to.not.include(TEST_PAN);
    expect(statement.err?.response?.body).to.include(REDACTED);
    expect(statement.msg).to.not.include(TEST_PAN);
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a numeric card number on an Error property', () => {
    const failure: Error & { account: number } = new Error('gateway declined') as Error & { account: number };
    failure.account = Number(TEST_PAN);
    const spy: sinon.SinonSpy = capture('error');
    logger.error(failure);
    const { raw, statement } = printedStatement(spy);
    expect(String(statement.err?.account)).to.not.include(TEST_PAN);
    expect(String(statement.err?.account)).to.include(REDACTED);
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts card numbers on every logged Error', () => {
    const spy: sinon.SinonSpy = capture('error');
    logger.error(
      new Error(`alpha-failure ${TEST_PAN}`),
      new Error(`beta-failure ${TEST_PAN}`),
      new Error(`gamma-failure ${TEST_PAN}`),
    );
    const { raw, statement } = printedStatement(spy);
    const printedErrors: PrintedError[] = [
      ...(statement.err ? [statement.err] : []),
      ...(statement.errs ?? []),
    ];
    expect(printedErrors.length).to.be.at.least(3);
    printedErrors.forEach((err: PrintedError) => {
      expect(err.message).to.not.include(TEST_PAN);
      expect(err.message).to.include(REDACTED);
      expect(err.stack).to.not.include(TEST_PAN);
      expect(err.stack).to.include(REDACTED);
    });
    expect(raw).to.include('alpha-failure');
    expect(raw).to.include('beta-failure');
    expect(raw).to.include('gamma-failure');
    expect(raw).to.not.include(TEST_PAN);
  });

  it('redacts a bank-account number on a logged Error', () => {
    const spy: sinon.SinonSpy = capture('error');
    logger.error(new Error(`account ${TEST_BANK} rejected`));
    const { raw, statement } = printedStatement(spy);
    expect(statement.msg).to.not.include(TEST_BANK);
    expect(statement.err?.message).to.not.include(TEST_BANK);
    expect(statement.err?.stack).to.not.include(TEST_BANK);
    expectCardRemoved(raw, TEST_BANK);
  });

  it('redacts a card number logged through a child logger', () => {
    const child: Logger = logger.child('gateway');
    const spy: sinon.SinonSpy = capture('error');
    child.error(`gateway declined ${TEST_PAN}`, { gatewayMessage: TEST_PAN });
    const { raw, statement } = printedStatement(spy);
    expect(statement.data?.gatewayMessage).to.equal(REDACTED);
    expect(statement.msg).to.not.include(TEST_PAN);
    expectCardRemoved(raw, TEST_PAN);
  });
});
