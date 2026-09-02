import type { EmitSink } from './EmitSink';
import { ConsoleEmitSink } from './sinks/ConsoleEmitSink';
import { loadPino } from './sinks/loadPino';
import { PinoEmitSink } from './sinks/PinoEmitSink';

let pinoFallbackWarned: boolean = false;

function warnPinoFallbackOnce(): void {
  if (pinoFallbackWarned) {
    return;
  }
  pinoFallbackWarned = true;
  console.warn(
    '@mu-ts/logger: LOG_EMIT_ENGINE=pino but pino peer is not installed; using console emit.',
  );
}

/**
 * Resolve emit sink from LOG_EMIT_ENGINE. Default is console.
 */
export function resolveEmitSink(): EmitSink {
  const engine: string | undefined = process.env.LOG_EMIT_ENGINE?.trim().toLowerCase();
  if (engine === 'pino') {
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
}
