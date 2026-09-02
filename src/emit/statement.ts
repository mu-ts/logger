import type { SerializedEmit } from './EmitSink';
import { emitBootMarkerOnce, stringifyLogLine } from './format';
import { parseMaxBytes, serializeWithinMaxBytes } from './limits';
import { applyAdornments, mergeRequestContext, sealLogStatement } from './pipeline';
import type { LoggerFilter } from '../interfaces/LoggerFilter';
import type { LoggerStatement } from '../interfaces/LoggerStatement';
import type { LogLevelString } from '../interfaces/LogLevelString';
import { MUTS_LOG_FORMAT } from '../packageMeta';

function readableOutput(statement: LoggerStatement): LoggerStatement {
  const {
    fmt, clazz, name, func, msg, data, at, ...rest
  } = statement;
  return {
    fmt, clazz, name, func, msg, data, ...rest, at,
  };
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
        if (typeof maybeClazz === 'string' || typeof maybeClazz === 'number') {
          accumulator.clazz = `${maybeClazz}`;
        }
      }

      if (!accumulator.func) {
        if (typeof param === 'string' && param.endsWith('()')) accumulator.func = param;
        else if (typeof param === 'object' && (param as LoggerStatement).func) {
          accumulator.func = `${(param as LoggerStatement).func}`;
        }
      }

      if (!accumulator.msg) {
        if (typeof param === 'string' && !param.endsWith('()')) accumulator.msg = param;
        else if (typeof param === 'object' && (param as LoggerStatement).msg) {
          accumulator.msg = `${(param as LoggerStatement).msg}`;
        } else if (typeof param === 'object' && (param as Error).message) {
          accumulator.msg = `${(param as Error).message}`;
        }
      }

      if (param instanceof Error) {
        const anError: Error = {
          ...{
            type: param.constructor.name,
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
        const ctorName: string = param.constructor.name;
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
