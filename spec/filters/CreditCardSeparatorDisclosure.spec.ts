import 'mocha';
import { expect } from 'chai';
import * as sinon from 'sinon';
import { CreditCardLoggerFilter } from '../../src';
import { ConsoleLoggerFactory } from '../../src/console/ConsoleLoggerFactory';
import { Logger } from '../../src/interfaces/Logger';

/**
 * Spec for credit-card redaction. These cases fail while a primary account
 * number written with separators other than ASCII spaces and hyphens is copied
 * into the console log. They pass once that value is redacted.
 *
 * Recovery is the check the log reader can do: NFKC-normalize the line and
 * delete every non-digit. The card number must not remain.
 */
describe('Credit card numbers with non space/hyphen separators', () => {
  const REDACTED = '>>> REDACTED <<<';
  const VISA_DIGITS = '4111111111111111';
  const AMEX_DIGITS = '378282246310005';
  const BANK_DIGITS = '123456789012';

  const VISA_DOTS = '4111.1111.1111.1111';
  const VISA_SLASHES = '4111/1111/1111/1111';
  const VISA_TABS = '4111\t1111\t1111\t1111';
  const VISA_NBSP = '4111\u00A01111\u00A01111\u00A01111';
  const VISA_COLONS = '4111:1111:1111:1111';
  const VISA_MIXED = '4111.1111/1111 1111';
  const VISA_FULLWIDTH = VISA_DIGITS.replace(
    /\d/g,
    (digit) => String.fromCharCode(digit.charCodeAt(0) + 0xFEE0),
  );
  const AMEX_SLASHES = '3782/822463/10005';
  const BANK_DOTS = '1234.5678.9012';

  let filter: CreditCardLoggerFilter;

  beforeEach(() => {
    filter = new CreditCardLoggerFilter();
  });

  function recoverableDigits(logged: string): string {
    return logged.normalize('NFKC').replace(/\D/g, '');
  }

  function assertCardNotRecoverable(logged: string, digits: string): void {
    expect(recoverableDigits(logged)).to.not.include(digits);
    expect(logged).to.include(REDACTED);
  }

  function logPayment(data: unknown, level: 'info' | 'error' = 'info'): string {
    const factory = new ConsoleLoggerFactory();
    const logger: Logger = factory.newLogger(
      { name: 'checkout', level: 'trace' },
      [filter],
    );
    const spy = sinon.stub(console, level === 'error' ? 'error' : 'log');
    try {
      if (level === 'error') logger.error('checkout()', data);
      else logger.info('checkout()', data);
      expect(spy.calledOnce).to.equal(true);
      return String(spy.firstCall.args[0]);
    } finally {
      spy.restore();
    }
  }

  describe('CreditCardLoggerFilter.redact', () => {
    it('redacts a visa number whose groups are separated by dots', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_DOTS })).to.equal(REDACTED);
    });

    it('redacts a visa number whose groups are separated by slashes', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_SLASHES })).to.equal(REDACTED);
    });

    it('redacts a visa number whose groups are separated by tabs', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_TABS })).to.equal(REDACTED);
    });

    it('redacts a visa number whose groups are separated by non-breaking spaces', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_NBSP })).to.equal(REDACTED);
    });

    it('redacts a visa number whose groups are separated by colons', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_COLONS })).to.equal(REDACTED);
    });

    it('redacts a visa number whose groups use mixed dots, slashes, and spaces', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_MIXED })).to.equal(REDACTED);
    });

    it('redacts a visa number written with fullwidth digits', () => {
      expect(filter.redact({ fieldName: 'pan', value: VISA_FULLWIDTH })).to.equal(REDACTED);
    });

    it('redacts an amex number whose groups are separated by slashes', () => {
      expect(filter.redact({ fieldName: 'pan', value: AMEX_SLASHES })).to.equal(REDACTED);
    });

    it('redacts a 12-digit bank number whose groups are separated by dots', () => {
      expect(filter.redact({ fieldName: 'account', value: BANK_DOTS })).to.equal(REDACTED);
    });

    it('redacts a visa number embedded in a longer field value', () => {
      const value = `charged ${VISA_DOTS} today`;
      const redacted = String(filter.redact({ fieldName: 'note', value }));
      assertCardNotRecoverable(redacted, VISA_DIGITS);
    });

    it('still redacts contiguous, spaced, and hyphenated visa numbers', () => {
      expect(filter.redact({ value: VISA_DIGITS })).to.equal(REDACTED);
      expect(filter.redact({ value: '4111 1111 1111 1111' })).to.equal(REDACTED);
      expect(filter.redact({ value: '4111-1111-1111-1111' })).to.equal(REDACTED);
    });

    it('leaves a short dotted reference unchanged', () => {
      const value = 'order-12.34.56';
      expect(filter.redact({ fieldName: 'reference', value })).to.equal(value);
    });
  });

  describe('ConsoleLogger stdout', () => {
    it('does not write a dot-separated visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_DOTS });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a slash-separated visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_SLASHES });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a tab-separated visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_TABS });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a non-breaking-space visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_NBSP });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a colon-separated visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_COLONS });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a mixed-separator visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_MIXED });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a fullwidth visa number from a payment field', () => {
      const output = logPayment({ pan: VISA_FULLWIDTH });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a slash-separated amex number from a nested payment field', () => {
      const output = logPayment({ payment: { number: AMEX_SLASHES } });
      assertCardNotRecoverable(output, AMEX_DIGITS);
    });

    it('does not write a dot-separated visa number from an args array', () => {
      const output = logPayment({ args: [VISA_DOTS] });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('does not write a dot-separated bank number from a payment field', () => {
      const output = logPayment({ account: BANK_DOTS });
      assertCardNotRecoverable(output, BANK_DIGITS);
    });

    it('does not write a dot-separated visa number when logging at error', () => {
      const output = logPayment({ pan: VISA_DOTS }, 'error');
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('still redacts a space-separated visa number on the console path', () => {
      const output = logPayment({ pan: '4111 1111 1111 1111' });
      assertCardNotRecoverable(output, VISA_DIGITS);
    });

    it('still prints a short dotted reference', () => {
      const value = 'order-12.34.56';
      const output = logPayment({ reference: value });
      expect(output).to.include(value);
      expect(output).to.not.include(REDACTED);
    });
  });
});
