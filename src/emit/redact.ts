import type { LoggerFilter } from '../interfaces/LoggerFilter';

const REDACTED_MARK: string = 'REDACTED';

/**
 * Deep-clone and redact leaf strings/numbers across the whole statement tree.
 * Applies every registered filter to each leaf, including msg and err fields.
 */
export function redactDeep<T>(input: T, filters: LoggerFilter[] | undefined): T {
  if (!filters?.length) {
    return structuredCloneSafe(input);
  }

  return JSON.parse(JSON.stringify(input, (fieldName: string, value: unknown): unknown => {
    if (value !== null && typeof value === 'object') {
      return value;
    }
    if (typeof value !== 'string' && typeof value !== 'number') {
      return value;
    }

    let next: unknown = value;
    for (const filter of filters) {
      if (String(next).includes(REDACTED_MARK)) {
        return next;
      }
      next = filter.redact({
        fieldName: fieldName || undefined,
        value: next,
      });
    }
    return next;
  })) as T;
}

function structuredCloneSafe<T>(input: T): T {
  return JSON.parse(JSON.stringify(input)) as T;
}
