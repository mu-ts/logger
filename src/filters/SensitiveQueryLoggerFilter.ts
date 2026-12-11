import { LoggerFilter, ToRedact } from '../index';
import { isSensitiveQueryParamName } from './sensitiveNames';

const REDACTED: string = '>>> REDACTED <<<';

/**
 * URL / form shaped: any assignment; name gate decides redaction.
 * Sensitive values run to `&` or `#` (raw `?` inside a secret stays covered).
 * Non-sensitive values are rescanned so a nested `?secret=` or a leading
 * `client_secret=` inside the value is still found.
 * Names cannot contain whitespace.
 */
const QUERY_ASSIGNMENT: RegExp = /(^|[?&#])([^=?&#\s]+)=([^&#]*)/gi;

/**
 * Free-form Authorization with optional auth schemes (incl. Token / DPoP).
 * Kept separate so token|dpop scheme swallow cannot eat a later secret after
 * a non-sensitive name like token_type or grant.
 */
const AFTER_SPACE_AUTHORIZATION: RegExp
  = /(\s)(authorization)=((?:(?:bearer|basic|token|dpop)\s+)?[^&#\s]*)/gi;

/**
 * Free-form log lines: space before the name, value stops at whitespace.
 * Optional Bearer/Basic only (not token/dpop) for non-authorization names.
 * Nested `?secret=` is left to QUERY_ASSIGNMENT on the full string.
 * Other embedded assignments (e.g. `payload=client_secret=…`) are rescanned.
 */
const QUERY_ASSIGNMENT_AFTER_SPACE: RegExp
  = /(\s)([^=?&#\s]+)=((?:(?:bearer|basic)\s+)?[^&#\s]*)/gi;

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

    const replaceAuthorizationSpace = (
      match: string,
      prefix: string,
      name: string,
      assigned: string,
    ): string => {
      // Query pass may already have redacted a nested secret inside this value.
      if (assigned.includes(REDACTED) || assigned.includes('>>>')) {
        return match;
      }
      return `${prefix}${name}=${this.replaceValue}`;
    };

    const replaceSpaceAssignment = (
      match: string,
      prefix: string,
      name: string,
      assigned: string,
    ): string => {
      // Authorization free-form is handled by AFTER_SPACE_AUTHORIZATION first.
      if (name.toLowerCase() === 'authorization') {
        return match;
      }
      if (isSensitiveQueryParamName(name)) {
        return `${prefix}${name}=${this.replaceValue}`;
      }
      // Always redact a leading embedded assignment (payload=client_secret=…).
      const withLeading: string = assigned.replace(
        /^([^=?&#\s]+)=([^&#]*)/,
        (inner: string, nestedName: string): string => {
          if (!isSensitiveQueryParamName(nestedName)) {
            return inner;
          }
          return `${nestedName}=${this.replaceValue}`;
        },
      );
      if (withLeading !== assigned) {
        return `${prefix}${name}=${withLeading}`;
      }
      // Nested ?secret= was already handled by QUERY_ASSIGNMENT on the full string.
      // Re-matching here truncates at spaces inside >>> REDACTED <<< and duplicates it.
      if (assigned.includes('?')) {
        return match;
      }
      return `${prefix}${name}=${assigned.replace(QUERY_ASSIGNMENT, replaceQueryAssignment)}`;
    };

    let next: string = value.replace(QUERY_ASSIGNMENT, replaceQueryAssignment);
    next = next.replace(AFTER_SPACE_AUTHORIZATION, replaceAuthorizationSpace);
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
