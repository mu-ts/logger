import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { CreditCardLoggerFilter, Logger } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Spec for account-number disclosure in CreditCardLoggerFilter.
 * These tests fail while a digit run can pass through ConsoleLogger unchanged.
 * They pass once the filter redacts the whole run.
 */
describe('CreditCardLoggerFilter account number disclosure', () => {
  const REDACTED = '>>> REDACTED <<<';
  const factory = new ConsoleLoggerFactory();
  let logger: Logger;

  beforeEach(() => {
    logger = factory.newLogger(
      { name: 'AccountDisclosure', level: 'trace' },
      [new CreditCardLoggerFilter()],
    );
  });

  function published(level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal', ...params: unknown[]): string {
    const consoleMethod: 'debug' | 'log' | 'warn' | 'error' = (level === 'trace' || level === 'debug')
      ? 'debug'
      : level === 'info'
        ? 'log'
        : level === 'warn'
          ? 'warn'
          : 'error';
    const spy = sinon.spy(console, consoleMethod);
    try {
      logger[level](...params);
      expect(spy.called, `${level} should write a log line`).to.equal(true);
      return spy.getCalls().map((call) => call.args.map((part) => String(part)).join('\n')).join('\n');
    } finally {
      spy.restore();
    }
  }

  function expectRunRedacted(output: string, leakedFragments: string[]): void {
    expect(output).to.contain(REDACTED);
    leakedFragments.forEach((fragment) => {
      expect(output, `log still contains ${fragment}`).to.not.contain(fragment);
    });
  }

  it('redacts a 12 digit run glued to letters when info logs a field', () => {
    const account = '999988887777';
    const output = published('info', 'submit()', { reference: `acct${account}` });
    expectRunRedacted(output, [account, `acct${account}`]);
  });

  it('redacts a 16 digit run prefixed by letters when info logs a field', () => {
    const account = '9999888877776666';
    const output = published('info', 'submit()', { reference: `acct${account}` });
    expectRunRedacted(output, [account, `acct${account}`]);
  });

  it('redacts a 16 digit run suffixed by letters when warn logs a field', () => {
    const account = '9999888877776666';
    const output = published('warn', 'submit()', { reference: `${account}acct` });
    expectRunRedacted(output, [account, `${account}acct`]);
  });

  it('redacts a 17 digit run glued on both sides when error logs a field', () => {
    const account = '99998888777766667';
    const output = published('error', 'submit()', { reference: `acct${account}ref` });
    expectRunRedacted(output, [account, `acct${account}ref`]);
  });

  it('redacts an 18 digit run that misses brand patterns when debug logs a field', () => {
    const account = '999988887777666655';
    const output = published('debug', 'submit()', { reference: account });
    expectRunRedacted(output, [account]);
  });

  it('redacts a 19 digit run that misses brand patterns when fatal logs a field', () => {
    const account = '9999888877776666554';
    const output = published('fatal', 'submit()', { reference: account });
    expectRunRedacted(output, [account]);
  });

  it('redacts a glued digit run inside a longer field value when trace logs it', () => {
    const account = '9999888877776666';
    const output = published('trace', 'submit()', { reference: `reference acct${account} approved` });
    expectRunRedacted(output, [account]);
  });

  it('redacts a glued digit run nested under another object', () => {
    const account = '9999888877776666';
    const output = published('info', 'submit()', { payment: { reference: `acct${account}` } });
    expectRunRedacted(output, [account]);
  });

  it('redacts a glued digit run stored in an array field', () => {
    const account = '9999888877776666';
    const output = published('info', 'submit()', { references: [`acct${account}`] });
    expectRunRedacted(output, [account]);
  });

  it('redacts a glued digit run in the argument list shape logged by inOut', () => {
    const account = '9999888877776666';
    const output = published('info', {
      func: 'pay()',
      clazz: 'Payment',
      msg: 'inOut -->',
      args: [`acct${account}`],
    });
    expectRunRedacted(output, [account]);
  });

  it('redacts a spaced 16 digit run glued to letters', () => {
    const spaced = '9999 8888 7777 6666';
    const output = published('info', 'submit()', { reference: `acct${spaced}` });
    expectRunRedacted(output, [spaced, `acct${spaced}`]);
  });

  it('redacts a dashed 16 digit run glued to letters', () => {
    const dashed = '9999-8888-7777-6666';
    const output = published('info', 'submit()', { reference: `acct${dashed}` });
    expectRunRedacted(output, [dashed, `acct${dashed}`]);
  });

  it('redacts the whole dashed run when it is longer than 16 digits', () => {
    const dashed = '9999-8888-7777-6666-55';
    const output = published('info', 'submit()', { reference: dashed });
    expectRunRedacted(output, [dashed, '-55', '6666-55']);
  });

  it('redacts the whole spaced run when it is longer than 16 digits', () => {
    const spaced = '9999 8888 7777 6666 55';
    const output = published('info', 'submit()', { reference: spaced });
    expectRunRedacted(output, [spaced, '6666 55', ' 55']);
  });
});
