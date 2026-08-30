import type { LoggerFilter } from '../interfaces/LoggerFilter';

/**
 * Deep-clone and redact across the statement tree.
 * Name-based filters can replace an entire object or array subtree.
 * Value-based filters run on string and number leaves.
 */
export function redactDeep<T>(input: T, filters: LoggerFilter[] | undefined): T {
  if (!filters?.length) {
    return cloneJson(input);
  }

  try {
    return walk(input, filters, undefined, new WeakSet<object>()) as T;
  } catch {
    return {
      msg: 'log serialization failed',
      level: 'error',
    } as T;
  }
}

function walk(
  value: unknown,
  filters: LoggerFilter[],
  fieldName: string | undefined,
  seen: WeakSet<object>,
): unknown {
  if (fieldName) {
    const named: unknown = applyFilters(fieldName, value, filters);
    if (named !== value) {
      return named;
    }
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return '[Circular]';
    }
    seen.add(value);
    return value.map((item: unknown) => walk(item, filters, fieldName, seen));
  }

  if (value !== null && typeof value === 'object') {
    if (value instanceof Date) {
      return value;
    }
    if (seen.has(value)) {
      return '[Circular]';
    }
    seen.add(value);
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      out[key] = walk(child, filters, key, seen);
    }
    return out;
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return applyFilters(fieldName, value, filters);
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  return value;
}

function applyFilters(fieldName: string | undefined, value: unknown, filters: LoggerFilter[]): unknown {
  let next: unknown = value;
  for (const filter of filters) {
    next = filter.redact({
      fieldName,
      value: next,
    });
  }
  return next;
}

function cloneJson<T>(input: T): T {
  try {
    return JSON.parse(JSON.stringify(input)) as T;
  } catch {
    return {
      msg: 'log serialization failed',
      level: 'error',
    } as T;
  }
}
