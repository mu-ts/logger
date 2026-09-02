import { shouldEmitAlcObject } from './alc';
import type { EmitSink } from './EmitSink';
import { ConsoleEmitSink } from './sinks/ConsoleEmitSink';
import { loadPino } from './sinks/loadPino';
import { PinoEmitSink } from './sinks/PinoEmitSink';

let pinoFallbackWarned: boolean = false;
let pinoAlcWarned: boolean = false;

function warnPinoFallbackOnce(): void {
  if (pinoFallbackWarned) {
    return;
  }
  pinoFallbackWarned = true;
  console.warn(
    '@mu-ts/logger: LOG_EMIT_ENGINE=pino but pino peer is not installed; using console emit.',
  );
}

function warnPinoAlcOnce(): void {
  if (pinoAlcWarned) {
    return;
  }
  pinoAlcWarned = true;
  console.warn(
    '@mu-ts/logger: LOG_EMIT_ENGINE=pino with AWS_LAMBDA_LOG_FORMAT=JSON falls back to console so ALC can nest message as an object.',
  );
}

/**
 * Resolve emit sink from LOG_EMIT_ENGINE. Default is console.
 * Pino + ALC object emit falls back to console (Pino cannot nest ALC message).
 */
export function resolveEmitSink(): EmitSink {
  const engine: string | undefined = process.env.LOG_EMIT_ENGINE?.trim().toLowerCase();
  if (engine === 'pino') {
    if (shouldEmitAlcObject()) {
      warnPinoAlcOnce();
      return new ConsoleEmitSink();
    }
    if (loadPino()) {
      return new PinoEmitSink();
    }
    warnPinoFallbackOnce();
  }
  return new ConsoleEmitSink();
}

/**
 * Reset fallback warning state between tests.
 */
export function resetResolveSinkForTests(): void {
  pinoFallbackWarned = false;
  pinoAlcWarned = false;
}
