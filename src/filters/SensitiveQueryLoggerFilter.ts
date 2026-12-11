import { LoggerFilter, ToRedact } from '../index';
import { isSensitiveQueryParamName } from './sensitiveNames';

const REDACTED: string = '>>> REDACTED <<<';

/**
 * URL / form shaped: any assignment; name gate decides redaction.
 * Values stop at `&`, `#`, or `?` so a nested `?secret=` is scanned separately
 * instead of being swallowed by a non-sensitive outer value.
 */
const QUERY_ASSIGNMENT: RegExp = /(^|[?&#])([^=?&#]+)=([^?&#]*)/gi;

/**
 * Free-form log lines: space before the name, value stops at whitespace or `?`.
 * Optional Bearer/Basic keeps `authorization=Bearer <token>` fully covered.
 */
const QUERY_ASSIGNMENT_AFTER_SPACE: RegExp
  = /(\s)([^=?&#\s]+)=((?:(?:bearer|basic)\s+)?[^?&#\s]*)/gi;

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
      match: string,
      prefix: string,
      name: string,
    ): string => {
      if (!isSensitiveQueryParamName(name)) {
        return match;
      }
      return `${prefix}${name}=${this.replaceValue}`;
    };

    let next: string = value.replace(QUERY_ASSIGNMENT, replaceAssignment);
    next = next.replace(QUERY_ASSIGNMENT_AFTER_SPACE, replaceAssignment);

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
