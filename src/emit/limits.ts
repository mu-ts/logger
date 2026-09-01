import { REQUEST_CONTEXT_FIELD_KEYS } from '../context/requestContext';
import type { LoggerStatement } from '../interfaces/LoggerStatement';

export const TRUNCATED_FALLBACK_LINE = '{"_truncated":true}';

type CapRecord = Record<string, unknown>;

/**
 * Parse LOG_MAX_BYTES. Missing, invalid, or non-positive values mean no cap.
 */
export function parseMaxBytes(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const trimmed: string = raw.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const parsed: number = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return undefined;
  }
  return parsed;
}

function utf8Bytes(line: string): number {
  return Buffer.byteLength(line, 'utf8');
}

function emitIfFits(
  value: unknown,
  maxBytes: number,
  serialize: (value: unknown) => string,
): string | undefined {
  const line: string = serialize(value);
  if (utf8Bytes(line) <= maxBytes) {
    return line;
  }
  return undefined;
}

function stripOneError(err: unknown): unknown {
  if (err === null || typeof err !== 'object') {
    return err;
  }
  const asErr: Error & { type?: string } = err as Error & { type?: string };
  const stripped: CapRecord = { ...asErr };
  if (asErr.message !== undefined && stripped.message === undefined) {
    stripped.message = asErr.message;
  }
  if (asErr.type !== undefined) {
    stripped.type = asErr.type;
  }
  delete stripped.stack;
  return stripped;
}

function stripErrorStacks(statement: CapRecord): CapRecord {
  const next: CapRecord = { ...statement };
  if (next.err !== undefined) {
    next.err = stripOneError(next.err);
  }
  if (Array.isArray(next.errs)) {
    next.errs = next.errs.map(stripOneError);
  }
  return next;
}

function shrinkField(
  base: CapRecord,
  field: string,
  original: string,
  maxBytes: number,
  serialize: (value: unknown) => string,
): CapRecord | undefined {
  let low: number = 0;
  let high: number = original.length;
  let best: CapRecord | undefined;

  while (low <= high) {
    const mid: number = Math.floor((low + high) / 2);
    const candidate: CapRecord = {
      ...base,
      [field]: original.slice(0, mid),
      _truncated: true,
    };
    if (emitIfFits(candidate, maxBytes, serialize) !== undefined) {
      best = candidate;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best;
}

function appendContextFields(statement: LoggerStatement, envelope: CapRecord): CapRecord {
  const next: CapRecord = { ...envelope };
  for (const key of REQUEST_CONTEXT_FIELD_KEYS) {
    const value: string | undefined = statement[key];
    if (value !== undefined && value !== '') {
      next[key] = value;
    }
  }
  return next;
}

function minimalEnvelope(statement: LoggerStatement): CapRecord {
  return appendContextFields(statement, {
    fmt: statement.fmt,
    name: statement.name,
    level: statement.level,
    msg: '[truncated]',
    _truncated: true,
    at: statement.at,
  });
}

function dropOptionalFields(
  envelope: CapRecord,
  maxBytes: number,
  serialize: (value: unknown) => string,
): string | undefined {
  const keys: string[] = ['at', 'fmt', 'level', 'name', 'msg'];
  const current: CapRecord = { ...envelope };
  for (const key of keys) {
    if (!(key in current)) {
      continue;
    }
    delete current[key];
    const line: string | undefined = emitIfFits(current, maxBytes, serialize);
    if (line !== undefined) {
      return line;
    }
  }
  return undefined;
}

/**
 * Serialize a sealed statement so the emitted line is at most maxBytes.
 * Measures the string `serialize` returns, not a compact-only JSON.stringify.
 * Shrinks data, then err stacks, then msg, then a minimal envelope, then name,
 * then optional fields. Last resort is {"_truncated":true}. Caps smaller than
 * that fallback still emit it.
 */
export function serializeWithinMaxBytes(
  statement: LoggerStatement,
  maxBytes: number,
  serialize: (value: unknown) => string,
): string {
  const full: string | undefined = emitIfFits(statement, maxBytes, serialize);
  if (full !== undefined) {
    return full;
  }

  let next: CapRecord = {
    ...statement,
    _truncated: true,
  };

  if (next.data !== undefined) {
    next = { ...next };
    delete next.data;
    const line: string | undefined = emitIfFits(next, maxBytes, serialize);
    if (line !== undefined) {
      return line;
    }
  }

  if (next.err !== undefined || next.errs !== undefined) {
    next = stripErrorStacks(next);
    const line: string | undefined = emitIfFits(next, maxBytes, serialize);
    if (line !== undefined) {
      return line;
    }
  }

  if (typeof next.msg === 'string') {
    const shrunk: CapRecord | undefined = shrinkField(next, 'msg', next.msg, maxBytes, serialize);
    if (shrunk !== undefined) {
      return serialize(shrunk);
    }
  }

  const envelope: CapRecord = minimalEnvelope(statement);
  const envelopeLine: string | undefined = emitIfFits(envelope, maxBytes, serialize);
  if (envelopeLine !== undefined) {
    return envelopeLine;
  }

  if (typeof envelope.name === 'string') {
    const shrunkName: CapRecord | undefined = shrinkField(
      envelope,
      'name',
      envelope.name,
      maxBytes,
      serialize,
    );
    if (shrunkName !== undefined) {
      return serialize(shrunkName);
    }
    envelope.name = '';
  }

  const dropped: string | undefined = dropOptionalFields(envelope, maxBytes, serialize);
  if (dropped !== undefined) {
    return dropped;
  }

  return TRUNCATED_FALLBACK_LINE;
}
