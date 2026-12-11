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

/** URL / form shaped: value runs to the next param delimiter. */
const SENSITIVE_QUERY_VALUE: RegExp = new RegExp(
  `(^|[?&#])(${SENSITIVE_QUERY_NAME})=([^&#]*)`,
  'gi',
);

/**
 * Free-form log lines: allow a space before the name, stop the value at
 * whitespace so trailing fields stay visible. Optional Bearer/Basic keeps
 * `authorization=Bearer <token>` fully covered.
 */
const SENSITIVE_QUERY_VALUE_AFTER_SPACE: RegExp = new RegExp(
  `(\\s)(${SENSITIVE_QUERY_NAME})=((?:(?:bearer|basic)\\s+)?[^&#\\s]*)`,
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

    const replaceAssignment = (
      _match: string,
      prefix: string,
      name: string,
    ): string => `${prefix}${name}=${this.replaceValue}`;

    let next: string = value.replace(SENSITIVE_QUERY_VALUE, replaceAssignment);
    next = next.replace(SENSITIVE_QUERY_VALUE_AFTER_SPACE, replaceAssignment);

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
