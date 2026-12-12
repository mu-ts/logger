import { LoggerFilter, ToRedact } from '../index';

/**
 * Credit card information leaking into logs is a big PCI risk. So
 * we aggressively seek out data that looks like a CC number and redact it.
 */
export class CreditCardLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = '>>> REDACTED <<<';

  private readonly MIN_ACCOUNT_DIGITS: number = 12; // anything that doesn't look like a phone number

  /**
   * A digit run, optionally broken up by spaces or dashes. No word boundaries, so
   * runs glued to letters are still found, and no upper bound, so the whole run
   * is redacted rather than leaving a tail behind.
   */
  private readonly DIGIT_RUN: RegExp = new RegExp(/\d(?:[ -]*\d)*/g);

  public redact({ value }: ToRedact): unknown {
    const strValue: string = String(value);
    if (strValue === this.replaceValue || strValue.length < this.MIN_ACCOUNT_DIGITS) return value; // try to avoid unnecessary regex checks
    return strValue.replace(this.DIGIT_RUN, (run: string) => (
      run.replace(/[ -]/g, '').length >= this.MIN_ACCOUNT_DIGITS ? this.replaceValue : run
    ));
  }
}
