import { LoggerFilter, ToRedact } from '../index';

/**
 * This logger filter is pessimistic because it does not attempt to check values
 * it just looks for 'hints' of wrong doing and redacts information aggressively
 * try to ensure no leak takes place.
 */
export class SensitiveNameLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = '>>> REDACTED <<<';

  /**
   * Field names are compared after removing characters that do not change how a
   * name reads: whitespace, invisible/format characters, combining marks, Unicode
   * dashes (Dash, including mathematical minus and swung dash) and connector
   * punctuation. Compatibility forms such as fullwidth letters are folded by
   * NFKD first, so `pass word`, `pass\u200Bword`, `Pass-Word` and the fullwidth
   * spelling all compare as `password`. Lowercasing can emit combining marks
   * (e.g. U+0130), hence the second pass.
   */
  private static readonly ignoredInFieldNames: RegExp =
    /[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{M}\p{Dash}\p{Pc}]/gu;

  private static normalizeFieldName(fieldName: string): string {
    return fieldName
      .normalize('NFKD')
      .replace(SensitiveNameLoggerFilter.ignoredInFieldNames, '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(SensitiveNameLoggerFilter.ignoredInFieldNames, '');
  }

  private readonly dangerousFieldNames: Set<string> = new Set([
    'account number',
    'account-number',
    'accountnumber',
    'bank',
    'bank account',
    'bank-account',
    'bankaccount',
    'bank account number',
    'bank-account-number',
    'bank-accountnumber',
    'bankaccount-number',
    'bankaccountnumber',
    'bank number',
    'bank-number',
    'banknumber',
    'card',
    'card number',
    'card-number',
    'cardnumber',
    'credit card',
    'credit-card',
    'creditcard',
    'credit card number',
    'credit-card-number',
    'creditcard-number',
    'credit-cardnumber',
    'creditcardnumber',
    'routing number',
    'routing-number',
    'routingnumber',
    'pass',
    'password',
    'pw',
    'pwd',
    'secret',
    'shared secret',
    'shared-secret',
    'sharedsecret',
  ].map(SensitiveNameLoggerFilter.normalizeFieldName));

  public redact({ fieldName, value }: ToRedact): unknown {
    if (typeof fieldName !== 'string' || fieldName.length === 0) return value;
    return this.dangerousFieldNames.has(SensitiveNameLoggerFilter.normalizeFieldName(fieldName)) ? this.replaceValue : value;
  }
}
