import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { LoggerService, SensitiveNameLoggerFilter } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';
import { MockLoggerFactory } from '../mock/MockLoggerFactory';

/**
 * Security property: a value logged under a sensitive field name must not reach
 * stdout when SensitiveNameLoggerFilter is the only registered filter.
 * Names that differ from a listed name by case, whitespace, zero-width
 * characters, or Unicode compatibility characters are still that field.
 */
describe('SensitiveNameLoggerFilter redacts secrets before console output', () => {
  const marker = 'benign-log-marker';
  const secret = 'placeholder-secret-value';
  const accountSecret = 8675309000;

  const consoleMethods = ['log', 'debug', 'info', 'warn', 'error'] as const;
  let loggerSeq = 0;

  before(() => {
    LoggerService.setLoggerFactory(new ConsoleLoggerFactory());
  });

  after(() => {
    LoggerService.setLoggerFactory(new MockLoggerFactory());
  });

  function fullwidth(text: string): string {
    return text.replace(/[!-~]/g, (ch: string) => String.fromCharCode(ch.charCodeAt(0) + 0xfee0));
  }

  function logRequest(payload: Record<string, unknown>, filters?: SensitiveNameLoggerFilter[]): string {
    const spies: sinon.SinonSpy[] = consoleMethods.map((method) => sinon.spy(console, method));
    try {
      loggerSeq += 1;
      const logger = LoggerService.named(
        { name: `redaction-probe-${loggerSeq}`, level: 'info' },
        filters,
      );
      logger.info('request received', payload);
      const emitted: boolean = spies.some((spy) => spy.called);
      expect(emitted, 'an enabled info log should be written').to.equal(true);
      return spies
        .flatMap((spy) => spy.args.map((args: unknown[]) => args.map((arg) => String(arg)).join(' ')))
        .join('\n');
    } finally {
      spies.forEach((spy) => spy.restore());
    }
  }

  function expectSecretRedacted(fieldName: string, value: string | number, shape: 'top-level' | 'nested' | 'array'): void {
    const payload: Record<string, unknown> = { note: marker };
    if (shape === 'top-level') {
      payload[fieldName] = value;
    } else if (shape === 'nested') {
      payload.body = { [fieldName]: value };
    } else {
      payload.items = [{ [fieldName]: value }];
    }

    const output: string = logRequest(payload, [new SensitiveNameLoggerFilter()]);
    expect(output, 'non-sensitive fields must still be logged').to.include(marker);
    expect(output, `value for ${JSON.stringify(fieldName)} (${shape}) reached stdout`).to.not.include(String(value));
  }

  const listedNames: string[] = [
    'password',
    'secret',
    'card',
    'creditcard',
    'credit card',
    'account number',
    'accountnumber',
    'shared secret',
    'sharedsecret',
    'bank account',
  ];

  it('redacts exact listed field names on the console logger path', () => {
    listedNames.forEach((fieldName) => {
      expectSecretRedacted(fieldName, secret, 'top-level');
      expectSecretRedacted(fieldName.toUpperCase(), secret, 'nested');
    });
  });

  it('redacts field names that add whitespace, zero-width, or compatibility characters', () => {
    const zwsp = '\u200B';
    const zwnj = '\u200C';
    const zwj = '\u200D';
    const bom = '\uFEFF';
    const nbsp = '\u00A0';

    const variants: string[] = [
      'password ',
      ' password',
      'password\n',
      'password\r',
      'password\t',
      'pass word',
      `pass${zwsp}word`,
      `password${zwsp}`,
      `${bom}password`,
      `pass${zwnj}word`,
      `pass${zwj}word`,
      `password${nbsp}`,
      fullwidth('password'),
      'Password ',
      'secret ',
      `sec${zwsp}ret`,
      'secret\n',
      fullwidth('secret'),
      'card ',
      'card\n',
      `ca${zwsp}rd`,
      fullwidth('card'),
      'creditcard ',
      'creditcard\n',
      `credit${zwsp}card`,
      fullwidth('creditcard'),
      'credit card ',
      'credit  card',
      'credit\ncard',
      'account number ',
      'account\nnumber',
      `account${zwsp}number`,
      fullwidth('accountnumber'),
      'shared secret ',
      'shared\nsecret',
      `shared${zwsp}secret`,
      'bank account ',
      'bank\naccount',
    ];

    const leaks: string[] = [];
    variants.forEach((fieldName) => {
      (['top-level', 'nested'] as const).forEach((shape) => {
        try {
          expectSecretRedacted(fieldName, secret, shape);
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error);
          leaks.push(`${JSON.stringify(fieldName)} ${shape}: ${message}`);
        }
      });
    });

    expect(leaks, `secrets reached stdout:\n${leaks.join('\n')}`).to.eql([]);
  });

  it('redacts a numeric account secret under a variant of a listed name', () => {
    const cases: Array<{ fieldName: string; shape: 'top-level' | 'nested' | 'array' }> = [
      { fieldName: 'accountnumber ', shape: 'top-level' },
      { fieldName: 'account number\n', shape: 'nested' },
      { fieldName: `card${'\u200B'}number`, shape: 'array' },
    ];
    const leaks: string[] = [];
    cases.forEach(({ fieldName, shape }) => {
      try {
        expectSecretRedacted(fieldName, accountSecret, shape);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        leaks.push(`${JSON.stringify(fieldName)} ${shape}: ${message}`);
      }
    });
    expect(leaks, `numeric secrets reached stdout:\n${leaks.join('\n')}`).to.eql([]);
  });

  it('redacts a JSON body after the filter is registered on LoggerService', () => {
    LoggerService.registerFilter(new SensitiveNameLoggerFilter());
    const payloads: string[] = [
      '{"note":"benign-log-marker","password ":"placeholder-secret-value"}',
      '{"note":"benign-log-marker","body":{"pass\\u200Bword":"placeholder-secret-value"}}',
      '{"note":"benign-log-marker","items":[{"secret\\n":"placeholder-secret-value"}]}',
    ];
    const leaks: string[] = [];
    payloads.forEach((raw) => {
      const payload = JSON.parse(raw) as Record<string, unknown>;
      try {
        const output: string = logRequest(payload);
        expect(output, 'non-sensitive fields must still be logged').to.include(marker);
        expect(output, `parsed body ${raw} reached stdout`).to.not.include(secret);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        leaks.push(message);
      }
    });
    expect(leaks, `parsed JSON secrets reached stdout:\n${leaks.join('\n')}`).to.eql([]);
  });

  it('still logs a field that is not a listed name', () => {
    const output: string = logRequest({
      note: marker,
      username: 'ordinary-user',
      comment: secret,
    }, [new SensitiveNameLoggerFilter()]);
    expect(output).to.include(marker);
    expect(output).to.include('ordinary-user');
    expect(output).to.include(secret);
  });
});
