import { MUTS_LOG_FORMAT, PACKAGE_NAME, PACKAGE_VERSION } from '../packageMeta';
import { shouldEmitAlcObject } from './alc';
import type { SerializedEmit } from './EmitSink';

let bootWritten: boolean = false;

/**
 * Pretty-print when LOG_PRETTY is 1, true, or yes (case-insensitive).
 * Default is compact single-line JSON for CloudWatch.
 * Under ALC object emit, pretty is a no-op (compact only).
 */
export function isLogPretty(): boolean {
  if (shouldEmitAlcObject()) {
    return false;
  }
  const value: string | undefined = process.env.LOG_PRETTY;
  if (!value) {
    return false;
  }
  const normalized: string = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

/**
 * Serialize a log statement. Compact by default. Indent when LOG_PRETTY is set
 * and ALC object emit is off.
 */
export function stringifyLogLine(statement: unknown): string {
  if (isLogPretty()) {
    return JSON.stringify(statement, null, 2);
  }
  return JSON.stringify(statement);
}

/**
 * Build the boot marker as a SerializedEmit (compact under ALC object mode).
 */
export function buildBootMarkerEmit(): SerializedEmit {
  const value: Record<string, unknown> = {
    name: PACKAGE_NAME,
    msg: `${PACKAGE_NAME} ready`,
    version: PACKAGE_VERSION,
    level: 'info',
    at: new Date().toISOString(),
    fmt: MUTS_LOG_FORMAT,
  };
  return { line: stringifyLogLine(value), value };
}

/**
 * Boot marker is on by default. Set LOG_BOOT to 0, false, or no to suppress.
 */
export function isBootMarkerEnabled(): boolean {
  const value: string | undefined = process.env.LOG_BOOT;
  if (!value) {
    return true;
  }
  const normalized: string = value.trim().toLowerCase();
  return normalized !== '0' && normalized !== 'false' && normalized !== 'no';
}

/**
 * Write one boot line on the first emit so Insights can detect modern format.
 * Callers pass a sink write so boot uses the same path as application lines.
 * Honors LOG_BOOT=0 after marking the process as boot-attempted.
 */
export function emitBootMarkerOnce(write: (emit: SerializedEmit) => void): void {
  if (bootWritten) {
    return;
  }
  bootWritten = true;
  if (!isBootMarkerEnabled()) {
    return;
  }
  write(buildBootMarkerEmit());
}

/**
 * Reset boot state between tests.
 */
export function resetEmitStateForTests(): void {
  bootWritten = false;
}
