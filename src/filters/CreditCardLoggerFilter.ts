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

  private readonly SEPARATED_DIGITS: RegExp = /\d(?:[\s.,\u00a0]*\d){12,18}/g;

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

    const redacted: string = strValue
      .replace(this.CC_DIGITS, this.replaceValue)
      .replace(this.CC_HYPHEN_PAN, this.replaceValue)
      .replace(this.CC_SPACE_PAN, this.replaceValue)
      .replace(this.BANK_DIGITS, (match: string): string => (
        isLuhnValid(match) ? this.replaceValue : match
      ))
      .replace(this.SEPARATED_DIGITS, (match: string): string => {
        const digits: string = match.replace(/[\s.,\u00a0]/g, '');
        if (digits.length >= 13 && digits.length <= 19 && isLuhnValid(digits)) {
          return this.replaceValue;
        }
        return match;
      });

    if (redacted === strValue) {
      return value;
    }
    return redacted;
  }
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
