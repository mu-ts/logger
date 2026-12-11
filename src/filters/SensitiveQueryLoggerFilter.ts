import { LoggerFilter, ToRedact } from '../index';
import { isSensitiveQueryParamName } from './sensitiveNames';

const REDACTED: string = '>>> REDACTED <<<';

/**
 * Emitted by every pass and swapped for REDACTED once at the end.
 * Must contain no whitespace and none of `=?&#`, so later whitespace-delimited
 * passes keep an earlier redaction whole instead of splitting it.
 */
const PLACEHOLDER: string = '\u0000REDACTED\u0000';

/**
 * URL / form shaped: any assignment; name gate decides redaction.
 * Sensitive values run to `&` or `#` (raw `?` inside a secret stays covered).
 * Non-sensitive values are rescanned so a nested `?secret=` or a leading
 * `client_secret=` inside the value is still found.
 * Names cannot contain whitespace; whitespace around `=` is kept verbatim.
 */
const QUERY_ASSIGNMENT: RegExp = /(^|[?&#])([^=?&#\s]+)(\s*=\s*)([^&#]*)/gi;

/**
 * Free-form Authorization with optional auth schemes (incl. Token / DPoP).
 * Kept separate so token|dpop scheme swallow cannot eat a later secret after
 * a non-sensitive name like token_type or grant.
 */
const AFTER_SPACE_AUTHORIZATION: RegExp
  = /(\s)(authorization)(\s*=\s*)((?:(?:bearer|basic|token|dpop)\s+)?[^&#\s]*)/gi;

/**
 * Free-form log lines: space before the name, value stops at whitespace.
 * Optional Bearer/Basic only (not token/dpop) for non-authorization names.
 * Non-sensitive values are rescanned with QUERY_ASSIGNMENT, so embedded
 * assignments (e.g. `payload=form=client_secret=…`) are found at any depth.
 */
const QUERY_ASSIGNMENT_AFTER_SPACE: RegExp
  = /(\s)([^=?&#\s]+)(\s*=\s*)((?:(?:bearer|basic)\s+)?[^&#\s]*)/gi;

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
      equals: string,
      assigned: string,
    ): string => {
      if (!isSensitiveQueryParamName(name)) {
        return `${prefix}${name}${equals}${assigned.replace(QUERY_ASSIGNMENT, replaceQueryAssignment)}`;
      }
      return `${prefix}${name}${equals}${PLACEHOLDER}`;
    };

    const replaceAuthorizationSpace = (
      _match: string,
      prefix: string,
      name: string,
      equals: string,
    ): string => `${prefix}${name}${equals}${PLACEHOLDER}`;

    const replaceSpaceAssignment = (
      _match: string,
      prefix: string,
      name: string,
      equals: string,
      assigned: string,
    ): string => {
      if (isSensitiveQueryParamName(name)) {
        return `${prefix}${name}${equals}${PLACEHOLDER}`;
      }
      return `${prefix}${name}${equals}${assigned.replace(QUERY_ASSIGNMENT, replaceQueryAssignment)}`;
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
      ): string => `${prefix}${label}${openQuote}${scheme}${PLACEHOLDER}`,
    );

    return next.replaceAll(PLACEHOLDER, this.replaceValue);
  }
}
