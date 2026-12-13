import 'mocha';
import { expect } from 'chai';
import { SensitiveNameLoggerFilter } from '../../src';

describe('SensitiveNameLoggerFilter', () => {
  let filter: SensitiveNameLoggerFilter;

  beforeEach(() => {
    filter = new SensitiveNameLoggerFilter();
  });

  it('should redact dangerous field names regardless of the value', () => {
    const dangerousFieldNames = [
      'account number',
      'account-number',
      'bank',
      'bank-account',
      'card',
      'password',
      'secret'
    ];

    dangerousFieldNames.forEach(fieldName => {
      const result = filter.redact({ fieldName, value: 'anything' });
      expect(result).to.equal('>>> REDACTED <<<');
    });
  });

  it('should not redact safe field names', () => {
    const safeFieldNames = [
      'username',
      'email',
      'phone',
      'passport',
      'cardholder',
      'secrets'
    ];

    safeFieldNames.forEach(fieldName => {
      const result = filter.redact({ fieldName, value: 'anything' });
      expect(result).to.equal('anything');
    });
  });

  it('should redact dangerous field names after folding insignificant characters', () => {
    const dangerousFieldNames = [
      'password ', // trailing whitespace
      'pass\u200Bword', // zero-width space
      '\uFF50\uFF41\uFF53\uFF53\uFF57\uFF4F\uFF52\uFF44', // fullwidth password
      'pass_word', // connector punctuation
      'pass-word', // hyphen-minus
      'Pass\u2212Word', // minus sign (Sm), not dash punctuation
      'pass\u207Bword', // superscript minus
      'pass\u208Bword', // subscript minus
      'pass\u2053word' // swung dash
    ];

    dangerousFieldNames.forEach(fieldName => {
      const result = filter.redact({ fieldName, value: 'anything' });
      expect(result).to.equal('>>> REDACTED <<<');
    });
  });

  it('should be case-insensitive when redacting dangerous field names', () => {
    const fieldName = 'Account Number';
    const result = filter.redact({ fieldName, value: 'anything' });
    expect(result).to.equal('>>> REDACTED <<<');
  });
});
