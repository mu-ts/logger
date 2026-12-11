import { LoggerFilter, ToRedact } from '../index';

const REDACTED: string = '>>> REDACTED <<<';

/**
 * Query and form parameter names that commonly carry credentials in logged URLs
 * and Axios config strings. Keep this list explicit; bare words like `key` are
 * left to SensitiveNameLoggerFilter on field names.
 */
const SENSITIVE_QUERY_NAME: string = [
  'password',
  'passwd',
  'client_secret',
  'clientsecret',
  'refresh_token',
  'refreshtoken',
  'access_token',
  'accesstoken',
  'id_token',
  'idtoken',
  'api_key',
  'apikey',
  'api-key',
  'authorization',
  'secret',
  'token',
].join('|');

const SENSITIVE_QUERY_VALUE: RegExp = new RegExp(
  `(^|[?&#\\s])(${SENSITIVE_QUERY_NAME})=((?:(?:bearer|basic)\\s+)?[^&#\\s]*)`,
  'gi',
);

/**
 * Header-shaped Authorization lines (`Authorization: Bearer …`).
 * Optional quotes cover JSON / inspected header dumps.
 * Query-shaped `authorization=` is handled above.
 */
const AUTHORIZATION_HEADER_VALUE: RegExp = new RegExp(
  '(^|[\\s,;{])(["\']?authorization["\']?\\s*:\\s*)(["\']?)((?:bearer|basic)\\s+)([^\\s,;"\']+)',
  'gi',
);

/**
 * Redact credential-bearing query parameter values and Authorization header
 * tokens inside string leaves. Host and path stay intact for debugging.
 */
export class SensitiveQueryLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = REDACTED;

  public redact({ value }: ToRedact): unknown {
    if (typeof value !== 'string' || value.length === 0) {
      return value;
    }

    let next: string = value.replace(
      SENSITIVE_QUERY_VALUE,
      (_match: string, prefix: string, name: string): string => `${prefix}${name}=${this.replaceValue}`,
    );

    next = next.replace(
      AUTHORIZATION_HEADER_VALUE,
      (
        _match: string,
        prefix: string,
        label: string,
        openQuote: string,
        scheme: string,
        _token: string,
      ): string => `${prefix}${label}${openQuote}${scheme}${this.replaceValue}`,
    );

    return next;
  }
}
