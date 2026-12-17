import 'mocha';
import { expect } from 'chai';
import {
  Logger, LoggerConfig, LogLevelString, LoggerService,
} from '../src';
import { ConsoleLoggerFactory } from '../src/console/ConsoleLoggerFactory';

/**
 * Names that still match Object.prototype after LoggerService lowercases them.
 * Camel-case prototype methods (toString, valueOf, hasOwnProperty) do not match
 * once lowercased, so they are not part of this case.
 */
const INHERITED_NAMES: string[] = ['constructor', 'Constructor', '__proto__', '__PROTO__'];

const LOG_LEVELS: LogLevelString[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

/**
 * A safe registry either returns a usable logger or rejects the name with an
 * Error that is not the TypeError raised by calling a logger method on an
 * inherited prototype value.
 */
function openNamed(input: string | LoggerConfig): Logger | undefined {
  let logger: Logger;
  try {
    logger = LoggerService.named(input);
  } catch (err) {
    expect(err).to.be.instanceOf(Error);
    expect(err).to.not.be.instanceOf(TypeError);
    return undefined;
  }

  expect(LOG_LEVELS).to.include(logger.getLevel());
  expect(() => logger.info('registry', { status: 'ok' })).to.not.throw();
  return logger;
}

function assertInheritedNameIsSafe(input: string | LoggerConfig, requestedLevel?: LogLevelString): void {
  const first: Logger | undefined = openNamed(input);
  const second: Logger | undefined = openNamed(input);

  expect(first === undefined).to.equal(second === undefined);

  if (requestedLevel) {
    if (first) expect(first.getLevel()).to.equal(requestedLevel);
    if (second) expect(second.getLevel()).to.equal(requestedLevel);
  }

  const logger: Logger | undefined = second || first;
  if (logger) {
    expect(() => logger.setLevel('error')).to.not.throw();
    expect(logger.getLevel()).to.equal('error');
  }
}

describe('LoggerService inherited object keys', () => {
  before(() => {
    LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
  });

  INHERITED_NAMES.forEach((name: string) => {
    it(`named(${JSON.stringify(name)}) does not treat an inherited value as a logger`, () => {
      assertInheritedNameIsSafe(name);
    });
  });

  it('named({ name: constructor, level: debug }) keeps the caller level off the prototype', () => {
    assertInheritedNameIsSafe({ name: 'constructor', level: 'debug' }, 'debug');
  });

  it('named({ name: __proto__, level: warn }) keeps the caller level off the prototype', () => {
    assertInheritedNameIsSafe({ name: '__proto__', level: 'warn' }, 'warn');
  });

  it('a later ordinary name still logs after an inherited name is requested', () => {
    assertInheritedNameIsSafe('__proto__');
    assertInheritedNameIsSafe('constructor');

    const logger: Logger | undefined = openNamed({ name: 'invoice-worker', level: 'warn' });
    expect(logger).to.not.equal(undefined);
    expect(logger?.getLevel()).to.equal('warn');
    expect(() => logger?.warn('ready')).to.not.throw();

    const again: Logger | undefined = openNamed({ name: 'invoice-worker', level: 'warn' });
    expect(again).to.not.equal(undefined);
    expect(again?.getLevel()).to.equal('warn');
  });

  it('requesting an inherited name does not change Object.prototype', () => {
    const prototypeKeys: string[] = Object.getOwnPropertyNames(Object.prototype).sort();

    assertInheritedNameIsSafe('__proto__');
    assertInheritedNameIsSafe({ name: 'constructor', level: 'info' }, 'info');

    expect(Object.getOwnPropertyNames(Object.prototype).sort()).to.deep.equal(prototypeKeys);
    expect(Object.prototype.constructor).to.equal(Object);
    expect(Object.getPrototypeOf({})).to.equal(Object.prototype);
  });
});
