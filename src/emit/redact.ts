import type { LoggerFilter } from '../interfaces/LoggerFilter';

const REDACTION_SENTINEL: string = '>>> REDACTED <<<';

/**
 * Deep-clone and redact across the statement tree.
 * Name-based filters can replace an entire object or array subtree.
 * Value-based filters run on string and number leaves only.
 */
export function redactDeep<T>(input: T, filters: LoggerFilter[] | undefined): T {
  const activeFilters: LoggerFilter[] = filters ?? [];
  return walk(input, activeFilters, undefined, new WeakSet<object>()) as T;
}

function walk(
  value: unknown,
  filters: LoggerFilter[],
  fieldName: string | undefined,
  seen: WeakSet<object>,
): unknown {
  try {
    if (fieldName !== undefined && filters.length > 0) {
      const named: unknown = applyFilters(fieldName, value, filters);
      if (shouldShortCircuitNameFilter(named, value)) {
        return named;
      }
    }

    if (Array.isArray(value)) {
      return walkArray(value, filters, fieldName, seen);
    }

    if (value !== null && typeof value === 'object') {
      return walkObject(value, filters, fieldName, seen);
    }

    if (typeof value === 'string' || typeof value === 'number') {
      return filters.length > 0 ? applyFilters(fieldName, value, filters) : value;
    }

    if (typeof value === 'bigint') {
      return value.toString();
    }

    return value;
  } catch {
    return '[unserializable]';
  }
}

function shouldShortCircuitNameFilter(named: unknown, value: unknown): boolean {
  if (named === value) {
    return false;
  }
  const valueIsContainer: boolean = Array.isArray(value)
    || (value !== null && typeof value === 'object');
  if (valueIsContainer && typeof named === 'string' && named !== REDACTION_SENTINEL) {
    return false;
  }
  return true;
}

function walkArray(
  value: unknown[],
  filters: LoggerFilter[],
  fieldName: string | undefined,
  seen: WeakSet<object>,
): unknown {
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);
  try {
    return value.map((item: unknown) => walk(item, filters, fieldName, seen));
  } finally {
    seen.delete(value);
  }
}

function walkObject(
  value: object,
  filters: LoggerFilter[],
  fieldName: string | undefined,
  seen: WeakSet<object>,
): unknown {
  if (ArrayBuffer.isView(value)) {
    return `[binary ${value.byteLength}b]`;
  }
  if (value instanceof Date) {
    return value;
  }
  if (value instanceof Map) {
    return `[Map size=${value.size}]`;
  }
  if (value instanceof Set) {
    return `[Set size=${value.size}]`;
  }

  const toJSON: unknown = (value as { toJSON?: unknown }).toJSON;
  if (typeof toJSON === 'function') {
    return walk((toJSON as () => unknown).call(value), filters, fieldName, seen);
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);
  try {
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const outKey: string = uniqueKey(out, safeRedactKey(key, filters));
      try {
        const child: unknown = (value as Record<string, unknown>)[key];
        setOwn(out, outKey, walk(child, filters, key, seen));
      } catch {
        setOwn(out, outKey, '[unserializable]');
      }
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

function safeRedactKey(key: string, filters: LoggerFilter[]): string {
  try {
    return redactKey(key, filters);
  } catch {
    return key;
  }
}

function redactKey(key: string, filters: LoggerFilter[]): string {
  if (filters.length === 0) {
    return key;
  }
  const redacted: unknown = applyFilters(undefined, key, filters);
  return typeof redacted === 'string' ? redacted : key;
}

function uniqueKey(out: Record<string, unknown>, key: string): string {
  if (!Object.hasOwn(out, key)) {
    return key;
  }
  let suffix: number = 2;
  let candidate: string = `${key}_${suffix}`;
  while (Object.hasOwn(out, candidate)) {
    suffix += 1;
    candidate = `${key}_${suffix}`;
  }
  return candidate;
}

function setOwn(out: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(out, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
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
