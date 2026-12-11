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
 * Names may contain spaces (`api key=` normalizes to `apikey`) but never end
 * in one, so the name and `\s*=` cannot backtrack against each other.
 * Whitespace around `=` is kept verbatim.
 */
const QUERY_NAME: string = String.raw`([^=?&#]*[^=?&#\s])(\s*=\s*)`;
const QUERY_ASSIGNMENT: RegExp = new RegExp(`(^|[?&#])${QUERY_NAME}([^&#]*)`, 'gi');

/**
 * A non-sensitive name with spaces is prose (`failed payload=`). The leading
 * `name=` chain of its value is read in turn (`client_secret =…`, `api key=…`,
 * `form=client_secret=…`). A secret there stops at whitespace, after an
 * optional auth scheme, so trailing text like ` username=alice` survives.
 * The rest of the value is rescanned only after `?&#`.
 */
const PROSE_LEADING_NAME: RegExp = new RegExp(QUERY_NAME, 'y');
const PROSE_SENSITIVE_VALUE: RegExp = /(?:(?:bearer|basic|token|dpop)\s+)?[^&#\s]*/iy;
const DELIMITED_QUERY_ASSIGNMENT: RegExp = new RegExp(`([?&#])${QUERY_NAME}([^&#]*)`, 'gi');

/**
 * Free-form Authorization with optional auth schemes (incl. Token / DPoP).
 * Kept separate so only authorization treats Token / DPoP as a scheme.
 */
const AFTER_SPACE_AUTHORIZATION: RegExp
  = /(\s)(authorization)(\s*=\s*)((?:(?:bearer|basic|token|dpop)\s+)?[^&#\s]*)/gi;

/**
 * Free-form log lines: space before the name, then `=`.
 * Only a sensitive value may cross whitespace (spaces after `=`, Bearer/Basic
 * scheme). Any other value stops at the first space, so the next word is
 * still scanned as a name; embedded assignments inside it are rescanned with
 * QUERY_ASSIGNMENT (e.g. `payload=form=client_secret=…`).
 */
const FREE_FORM_NAME: RegExp = /\s([^=?&#\s]+)\s*=/g;
const FREE_FORM_SENSITIVE_VALUE: RegExp = /(\s*)(?:(?:bearer|basic)\s+)?[^&#\s]*/iy;
const FREE_FORM_VALUE: RegExp = /[^&#\s]*/y;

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
        const nested: string = /\s/.test(name)
          ? redactProseValue(assigned)
          : assigned.replace(QUERY_ASSIGNMENT, replaceQueryAssignment);
        return `${prefix}${name}${equals}${nested}`;
      }
      return `${prefix}${name}${equals}${PLACEHOLDER}`;
    };

    const redactProseValue = (assigned: string): string => {
      PROSE_LEADING_NAME.lastIndex = 0;
      let lead: RegExpExecArray | null = PROSE_LEADING_NAME.exec(assigned);
      while (lead !== null) {
        if (isSensitiveQueryParamName(lead[1])) {
          const valueStart: number = PROSE_LEADING_NAME.lastIndex;
          PROSE_SENSITIVE_VALUE.lastIndex = valueStart;
          const [secret = '']: string[] = PROSE_SENSITIVE_VALUE.exec(assigned) ?? [];
          const rest: string = assigned
            .slice(valueStart + secret.length)
            .replace(DELIMITED_QUERY_ASSIGNMENT, replaceQueryAssignment);
          return `${assigned.slice(0, valueStart)}${PLACEHOLDER}${rest}`;
        }
        lead = PROSE_LEADING_NAME.exec(assigned);
      }
      return assigned.replace(DELIMITED_QUERY_ASSIGNMENT, replaceQueryAssignment);
    };

    const replaceAuthorizationSpace = (
      _match: string,
      prefix: string,
      name: string,
      equals: string,
    ): string => `${prefix}${name}${equals}${PLACEHOLDER}`;

    const redactFreeForm = (text: string): string => {
      let out: string = '';
      let from: number = 0;
      FREE_FORM_NAME.lastIndex = 0;
      let match: RegExpExecArray | null = FREE_FORM_NAME.exec(text);
      while (match !== null) {
        const valueStart: number = FREE_FORM_NAME.lastIndex;
        const sensitive: boolean = isSensitiveQueryParamName(match[1]);
        const valuePattern: RegExp = sensitive ? FREE_FORM_SENSITIVE_VALUE : FREE_FORM_VALUE;
        valuePattern.lastIndex = valueStart;
        const [assigned = '', leading = '']: string[] = valuePattern.exec(text) ?? [];
        out += text.slice(from, valueStart);
        out += sensitive ? `${leading}${PLACEHOLDER}` : assigned.replace(QUERY_ASSIGNMENT, replaceQueryAssignment);
        from = valueStart + assigned.length;
        FREE_FORM_NAME.lastIndex = from;
        match = FREE_FORM_NAME.exec(text);
      }
      return out + text.slice(from);
    };

    let next: string = value.replace(QUERY_ASSIGNMENT, replaceQueryAssignment);
    next = next.replace(AFTER_SPACE_AUTHORIZATION, replaceAuthorizationSpace);
    next = redactFreeForm(next);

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
