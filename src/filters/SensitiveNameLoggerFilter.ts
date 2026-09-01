import { LoggerFilter, ToRedact } from '../index';

const DANGEROUS_TOKENS: ReadonlySet<string> = new Set([
  'password',
  'pass',
  'pwd',
  'pw',
  'secret',
  'token',
  'key',
  'authorization',
  'bearer',
  'cookie',
  'setcookie',
  'apikey',
  'xapikey',
  'accesstoken',
  'refreshtoken',
  'privatekey',
  'secretkey',
  'clientsecret',
  'card',
  'cardnumber',
  'creditcard',
  'pan',
  'pin',
  'track',
  'track1',
  'track2',
  'cvv',
  'cvc',
  'cvv2',
  'cvc2',
  'ssn',
  'routingnumber',
  'bankaccount',
  'accountnumber',
  'securitycode',
  'authtoken',
  'idtoken',
  'passphrase',
  'userpassword',
]);

const ALLOWLISTED_NAMES: ReadonlySet<string> = new Set([
  'tokentype',
  'publickey',
  'idempotencykey',
]);

/**
 * Redact fields whose normalized names match a known secret or payment token.
 * Names are normalized by stripping non-alphanumerics, then lowercasing.
 */
export class SensitiveNameLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = '>>> REDACTED <<<';

  public redact({ fieldName, value }: ToRedact): unknown {
    if (!fieldName) {
      return value;
    }

    const normalized: string = fieldName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    if (ALLOWLISTED_NAMES.has(normalized)) {
      return value;
    }
    if (DANGEROUS_TOKENS.has(normalized)) {
      return this.replaceValue;
    }
    return value;
  }
}
