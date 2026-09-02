/**
 * Lambda Advanced Logging Controls JSON mode detection and object-emit gate.
 */

/**
 * True when Lambda LoggingConfig LogFormat is JSON.
 * Re-read per call so tests can stub env after sink construction.
 */
export function isAlcJsonMode(): boolean {
  return process.env.AWS_LAMBDA_LOG_FORMAT?.trim().toLowerCase() === 'json';
}

/**
 * Emit a single object to console.* so ALC nests muts-v4 under `message`.
 * Kill switch: LOG_ALC_OBJECT=0 forces the string path even under ALC JSON.
 */
export function shouldEmitAlcObject(): boolean {
  if (process.env.LOG_ALC_OBJECT?.trim() === '0') {
    return false;
  }
  return isAlcJsonMode();
}
