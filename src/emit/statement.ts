import type { LoggerFilter } from '../interfaces/LoggerFilter';
import type { LoggerStatement } from '../interfaces/LoggerStatement';
import type { LogLevelString } from '../interfaces/LogLevelString';
import { MUTS_LOG_FORMAT } from '../packageMeta';
import type { SerializedEmit } from './EmitSink';
import { emitBootMarkerOnce, stringifyLogLine } from './format';
import { parseMaxBytes, serializeWithinMaxBytes } from './limits';
import { applyAdornments, mergeRequestContext, sealLogStatement } from './pipeline';

function readableOutput(statement: LoggerStatement): LoggerStatement {
  const {
    fmt, clazz, name, func, msg, data, at, ...rest
  } = statement;
  return {
    clazz, name, func, msg, data, ...rest, at, fmt,
  };
}

/**
 * Resolve a type label from the prototype chain so own `constructor` properties
 * (for example JSON `{"constructor":null}`) cannot crash logging.
 */
function typeNameOf(value: object, fallback: string): string {
  try {
    const proto: object | null = Object.getPrototypeOf(value) as object | null;
    const ctor: unknown = proto?.constructor;
    if (typeof ctor === 'function') {
      const label: unknown = (ctor as { name?: unknown }).name;
      if (typeof label === 'string' && label.length > 0) {
        return label;
      }
    }
  } catch {
    // Fall through to the default label.
  }
  return fallback;
}

/**
 * Stringify a log field without throwing on broken toString / valueOf.
 */
function safeFieldString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value !== 'object' && typeof value !== 'function') {
    return undefined;
  }
  try {
    const toStringFn: unknown = (value as { toString?: unknown }).toString;
    if (typeof toStringFn !== 'function') {
      return undefined;
    }
    const rendered: unknown = (toStringFn as () => unknown).call(value);
    return typeof rendered === 'string' ? rendered : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Build a sealed log statement from varargs, context, adornments, and org filters.
 */
export function buildStatement(
  name: string,
  level: LogLevelString,
  params: unknown[],
  adornments: Record<string, string> | undefined,
  filters: LoggerFilter[] | undefined,
): LoggerStatement {
  const statement: LoggerStatement = params
    .filter((param: unknown) => param !== undefined && param !== null)
    .reduce((accumulator: LoggerStatement, param: unknown): LoggerStatement => {
      if (!accumulator.at) accumulator.at = new Date();

      if (!accumulator.clazz && typeof param === 'object') {
        const maybeClazz: unknown = (param as LoggerStatement).clazz;
        const clazz: string | undefined = safeFieldString(maybeClazz);
        if (clazz !== undefined) {
          accumulator.clazz = clazz;
        }
      }

      if (!accumulator.func) {
        if (typeof param === 'string' && param.endsWith('()')) accumulator.func = param;
        else if (typeof param === 'object' && (param as LoggerStatement).func) {
          const func: string | undefined = safeFieldString((param as LoggerStatement).func);
          if (func !== undefined) {
            accumulator.func = func;
          }
        }
      }

      if (!accumulator.msg) {
        if (typeof param === 'string' && !param.endsWith('()')) accumulator.msg = param;
        else if (typeof param === 'object' && (param as LoggerStatement).msg) {
          const msg: string | undefined = safeFieldString((param as LoggerStatement).msg);
          if (msg !== undefined) {
            accumulator.msg = msg;
          }
        } else if (typeof param === 'object' && (param as Error).message) {
          const msg: string | undefined = safeFieldString((param as Error).message);
          if (msg !== undefined) {
            accumulator.msg = msg;
          }
        }
      }

      if (param instanceof Error) {
        const anError: Error = {
          ...{
            type: typeNameOf(param, 'Error'),
            message: param.message,
            stack: param.stack,
          },
          ...param,
        };
        if (accumulator.errs) {
          accumulator.errs.push(anError);
        } else if (accumulator.err) {
          accumulator.errs = [accumulator.err, anError];
          delete accumulator.err;
        } else {
          accumulator.err = anError;
        }
      } else if (param !== null && typeof param === 'object') {
        if (!accumulator.data) accumulator.data = {};
        const ctorName: string = typeNameOf(param, 'Object');
        if (ctorName === 'Object') accumulator.data = { ...accumulator.data, ...param };
        else {
          accumulator.data[ctorName] = { ...param };
        }
      }

      return accumulator;
    }, {} as LoggerStatement);

  statement.name = name;
  statement.level = level;
  statement.fmt = MUTS_LOG_FORMAT;

  const contextual: LoggerStatement = mergeRequestContext(statement);
  const adorned: LoggerStatement = applyAdornments(contextual, adornments);
  return readableOutput(sealLogStatement(adorned, filters));
}

function toSerializedEmit(line: string): SerializedEmit {
  return { line, value: JSON.parse(line) as unknown };
}

/**
 * Serialize a sealed statement for stdout (boot marker, LOG_MAX_BYTES, LOG_PRETTY).
 * Returns both the capped line and the JSON-primitive value that produced it.
 *
 * @param writeBoot optional sink write for the boot marker; omit or no-op in unit tests
 */
export function serializeStatement(
  statement: LoggerStatement,
  writeBoot?: (emit: SerializedEmit) => void,
): SerializedEmit {
  if (writeBoot) {
    emitBootMarkerOnce(writeBoot);
  }
  const maxBytes: number | undefined = parseMaxBytes(process.env.LOG_MAX_BYTES);
  const line: string = maxBytes === undefined
    ? stringifyLogLine(statement)
    : serializeWithinMaxBytes(statement, maxBytes, stringifyLogLine);
  return toSerializedEmit(line);
}
