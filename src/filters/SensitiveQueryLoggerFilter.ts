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
 * Sensitive values run to `&` or `#` (raw `?` inside a secret stays covered),
 * also when nested under a prose name like `failed payload=`: a multi-word
 * secret or a following `private key=` cannot be told apart from trailing text.
 * Non-sensitive values are rescanned so a nested `?secret=` or a leading
 * `client_secret=` inside the value is still found.
 * Names may contain spaces (`api key=` normalizes to `apikey`) but never end
 * in one, so the name and `\s*=` cannot backtrack against each other.
 * Whitespace around `=` is kept verbatim.
 */
const QUERY_ASSIGNMENT: RegExp = /(^|[?&#])([^=?&#]*[^=?&#\s])(\s*=\s*)([^&#]*)/gi;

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
 * QUERY_ASSIGNMENT (e.g. `payload=form=client_secret=…`). The value crosses
 * spaces after an embedded `=` only into an earlier pass's placeholder, so
 * `password= <redacted>` is not cut into an empty `password=` that gets a
 * second redaction, and a stray `=` (`abc== password=…`) hides no next word.
 */
const FREE_FORM_NAME: RegExp = /\s([^=?&#\s]+)\s*=/g;
const FREE_FORM_SENSITIVE_VALUE: RegExp = /(\s*)(?:(?:bearer|basic)\s+)?[^&#\s]*/iy;
const FREE_FORM_VALUE: RegExp = new RegExp(`(?:=\\s+${PLACEHOLDER}|[^&#\\s])*`, 'y');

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
