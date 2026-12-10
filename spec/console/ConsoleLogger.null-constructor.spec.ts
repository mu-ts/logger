import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { spawnSync, SpawnSyncReturns } from 'child_process';
import * as path from 'path';
import { LogLevelString, Logger } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Parsed JSON can set its own constructor to null. Logging that object as a
 * direct argument must still write a statement. These tests fail until that
 * read no longer throws.
 */
describe('ConsoleLogger null constructor', () => {
  const attackJson = '{"constructor":null,"requestId":"r-1"}';
  const factory = new ConsoleLoggerFactory();
  const levels: LogLevelString[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

  let consoleLogSpy: sinon.SinonSpy;
  let consoleDebugSpy: sinon.SinonSpy;
  let consoleWarnSpy: sinon.SinonSpy;
  let consoleErrorSpy: sinon.SinonSpy;

  const spyFor = (level: LogLevelString): sinon.SinonSpy => {
    if (level === 'trace' || level === 'debug') return consoleDebugSpy;
    if (level === 'warn') return consoleWarnSpy;
    if (level === 'error' || level === 'fatal') return consoleErrorSpy;
    return consoleLogSpy;
  };

  const newLogger = (level: LogLevelString = 'trace'): Logger => factory.newLogger({
    name: 'request-handler',
    level,
  });

  const parsedBody = (): Record<string, unknown> => JSON.parse(attackJson) as Record<string, unknown>;

  const loggedStatement = (spy: sinon.SinonSpy): { msg?: string; data?: { requestId?: string } } => {
    expect(spy.called, 'log call wrote nothing').to.equal(true);
    return JSON.parse(String(spy.firstCall.args[0])) as { msg?: string; data?: { requestId?: string } };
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

  levels.forEach((level: LogLevelString) => {
    it(`writes a statement when ${level}() is given parsed JSON whose constructor is null`, () => {
      const logger: Logger = newLogger('trace');
      const body: Record<string, unknown> = parsedBody();
      const spy: sinon.SinonSpy = spyFor(level);

      expect(() => logger[level](body)).to.not.throw();

      const statement = loggedStatement(spy);
      expect(statement.data?.requestId).to.equal('r-1');
    });

    it(`writes a statement when ${level}() is given a message and that parsed JSON`, () => {
      const logger: Logger = newLogger('trace');
      const body: Record<string, unknown> = parsedBody();
      const spy: sinon.SinonSpy = spyFor(level);

      expect(() => logger[level]('request body', body)).to.not.throw();

      const statement = loggedStatement(spy);
      expect(statement.msg).to.equal('request body');
      expect(statement.data?.requestId).to.equal('r-1');
    });

    it(`writes a statement when log('${level}') is given that parsed JSON`, () => {
      const logger: Logger = newLogger('trace');
      const body: Record<string, unknown> = parsedBody();
      const spy: sinon.SinonSpy = spyFor(level);

      expect(() => logger.log(level, 'request body', body)).to.not.throw();

      const statement = loggedStatement(spy);
      expect(statement.msg).to.equal('request body');
      expect(statement.data?.requestId).to.equal('r-1');
    });
  });

  it('writes a statement from a child logger for the same parsed JSON', () => {
    const child: Logger = newLogger('info').child('request');
    const body: Record<string, unknown> = parsedBody();

    expect(() => child.info('request body', body)).to.not.throw();

    const statement = loggedStatement(consoleLogSpy);
    expect(statement.msg).to.equal('request body');
    expect(statement.data?.requestId).to.equal('r-1');
  });

  it('still writes a statement when constructor is missing on the logged object', () => {
    const logger: Logger = newLogger('info');
    const body: { requestId?: string } = Object.create(null) as { requestId?: string };
    body.requestId = 'r-null-proto';

    expect(() => logger.info('request body', body)).to.not.throw();

    const statement = loggedStatement(consoleLogSpy);
    expect(statement.data?.requestId).to.equal('r-null-proto');
  });

  it('still writes a statement when an array argument has a null constructor', () => {
    const logger: Logger = newLogger('info');
    const body: string[] = ['r-1'];
    Object.defineProperty(body, 'constructor', { value: null });

    expect(() => logger.info(body)).to.not.throw();
    expect(consoleLogSpy.called).to.equal(true);
  });

  it('still records an Error whose constructor is null', () => {
    const logger: Logger = newLogger('info');
    const failure: Error = new Error('settlement failed');
    Object.defineProperty(failure, 'constructor', { value: null });

    expect(() => logger.error('request body', failure)).to.not.throw();
    expect(() => logger.info(failure)).to.not.throw();

    const errorOutput: string = consoleErrorSpy.getCalls().map((call) => String(call.args[0])).join('\n');
    const infoOutput: string = consoleLogSpy.getCalls().map((call) => String(call.args[0])).join('\n');
    expect(errorOutput).to.contain('settlement failed');
    expect(infoOutput).to.contain('settlement failed');
  });

  it('still labels a normal Error with its constructor name', () => {
    const logger: Logger = newLogger('info');
    expect(() => logger.error(new Error('settlement failed'))).to.not.throw();
    const statement = JSON.parse(String(consoleErrorSpy.firstCall.args[0])) as {
      err?: { type?: string; message?: string };
    };
    expect(statement.err?.type).to.equal('Error');
    expect(statement.err?.message).to.equal('settlement failed');
  });

  it('still keys a class instance by its constructor name', () => {
    class RequestBody {
      public requestId = 'r-class';
    }
    const logger: Logger = newLogger('info');
    expect(() => logger.info(new RequestBody())).to.not.throw();
    const statement = JSON.parse(String(consoleLogSpy.firstCall.args[0])) as {
      data?: { RequestBody?: { requestId?: string } };
    };
    expect(statement.data?.RequestBody?.requestId).to.equal('r-class');
  });

  it('does not format a disabled level, so debug stays quiet at info', () => {
    const logger: Logger = newLogger('info');
    expect(() => logger.debug(parsedBody())).to.not.throw();
    expect(consoleDebugSpy.called).to.equal(false);
  });

  describe('process stays up when the log call is not caught', () => {
    const runHost = (mode: 'sync' | 'async'): SpawnSyncReturns<string> => {
      const projectRoot: string = path.resolve(__dirname, '../..');
      const fixture: string = path.join(projectRoot, 'spec/console/null-constructor-process-fixture.js');
      return spawnSync(
        process.execPath,
        ['-r', 'ts-node/register/transpile-only', fixture, mode],
        {
          cwd: projectRoot,
          encoding: 'utf8',
          timeout: 5000,
          env: {
            ...process.env,
            LOG_LEVEL: 'info',
          },
        },
      );
    };

    const expectHostSurvived = (result: SpawnSyncReturns<string>): void => {
      expect(result.error, result.stderr).to.equal(undefined);
      expect(result.status, result.stderr).to.equal(0);
      expect(result.stdout).to.contain('logged');
      expect(result.stdout).to.contain('other-finished');
    };

    it('survives an async handler that logs the parsed body and has no rejection handler', () => {
      expectHostSurvived(runHost('async'));
    });

    it('survives a direct call that logs the parsed body and has no try/catch', () => {
      expectHostSurvived(runHost('sync'));
    });
  });
});
