import { LoggerFilter, ToRedact } from '../index';

/**
 * Credit card information leaking into logs is a big PCI risk. So
 * we aggressively seek out data that looks like a CC number and redact it.
 *
 * Values are NFKC-normalized and any character that is neither a digit nor a
 * letter is treated as a separator, so `4111.1111/1111\t1111` is seen as the
 * same 16 digits as `4111111111111111`. Letters end a digit group so that hex
 * identifiers such as UUIDs are not merged into one long number.
 */
export class CreditCardLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = '>>> REDACTED <<<';

  /** Bank account numbers start at 12 digits; card numbers run 13-19. */
  private readonly MIN_DIGITS: number = 12;

  private readonly DIGIT: RegExp = /\p{Nd}/gu;

  private readonly LETTER: RegExp = /\p{L}/u;

  public redact({ value }: ToRedact): unknown {
    const strValue: string = String(value);
    if (strValue === this.replaceValue) return value;
    if (this.countDigits(strValue.normalize('NFKC')) < this.MIN_DIGITS) return value;

    const spans: Array<[number, number]> = this.findDigitGroups(strValue);
    if (spans.length === 0) return value;

    let redacted: string = '';
    let cursor: number = 0;
    for (const [start, end] of spans) {
      redacted += strValue.slice(cursor, start) + this.replaceValue;
      cursor = end;
    }
    return redacted + strValue.slice(cursor);
  }

  /**
   * Returns the [start, end) offsets, in the original string, of every run of
   * digits joined by separators that holds at least MIN_DIGITS digits.
   */
  private findDigitGroups(value: string): Array<[number, number]> {
    const spans: Array<[number, number]> = [];
    let start: number = -1;
    let end: number = -1;
    let digits: number = 0;

    const flush = (): void => {
      if (digits >= this.MIN_DIGITS) spans.push([start, end]);
      start = -1;
      end = -1;
      digits = 0;
    };

    let offset: number = 0;
    for (const char of value) {
      const normalized: string = char.normalize('NFKC');
      if (this.LETTER.test(normalized)) {
        flush();
      } else {
        const count: number = this.countDigits(normalized);
        if (count > 0) {
          if (start < 0) start = offset;
          end = offset + char.length;
          digits += count;
        }
      }
      offset += char.length;
    }
    flush();

    return spans;
  }

  private countDigits(value: string): number {
    return value.match(this.DIGIT)?.length ?? 0;
  }
}
