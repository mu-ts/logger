import { getRequestContext } from '../context/requestContext';

export const EMF_DIMENSION_ALLOWLIST: readonly string[] = [
  'service',
  'environment',
  'name',
];

export type EmfMetricUnit = 'Count';

/** Root keys that must not be used as metric names. */
export const RESERVED_EMISSION_KEYS: ReadonlySet<string> = new Set([
  '_aws',
  ...EMF_DIMENSION_ALLOWLIST,
]);

/** CloudWatch metric names: letter or digit first, then alnum . _ - */
const METRIC_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,126}$/;

/** CloudWatch namespaces: broader charset, up to 255 chars. */
const NAMESPACE_PATTERN = /^[A-Za-z0-9._#:/-]{1,255}$/;

const warnedKeys: Set<string> = new Set();

export interface EmfMetricDefinition {
  name: string;
  unit: EmfMetricUnit;
  value: number;
}

export interface BuildEmfLineInput {
  namespace: string;
  metrics: EmfMetricDefinition[];
  dimensions: Record<string, string>;
}

/**
 * Warn once per process for invalid EMF configuration or metric names.
 */
export function warnEmfOnce(key: string, message: string): void {
  if (warnedKeys.has(key)) {
    return;
  }
  warnedKeys.add(key);
  console.warn(message);
}

export function resetEmfWarningsForTests(): void {
  warnedKeys.clear();
}

/**
 * Validate a CloudWatch metric name. Rejects reserved root/dimension keys.
 */
export function sanitizeEmfMetricName(name: string): string | undefined {
  const trimmed: string = name.trim();
  if (trimmed === '' || !METRIC_NAME_PATTERN.test(trimmed)) {
    return undefined;
  }
  if (RESERVED_EMISSION_KEYS.has(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Validate a CloudWatch namespace (allows / : # unlike metric names).
 */
export function sanitizeEmfNamespace(namespace: string): string | undefined {
  const trimmed: string = namespace.trim();
  if (trimmed === '' || !NAMESPACE_PATTERN.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

/**
 * Resolve METRICS_NAMESPACE with fallback to the component name. Warn once on invalid env.
 */
export function resolveEmfNamespace(raw: string | undefined, fallbackName: string): string {
  const trimmed: string | undefined = raw?.trim();
  if (trimmed && trimmed !== '') {
    const resolved: string | undefined = sanitizeEmfNamespace(trimmed);
    if (resolved) {
      return resolved;
    }
    warnEmfOnce(
      `namespace:${trimmed}`,
      `@mu-ts/logger: METRICS_NAMESPACE "${trimmed}" is invalid; using component name.`,
    );
  }

  const fallback: string | undefined = sanitizeEmfNamespace(fallbackName.trim());
  if (fallback) {
    return fallback;
  }

  return fallbackName.trim();
}

function sanitizeDimensionValue(value: string): string | undefined {
  const trimmed: string = value.trim();
  if (trimmed === '') {
    return undefined;
  }
  if (Buffer.byteLength(trimmed, 'utf8') > 256) {
    let out: string = trimmed;
    while (out.length > 0 && Buffer.byteLength(out, 'utf8') > 256) {
      out = out.slice(0, -1);
    }
    return out === '' ? undefined : out;
  }
  return trimmed;
}

/**
 * Build dimension map from ALS context and the metrics name. Only allowlisted keys emit.
 */
export function buildEmfDimensions(metricsName: string): Record<string, string> {
  const ctx = getRequestContext();
  const dimensions: Record<string, string> = {};

  const name: string | undefined = sanitizeDimensionValue(metricsName);
  if (name) {
    dimensions.name = name;
  }

  if (ctx?.service) {
    const service: string | undefined = sanitizeDimensionValue(ctx.service);
    if (service) {
      dimensions.service = service;
    }
  }

  if (ctx?.environment) {
    const environment: string | undefined = sanitizeDimensionValue(ctx.environment);
    if (environment) {
      dimensions.environment = environment;
    }
  }

  return dimensions;
}

/**
 * Serialize one Embedded Metric Format line for CloudWatch Logs extraction.
 */
export function buildEmfLine(input: BuildEmfLineInput): string | undefined {
  const namespace: string | undefined = sanitizeEmfNamespace(input.namespace);
  if (!namespace) {
    return undefined;
  }

  const metrics: EmfMetricDefinition[] = input.metrics
    .map((metric: EmfMetricDefinition) => {
      const name: string | undefined = sanitizeEmfMetricName(metric.name);
      if (!name || !Number.isFinite(metric.value)) {
        if (metric.name.trim() !== '' && !name) {
          warnEmfOnce(
            `metric:${metric.name}`,
            `@mu-ts/logger: metric name "${metric.name}" is invalid or reserved; not emitted.`,
          );
        }
        return undefined;
      }
      return { ...metric, name };
    })
    .filter((metric: EmfMetricDefinition | undefined): metric is EmfMetricDefinition => metric !== undefined);

  if (metrics.length === 0) {
    return undefined;
  }

  const dimensions: Record<string, string> = {};
  for (const key of EMF_DIMENSION_ALLOWLIST) {
    const raw: string | undefined = input.dimensions[key];
    if (raw === undefined) {
      continue;
    }
    const value: string | undefined = sanitizeDimensionValue(raw);
    if (value) {
      dimensions[key] = value;
    }
  }

  const dimensionKeys: string[] = Object.keys(dimensions).sort((a: string, b: string) => a.localeCompare(b));
  const payload: Record<string, unknown> = {
    _aws: {
      Timestamp: Date.now(),
      CloudWatchMetrics: [{
        Namespace: namespace,
        Dimensions: dimensionKeys.length > 0 ? [dimensionKeys] : [[]],
        Metrics: metrics.map((metric: EmfMetricDefinition) => ({
          Name: metric.name,
          Unit: metric.unit,
        })),
      }],
    },
  };

  for (const key of dimensionKeys) {
    payload[key] = dimensions[key];
  }

  for (const metric of metrics) {
    payload[metric.name] = metric.value;
  }

  return JSON.stringify(payload);
}
