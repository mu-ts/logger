/**
 * Thin metrics facade. EMF lines on stdout; not a substitute for CloudWatch cost control.
 */
export interface Metrics {
  /**
   * Emit a count metric as one EMF JSON line on stdout.
   * @param name metric name (letters, digits, dot, underscore, hyphen)
   * @param value defaults to 1
   */
  count(name: string, value?: number): void;
}
