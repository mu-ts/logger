import type { LoggerStatement } from '../interfaces/LoggerStatement';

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

function lineBytes(statement: LoggerStatement): number {
  return Buffer.byteLength(JSON.stringify(statement), 'utf8');
}

function withTruncatedMsg(statement: LoggerStatement, msg: string): LoggerStatement {
  return {
    ...statement,
    msg,
    _truncated: true,
  };
}

function shrinkMsg(statement: LoggerStatement, maxBytes: number): LoggerStatement {
  const msg: string = statement.msg ?? '';
  let low: number = 0;
  let high: number = msg.length;
  let best: LoggerStatement = withTruncatedMsg(statement, '');

  while (low <= high) {
    const mid: number = Math.floor((low + high) / 2);
    const candidate: LoggerStatement = withTruncatedMsg(statement, msg.slice(0, mid));
    if (lineBytes(candidate) <= maxBytes) {
      best = candidate;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best;
}

function minimalEnvelope(statement: LoggerStatement): LoggerStatement {
  return {
    fmt: statement.fmt,
    name: statement.name,
    level: statement.level,
    msg: '[truncated]',
    _truncated: true,
    at: statement.at,
  };
}

/**
 * Shrink a sealed statement so its compact JSON is at most maxBytes.
 * Drops data first, then shortens msg, then falls back to a minimal envelope.
 */
export function capLogStatement(statement: LoggerStatement, maxBytes: number): LoggerStatement {
  if (lineBytes(statement) <= maxBytes) {
    return statement;
  }

  let next: LoggerStatement = {
    ...statement,
    _truncated: true,
  };

  if (next.data !== undefined) {
    next = { ...next };
    delete next.data;
    if (lineBytes(next) <= maxBytes) {
      return next;
    }
  }

  if (next.msg !== undefined) {
    next = shrinkMsg(next, maxBytes);
    if (lineBytes(next) <= maxBytes) {
      return next;
    }
  }

  return minimalEnvelope(statement);
}
