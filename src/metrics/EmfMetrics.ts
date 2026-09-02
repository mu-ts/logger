import { buildEmfDimensions, buildEmfLine, resolveEmfNamespace } from '../emit/emf';
import type { Metrics } from '../interfaces/Metrics';

/**
 * Writes thin EMF count lines to stdout. Dimensions are allowlisted only.
 */
export class EmfMetrics implements Metrics {
  private readonly namespace: string;

  constructor(private readonly name: string) {
    this.namespace = resolveEmfNamespace(process.env.METRICS_NAMESPACE, name);
  }

  public count(metricName: string, value: number = 1): void {
    if (!Number.isFinite(value)) {
      return;
    }

    const line: string | undefined = buildEmfLine({
      namespace: this.namespace,
      metrics: [{ name: metricName, unit: 'Count', value }],
      dimensions: buildEmfDimensions(this.name),
    });

    if (line !== undefined) {
      // stdout.write keeps _aws at the log-event root under ALC JSON.
      // console.log would nest or escape the EMF payload and break extraction.
      process.stdout.write(`${line}\n`);
    }
  }
}
