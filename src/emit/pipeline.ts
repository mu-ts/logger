import { redactDeep } from './redact';
import type { LoggerFilter } from '../interfaces/LoggerFilter';
import type { LoggerStatement } from '../interfaces/LoggerStatement';

export const RESERVED_ADORNMENT_KEYS: ReadonlySet<string> = new Set([
  'level',
  'name',
  'fmt',
  'msg',
  'at',
  'err',
  'errs',
  'data',
  'func',
  'clazz',
  '_truncated',
]);

/**
 * Copy adornments onto the statement. Reserved core fields are never overwritten.
 */
export function applyAdornments(
  statement: LoggerStatement,
  adornments?: Record<string, string>,
): LoggerStatement {
  if (!adornments) {
    return statement;
  }

  const adorned: LoggerStatement & Record<string, string> = { ...statement } as LoggerStatement & Record<string, string>;
  for (const key of Object.keys(adornments)) {
    if (RESERVED_ADORNMENT_KEYS.has(key)) {
      continue;
    }
    adorned[key] = adornments[key];
  }
  return adorned;
}

/**
 * Redact the full statement before any sink sees it. Never throws.
 * On failure, keep the envelope fields and a safe reason.
 */
export function sealLogStatement(
  statement: LoggerStatement,
  filters?: LoggerFilter[],
): LoggerStatement {
  try {
    return redactDeep(statement, filters);
  } catch {
    return {
      fmt: statement.fmt,
      name: statement.name,
      level: statement.level,
      msg: 'log serialization failed',
      func: statement.func,
      at: statement.at instanceof Date ? statement.at : new Date(),
    };
  }
}
