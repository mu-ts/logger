import { LoggerFilter, ToRedact } from '../index';
import { isSensitiveFieldName } from './sensitiveNames';

/**
 * Redact fields whose normalized names match a known secret or payment token.
 * Names are normalized by stripping non-alphanumerics, then lowercasing.
 */
export class SensitiveNameLoggerFilter implements LoggerFilter {
  private readonly replaceValue: string = '>>> REDACTED <<<';

  public redact({ fieldName, value }: ToRedact): unknown {
    if (!fieldName) {
      return value;
    }

    if (isSensitiveFieldName(fieldName)) {
      return this.replaceValue;
    }
    return value;
  }
}
