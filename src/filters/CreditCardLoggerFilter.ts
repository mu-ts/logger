import { LoggerFilter, ToRedact } from '../index';

/** Context id fields are ids-only; skip value-based PAN scanning on them. */
const SKIP_VALUE_SCAN_FIELDS: ReadonlySet<string> = new Set([
  'awsrequestid',
  'correlationid',
  'traceid',
]);

/**
 * Credit card information leaking into logs is a PCI risk.
 * Brand-prefix patterns redact unconditionally. Bare digit runs redact only when Luhn-valid.
 */
export class CreditCardLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = '>>> REDACTED <<<';

  private readonly BANK_DIGITS: RegExp = /\b\d{13,17}\b/g;

  private readonly CC_HYPHEN_PAN: RegExp = /\b\d{4}(?:-\d{4}){3}\b|\b\d{4}-\d{6}-\d{5}\b/g;

  private readonly CC_SPACE_PAN: RegExp = /\b(?:\d{4} ){3}\d{4}\b/g;

  /* eslint-disable sonarjs/regex-complexity -- Card-brand pattern is intentionally specific; simplifying it risks missed redactions. */
  private readonly CC_DIGITS: RegExp = new RegExp(
    /\b(?:4\d{12}(?:\d{3})?|[25][1-7]\d{14}|6(?:011|5\d{2})\d{12}|3[47]\d{13}|3(?:0[0-5]|[68]\d)\d{11}|(?:2131|1800|35\d{3})\d{11})\b/g,
  );
  /* eslint-enable sonarjs/regex-complexity */

  public redact({ fieldName, value }: ToRedact): unknown {
    if (fieldName !== undefined) {
      const normalized: string = fieldName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      if (SKIP_VALUE_SCAN_FIELDS.has(normalized)) {
        return value;
      }
    }

    if (typeof value !== 'string' && typeof value !== 'number') {
      return value;
    }

    const strValue: string = String(value);
    if (strValue === this.replaceValue || strValue.length < 12) {
      return value;
    }

    const scan: string = strValue.normalize('NFKC');
    const redacted: string = scan
      .replace(this.CC_DIGITS, this.replaceValue)
      .replace(this.CC_HYPHEN_PAN, this.replaceValue)
      .replace(this.CC_SPACE_PAN, this.replaceValue)
      .replace(this.BANK_DIGITS, (match: string): string => (
        isLuhnValid(match) ? this.replaceValue : match
      ));
    const separated: string = redactSeparatedRuns(redacted, this.replaceValue);

    if (separated === scan) {
      return value;
    }
    return separated;
  }
}

const PAN_SEPARATOR: RegExp = /[\s.,:/\u00a0]/;

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/**
 * Scan separator-joined digit runs with no 19-digit cap.
 * A capped greedy regex can leave a slash PAN in the clear when extra digits sit in front.
 */
function redactSeparatedRuns(scan: string, replaceValue: string): string {
  let out: string = '';
  let i: number = 0;
  while (i < scan.length) {
    if (!isDigit(scan[i])) {
      out += scan[i];
      i += 1;
      continue;
    }

    let j: number = i;
    let lastDigit: number = i;
    while (j < scan.length) {
      if (isDigit(scan[j])) {
        lastDigit = j;
        j += 1;
        continue;
      }
      if (PAN_SEPARATOR.test(scan[j])) {
        j += 1;
        continue;
      }
      break;
    }

    const run: string = scan.slice(i, lastDigit + 1);
    out += redactSeparatedRun(run, replaceValue);
    i = lastDigit + 1;
  }
  return out;
}

function redactSeparatedRun(run: string, replaceValue: string): string {
  const digitIndexes: number[] = [];
  for (let i: number = 0; i < run.length; i++) {
    if (isDigit(run[i])) {
      digitIndexes.push(i);
    }
  }

  const digits: string = digitIndexes.map((index: number) => run[index]).join('');
  if (digits.length < 13) {
    return run;
  }
  if (digits.length <= 19 && isLuhnValid(digits)) {
    return replaceValue;
  }
  // Bare runs of 13-19 digits already failed the whole-run Luhn gate.
  // Window-scanning those would redact a substring of a non-card number.
  if (!PAN_SEPARATOR.test(run) && digits.length <= 19) {
    return run;
  }

  const spans: Array<{ start: number; end: number }> = findPanSpans(digits, digitIndexes);
  if (spans.length === 0) {
    return run;
  }
  return applySpans(run, spans, replaceValue);
}

/**
 * Only start candidate PANs at the beginning of a digit group.
 * Mid-group starts (e.g. inside a year in a timestamp) cause Luhn false positives.
 */
function digitGroupStarts(digitIndexes: number[]): number[] {
  const starts: number[] = [0];
  for (let d: number = 1; d < digitIndexes.length; d++) {
    if (digitIndexes[d] !== digitIndexes[d - 1] + 1) {
      starts.push(d);
    }
  }
  return starts;
}

function findPanSpans(
  digits: string,
  digitIndexes: number[],
): Array<{ start: number; end: number }> {
  const windows: Array<{ start: number; end: number }> = [];
  for (const start of digitGroupStarts(digitIndexes)) {
    if (start > digits.length - 13) {
      break;
    }
    const maxLen: number = Math.min(19, digits.length - start);
    for (let len: number = 13; len <= maxLen; len++) {
      if (isLuhnValid(digits.slice(start, start + len))) {
        windows.push({ start, end: start + len - 1 });
      }
    }
  }

  const merged: Array<{ start: number; end: number }> = [];
  for (const window of windows) {
    const last: { start: number; end: number } | undefined = merged[merged.length - 1];
    if (last !== undefined && window.start <= last.end) {
      last.end = Math.max(last.end, window.end);
      continue;
    }
    merged.push({ start: window.start, end: window.end });
  }

  return merged.map((window: { start: number; end: number }) => ({
    start: digitIndexes[window.start],
    end: digitIndexes[window.end],
  }));
}

function applySpans(
  run: string,
  spans: Array<{ start: number; end: number }>,
  replaceValue: string,
): string {
  let out: string = '';
  let cursor: number = 0;
  for (const span of spans) {
    out += run.slice(cursor, span.start) + replaceValue;
    cursor = span.end + 1;
  }
  return out + run.slice(cursor);
}

function isLuhnValid(digits: string): boolean {
  let sum: number = 0;
  let alternate: boolean = false;
  for (let i: number = digits.length - 1; i >= 0; i--) {
    let n: number = Number(digits[i]);
    if (Number.isNaN(n)) {
      return false;
    }
    if (alternate) {
      n *= 2;
      if (n > 9) {
        n -= 9;
      }
    }
    sum += n;
    alternate = !alternate;
  }
  return digits.length > 0 && sum % 10 === 0;
}
