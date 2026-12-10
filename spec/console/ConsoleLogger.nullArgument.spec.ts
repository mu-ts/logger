import 'mocha';
import { expect } from 'chai';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import * as sinon from 'sinon';
import { LogLevelString, Logger } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';

/**
 * Spec for a null log argument.
 *
 * A direct null (including JSON.parse('null')) must be skipped the same way
 * undefined is skipped. The call has to finish and write the rest of the line.
 * These tests fail while a null argument throws from formatting.
 */
describe('ConsoleLogger null arguments', () => {
  let logger: Logger;
  let consoleLogSpy: sinon.SinonSpy;
  let consoleDebugSpy: sinon.SinonSpy;
  let consoleWarnSpy: sinon.SinonSpy;
  let consoleErrorSpy: sinon.SinonSpy;

  beforeEach(() => {
    logger = new ConsoleLoggerFactory().newLogger({
      name: 'PaymentHandler',
      level: 'trace',
    });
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

  interface EnabledCall {
    label: string;
    level: string;
    write: () => sinon.SinonSpy;
    invoke: (value: unknown) => void;
  }

  const enabledCalls: EnabledCall[] = [
    { label: 'trace()', level: 'trace', write: () => consoleDebugSpy, invoke: (value: unknown) => logger.trace(value) },
    { label: 'debug()', level: 'debug', write: () => consoleDebugSpy, invoke: (value: unknown) => logger.debug(value) },
    { label: 'info()', level: 'info', write: () => consoleLogSpy, invoke: (value: unknown) => logger.info(value) },
    { label: 'warn()', level: 'warn', write: () => consoleWarnSpy, invoke: (value: unknown) => logger.warn(value) },
    { label: 'error()', level: 'error', write: () => consoleErrorSpy, invoke: (value: unknown) => logger.error(value) },
    { label: 'fatal()', level: 'fatal', write: () => consoleErrorSpy, invoke: (value: unknown) => logger.fatal(value) },
    { label: "log('trace')", level: 'trace', write: () => consoleDebugSpy, invoke: (value: unknown) => logger.log('trace', value) },
    { label: "log('debug')", level: 'debug', write: () => consoleDebugSpy, invoke: (value: unknown) => logger.log('debug', value) },
    { label: "log('info')", level: 'info', write: () => consoleLogSpy, invoke: (value: unknown) => logger.log('info', value) },
    { label: "log('warn')", level: 'warn', write: () => consoleWarnSpy, invoke: (value: unknown) => logger.log('warn', value) },
    { label: "log('error')", level: 'error', write: () => consoleErrorSpy, invoke: (value: unknown) => logger.log('error', value) },
    { label: "log('fatal')", level: 'fatal', write: () => consoleErrorSpy, invoke: (value: unknown) => logger.log('fatal', value) },
    {
      label: "log('verbose')",
      level: 'verbose',
      write: () => consoleErrorSpy,
      invoke: (value: unknown) => logger.log('verbose' as LogLevelString, value),
    },
  ];

  function statementFrom(spy: sinon.SinonSpy): Record<string, unknown> {
    expect(spy.calledOnce).to.equal(true);
    return JSON.parse(spy.firstCall.args[0] as string) as Record<string, unknown>;
  }

  function withoutTimestamp(statement: Record<string, unknown>): Record<string, unknown> {
    const copy: Record<string, unknown> = { ...statement };
    delete copy.at;
    return copy;
  }

  for (const entry of enabledCalls) {
    it(`finishes ${entry.label} when the only argument is null and writes the line`, () => {
      entry.invoke(null);
      const statement: Record<string, unknown> = statementFrom(entry.write());
      expect(statement.name).to.equal('PaymentHandler');
      expect(statement.level).to.equal(entry.level);
    });

    it(`finishes ${entry.label} when the argument is a JSON body of null`, () => {
      entry.invoke(JSON.parse('null') as unknown);
      const statement: Record<string, unknown> = statementFrom(entry.write());
      expect(statement.name).to.equal('PaymentHandler');
      expect(statement.level).to.equal(entry.level);
      expect(statement.msg).to.equal(undefined);
    });
  }

  it('skips null the same way it skips undefined, and keeps the other arguments', () => {
    logger.setLevel('info');
    logger.info(undefined, 'settle()', 'provider accepted', { id: 'pay_1' });
    const fromUndefined: Record<string, unknown> = withoutTimestamp(statementFrom(consoleLogSpy));
    consoleLogSpy.resetHistory();

    logger.info(null, 'settle()', 'provider accepted', { id: 'pay_1' });
    const fromNull: Record<string, unknown> = withoutTimestamp(statementFrom(consoleLogSpy));

    expect(fromNull).to.deep.equal(fromUndefined);
    expect(fromNull.func).to.equal('settle()');
    expect(fromNull.msg).to.equal('provider accepted');
    expect(fromNull.data).to.deep.equal({ id: 'pay_1' });
  });

  it('keeps arguments that follow a null while the class field is still empty', () => {
    logger.setLevel('info');
    logger.info('settle()', null, 'provider accepted', { id: 'pay_1' });
    const statement: Record<string, unknown> = statementFrom(consoleLogSpy);
    expect(statement.func).to.equal('settle()');
    expect(statement.msg).to.equal('provider accepted');
    expect(statement.data).to.deep.equal({ id: 'pay_1' });
  });

  it('keeps arguments that follow a null when only the class field is already set', () => {
    logger.setLevel('info');
    logger.info({ clazz: 'PaymentHandler' }, null, 'settle()', 'provider accepted', { id: 'pay_1' });
    const statement: Record<string, unknown> = statementFrom(consoleLogSpy);
    expect(statement.clazz).to.equal('PaymentHandler');
    expect(statement.func).to.equal('settle()');
    expect(statement.msg).to.equal('provider accepted');
    expect(statement.data).to.deep.include({ id: 'pay_1' });
  });

  it('keeps the message that follows a null when class and function are already set', () => {
    logger.setLevel('info');
    logger.info({ clazz: 'PaymentHandler', func: 'settle()' }, null, 'provider accepted');
    const statement: Record<string, unknown> = statementFrom(consoleLogSpy);
    expect(statement.clazz).to.equal('PaymentHandler');
    expect(statement.func).to.equal('settle()');
    expect(statement.msg).to.equal('provider accepted');
  });

  it('logs an Error that is followed by null', () => {
    logger.setLevel('error');
    logger.error(new Error('provider failed'), null, { id: 'pay_1' });
    const statement: Record<string, unknown> = statementFrom(consoleErrorSpy);
    expect(statement.msg).to.equal('provider failed');
    expect(statement.err).to.be.an('object');
    expect(statement.data).to.deep.equal({ id: 'pay_1' });
  });

  it('finishes a child logger call that is given a JSON null', () => {
    logger.setLevel('info');
    const child: Logger = logger.child('request');
    child.info(JSON.parse('null') as unknown, 'provider accepted');
    const statement: Record<string, unknown> = statementFrom(consoleLogSpy);
    expect(statement.name).to.equal('PaymentHandler.request');
    expect(statement.msg).to.equal('provider accepted');
  });

  it('lets an async handler finish after logging a JSON body of null', async () => {
    logger.setLevel('info');
    const handler = async (body: string): Promise<string> => {
      const parsed: unknown = JSON.parse(body);
      logger.info('handle()', 'parsed body', parsed);
      return 'done';
    };

    const result: string = await handler('null');
    expect(result).to.equal('done');
    const statement: Record<string, unknown> = statementFrom(consoleLogSpy);
    expect(statement.func).to.equal('handle()');
    expect(statement.msg).to.equal('parsed body');
    expect(statement.data).to.equal(undefined);
  });
});

describe('ConsoleLogger null arguments do not kill the caller process', () => {
  const repoRoot: string = join(__dirname, '../..');

  function handlerSource(mode: 'sync' | 'async'): string {
    const signature: string = mode === 'sync'
      ? 'function handle(body: string): string {'
      : 'async function handle(body: string): Promise<string> {';
    const tail: string = mode === 'sync'
      ? "process.stdout.write(handle('null') + '\\n');"
      : [
        "void handle('null').then((result: string) => {",
        "  process.stdout.write('finished ' + result + '\\n');",
        '});',
        'setTimeout(() => {',
        "  process.stdout.write('still-alive\\n');",
        '  process.exit(0);',
        '}, 400);',
      ].join('\n');

    return [
      `import { LoggerService } from ${JSON.stringify(join(repoRoot, 'src/index.ts'))};`,
      '',
      "const logger = LoggerService.named({ name: 'RequestHandler', level: 'info' });",
      '',
      signature,
      '  const parsed: unknown = JSON.parse(body);',
      "  logger.info('handle()', 'parsed body', parsed);",
      "  return 'done';",
      '}',
      '',
      tail,
      '',
    ].join('\n');
  }

  function runHandler(mode: 'sync' | 'async'): Promise<{ code: number | null; stdout: string; stderr: string }> {
    const directory: string = mkdtempSync(join(tmpdir(), 'logger-null-'));
    const scriptPath: string = join(directory, 'handler.ts');
    writeFileSync(scriptPath, handlerSource(mode), 'utf8');
    const register: string = require.resolve('ts-node/register/transpile-only');

    return new Promise((resolve, reject) => {
      const child: ChildProcessWithoutNullStreams = spawn(
        process.execPath,
        ['-r', register, scriptPath],
        {
          cwd: repoRoot,
          env: { ...process.env, LOG_LEVEL: 'info' },
        },
      );
      let stdout: string = '';
      let stderr: string = '';
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => { stdout += chunk; });
      child.stderr.on('data', (chunk: string) => { stderr += chunk; });
      child.on('error', (error: Error) => {
        rmSync(directory, { recursive: true, force: true });
        reject(error);
      });
      child.on('close', (code: number | null) => {
        rmSync(directory, { recursive: true, force: true });
        resolve({ code, stdout, stderr });
      });
    });
  }

  it('returns from a synchronous handler that logs a JSON body of null', async function reportSyncHandler() {
    this.timeout(10000);
    const result: { code: number | null; stdout: string; stderr: string } = await runHandler('sync');
    expect(result.stderr).to.equal('');
    expect(result.stdout).to.contain('done');
    expect(result.code).to.equal(0);
  }).timeout(10000);

  it('keeps the process alive when an async handler logs a JSON body of null and nobody catches it', async function reportAsyncHandler() {
    this.timeout(10000);
    const result: { code: number | null; stdout: string; stderr: string } = await runHandler('async');
    expect(result.stderr).to.equal('');
    expect(result.stdout).to.contain('finished done');
    expect(result.stdout).to.contain('still-alive');
    expect(result.code).to.equal(0);
  }).timeout(10000);
});
