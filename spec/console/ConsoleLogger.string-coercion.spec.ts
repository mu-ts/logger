import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import {
  CreditCardLoggerFilter,
  Logger,
  LoggerFilter,
  LoggerService,
  SensitiveNameLoggerFilter,
} from '../../src';

/**
 * Spec for log-argument string coercion.
 *
 * A parsed JSON body passed as a direct argument must not abort the caller
 * when message, msg, func, or clazz cannot be converted to a primitive.
 * These tests fail while that TypeError escapes toStatement.
 */
describe('ConsoleLogger untrusted argument coercion', () => {
  let consoleLog: sinon.SinonStub;
  let consoleDebug: sinon.SinonStub;
  let consoleWarn: sinon.SinonStub;
  let consoleError: sinon.SinonStub;
  let loggerName = 0;

  const channels: Record<'log' | 'debug' | 'warn' | 'error', () => sinon.SinonStub> = {
    log: () => consoleLog,
    debug: () => consoleDebug,
    warn: () => consoleWarn,
    error: () => consoleError,
  };

  function parsedBody(field: 'message' | 'msg' | 'func' | 'clazz', requestId: string): unknown {
    return JSON.parse(`{"${field}":{"toString":null},"requestId":"${requestId}"}`) as unknown;
  }

  function traceLogger(filters?: LoggerFilter[]): Logger {
    const logger: Logger = LoggerService.named(`coercion-${loggerName += 1}`, filters);
    logger.setLevel('trace');
    return logger;
  }

  function statementFrom(channel: 'log' | 'debug' | 'warn' | 'error'): {
    clazz?: unknown;
    func?: unknown;
    msg?: unknown;
    data?: { requestId?: string };
  } {
    const stub: sinon.SinonStub = channels[channel]();
    expect(stub.called, 'log call should still write a line').to.equal(true);
    return JSON.parse(String(stub.firstCall.args[0])) as {
      clazz?: unknown;
      func?: unknown;
      msg?: unknown;
      data?: { requestId?: string };
    };
  }

  function expectSkipped(
    channel: 'log' | 'debug' | 'warn' | 'error',
    field: 'message' | 'msg' | 'func' | 'clazz',
    requestId: string,
  ): void {
    const statement = statementFrom(channel);
    const copiedAs: 'clazz' | 'func' | 'msg' = field === 'message' ? 'msg' : field;
    expect(statement[copiedAs], `${field} object must not be copied`).to.equal(undefined);
    expect(statement.data?.requestId).to.equal(requestId);
  }

  beforeEach(() => {
    consoleLog = sinon.stub(console, 'log');
    consoleDebug = sinon.stub(console, 'debug');
    consoleWarn = sinon.stub(console, 'warn');
    consoleError = sinon.stub(console, 'error');
  });

  afterEach(() => {
    consoleLog.restore();
    consoleDebug.restore();
    consoleWarn.restore();
    consoleError.restore();
  });

  const operations: Array<{
    label: string;
    channel: 'log' | 'debug' | 'warn' | 'error';
    call: (logger: Logger, ...params: unknown[]) => void;
  }> = [
    { label: 'trace', channel: 'debug', call: (logger, ...params) => logger.trace(...params) },
    { label: 'debug', channel: 'debug', call: (logger, ...params) => logger.debug(...params) },
    { label: 'info', channel: 'log', call: (logger, ...params) => logger.info(...params) },
    { label: 'warn', channel: 'warn', call: (logger, ...params) => logger.warn(...params) },
    { label: 'error', channel: 'error', call: (logger, ...params) => logger.error(...params) },
    { label: 'fatal', channel: 'error', call: (logger, ...params) => logger.fatal(...params) },
    { label: 'log(trace)', channel: 'debug', call: (logger, ...params) => logger.log('trace', ...params) },
    { label: 'log(debug)', channel: 'debug', call: (logger, ...params) => logger.log('debug', ...params) },
    { label: 'log(info)', channel: 'log', call: (logger, ...params) => logger.log('info', ...params) },
    { label: 'log(warn)', channel: 'warn', call: (logger, ...params) => logger.log('warn', ...params) },
    { label: 'log(error)', channel: 'error', call: (logger, ...params) => logger.log('error', ...params) },
    { label: 'log(fatal)', channel: 'error', call: (logger, ...params) => logger.log('fatal', ...params) },
    {
      label: 'child().info',
      channel: 'log',
      call: (logger, ...params) => {
        const child: Logger = logger.child('request');
        child.setLevel('trace');
        child.info(...params);
      },
    },
  ];

  operations.forEach(({ label, channel, call }) => {
    it(`${label} does not abort on a JSON body whose message cannot be coerced`, () => {
      const logger: Logger = traceLogger();
      const body: unknown = parsedBody('message', 'r-message');
      expect(() => call(logger, body)).not.to.throw();
      expectSkipped(channel, 'message', 'r-message');
    });
  });

  (['msg', 'func', 'clazz'] as const).forEach((field) => {
    it(`info does not abort when JSON ${field} cannot be coerced`, () => {
      const logger: Logger = traceLogger();
      const body: unknown = parsedBody(field, `r-${field}`);
      expect(() => logger.info(body)).not.to.throw();
      expectSkipped('log', field, `r-${field}`);
    });

    it(`log(error) does not abort when JSON ${field} cannot be coerced`, () => {
      const logger: Logger = traceLogger();
      const body: unknown = parsedBody(field, `r-log-${field}`);
      expect(() => logger.log('error', body)).not.to.throw();
      expectSkipped('error', field, `r-log-${field}`);
    });
  });

  it('still coerces clazz when an earlier string already filled msg', () => {
    const logger: Logger = traceLogger();
    const body: unknown = JSON.parse('{"clazz":{"toString":null},"requestId":"r-after-msg"}') as unknown;
    expect(() => logger.info('accepted', body)).not.to.throw();
    const statement = statementFrom('log');
    expect(statement.msg).to.equal('accepted');
    expect(statement.clazz).to.equal(undefined);
    expect(statement.data?.requestId).to.equal('r-after-msg');
  });

  it('still coerces func when an earlier string already filled msg', () => {
    const logger: Logger = traceLogger();
    const body: unknown = JSON.parse('{"func":{"toString":null},"requestId":"r-after-func"}') as unknown;
    expect(() => logger.warn('accepted', body)).not.to.throw();
    const statement = statementFrom('warn');
    expect(statement.msg).to.equal('accepted');
    expect(statement.func).to.equal(undefined);
    expect(statement.data?.requestId).to.equal('r-after-func');
  });

  it('coerces msg from a later argument when the first argument was a func label', () => {
    const logger: Logger = traceLogger();
    const body: unknown = JSON.parse('{"msg":{"toString":null},"requestId":"r-after-func-label"}') as unknown;
    expect(() => logger.error('handle()', body)).not.to.throw();
    const statement = statementFrom('error');
    expect(statement.func).to.equal('handle()');
    expect(statement.msg).to.equal(undefined);
    expect(statement.data?.requestId).to.equal('r-after-func-label');
  });

  it('does not abort when filters are installed and message cannot be coerced', () => {
    const logger: Logger = LoggerService.named(`coercion-filters-${loggerName += 1}`, [
      new CreditCardLoggerFilter(),
      new SensitiveNameLoggerFilter(),
    ]);
    logger.setLevel('info');
    const body: unknown = parsedBody('message', 'r-filters');
    expect(() => logger.info(body)).not.to.throw();
    expectSkipped('log', 'message', 'r-filters');
  });

  (['message', 'msg', 'func', 'clazz'] as const).forEach((field) => {
    it(`uses the first read of ${field} when a later read cannot be coerced`, () => {
      const logger: Logger = traceLogger();
      let reads = 0;
      const record: Record<string, unknown> = { requestId: 'r-flip' };
      Object.defineProperty(record, field, {
        enumerable: true,
        configurable: true,
        get() {
          reads += 1;
          if (reads === 1) return field === 'func' ? 'handle()' : 'paid';
          return { toString: null };
        },
      });

      expect(() => logger.info(record)).not.to.throw();
      const statement = statementFrom('log');
      const copiedAs: 'clazz' | 'func' | 'msg' = field === 'message' ? 'msg' : field;
      const expected: string = field === 'func' ? 'handle()' : 'paid';
      expect(statement[copiedAs]).to.equal(expected);
      expect(statement.data?.requestId).to.equal('r-flip');
    });

    it(`does not abort when reading ${field} throws`, () => {
      const logger: Logger = traceLogger();
      const record: Record<string, unknown> = { requestId: 'r-throw' };
      Object.defineProperty(record, field, {
        enumerable: true,
        configurable: true,
        get() {
          throw new Error(`unreadable ${field}`);
        },
      });

      expect(() => logger.info(record)).not.to.throw();
      expect(consoleLog.called, 'formatting failure must not skip the log call entirely').to.equal(true);
    });
  });

  it('still copies string message, msg, func, and clazz', () => {
    const logger: Logger = traceLogger();
    logger.info(JSON.parse('{"message":"paid","clazz":"Handler","func":"handle()"}') as unknown);
    const statement = statementFrom('log');
    expect(statement.msg).to.equal('paid');
    expect(statement.clazz).to.equal('Handler');
    expect(statement.func).to.equal('handle()');
  });

  it('still copies numeric message, func, and clazz', () => {
    const logger: Logger = traceLogger();
    logger.info({
      message: 404, func: 406, clazz: 407,
    });
    const statement = statementFrom('log');
    expect(String(statement.msg)).to.equal('404');
    expect(String(statement.func)).to.equal('406');
    expect(String(statement.clazz)).to.equal('407');
  });

  it('still copies a numeric msg', () => {
    const logger: Logger = traceLogger();
    logger.info({ msg: 405 });
    const statement = statementFrom('log');
    expect(String(statement.msg)).to.equal('405');
  });
});
