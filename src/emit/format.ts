import { MUTS_LOG_FORMAT, PACKAGE_NAME, PACKAGE_VERSION } from '../packageMeta';

let bootWritten: boolean = false;

/**
 * Pretty-print when LOG_PRETTY is 1, true, or yes (case-insensitive).
 * Default is compact single-line JSON for CloudWatch.
 */
export function isLogPretty(): boolean {
  const value: string | undefined = process.env.LOG_PRETTY;
  if (!value) {
    return false;
  }
  const normalized: string = value.trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
}

/**
 * Serialize a log statement. Compact by default. Indent when LOG_PRETTY is set.
 */
export function stringifyLogLine(statement: unknown): string {
  if (isLogPretty()) {
    return JSON.stringify(statement, null, 2);
  }
  return JSON.stringify(statement);
}

/**
 * Write one boot line on the first emit so Insights can detect modern format.
 */
export function emitBootMarkerOnce(write: (line: string) => void = (line: string): void => {
  console.log(line);
}): void {
  if (bootWritten) {
    return;
  }
  bootWritten = true;
  write(stringifyLogLine({
    fmt: MUTS_LOG_FORMAT,
    name: PACKAGE_NAME,
    msg: `${PACKAGE_NAME} ready`,
    version: PACKAGE_VERSION,
    level: 'info',
    at: new Date().toISOString(),
  }));
}

/**
 * Reset boot state between tests.
 */
export function resetEmitStateForTests(): void {
  bootWritten = false;
}
