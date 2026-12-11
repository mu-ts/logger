import { LoggerFilter, ToRedact } from '../index';
import { isSensitiveQueryParamName } from './sensitiveNames';

const REDACTED: string = '>>> REDACTED <<<';

/**
 * URL / form shaped: any assignment; name gate decides redaction.
 * Values stop at `&`, `#`, or whitespace so trailing prose stays visible.
 * A raw `?` inside a secret is still consumed. Optional Bearer/Basic covers
 * `authorization=Bearer <token>`. Non-sensitive values are rescanned for nested
 * `?secret=`. Names cannot contain whitespace.
 */
const QUERY_ASSIGNMENT: RegExp
  = /(^|[?&#])([^=?&#\s]+)=((?:(?:bearer|basic|token|dpop)\s+)?[^&#\s]*)/gi;

/**
 * Free-form log lines: space before the name, value stops at whitespace.
 * Optional auth schemes keep `authorization=Bearer <token>` fully covered.
 * Nested `?secret=` is left to QUERY_ASSIGNMENT on the full string; this pass
 * only redacts when the name itself is sensitive.
 */
const QUERY_ASSIGNMENT_AFTER_SPACE: RegExp
  = /(\s)([^=?&#\s]+)=((?:(?:bearer|basic|token|dpop)\s+)?[^&#\s]*)/gi;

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

    const replaceQueryAssignment = (
      _match: string,
      prefix: string,
      name: string,
      assigned: string,
    ): string => {
      if (!isSensitiveQueryParamName(name)) {
        return `${prefix}${name}=${assigned.replace(QUERY_ASSIGNMENT, replaceQueryAssignment)}`;
      }
      return `${prefix}${name}=${this.replaceValue}`;
    };

    const replaceSpaceAssignment = (
      match: string,
      prefix: string,
      name: string,
    ): string => {
      if (!isSensitiveQueryParamName(name)) {
        return match;
      }
      return `${prefix}${name}=${this.replaceValue}`;
    };

    let next: string = value.replace(QUERY_ASSIGNMENT, replaceQueryAssignment);
    next = next.replace(QUERY_ASSIGNMENT_AFTER_SPACE, replaceSpaceAssignment);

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
