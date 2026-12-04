import { AsyncLocalStorage } from 'node:async_hooks';

export type LogEnvironment = 'development' | 'integration' | 'production';

export interface RequestContext {
  awsRequestId?: string;
  correlationId?: string;
  service?: string;
  environment?: LogEnvironment;
  /** X-Ray / ALB trace header when present (e.g. Lambda `_X_AMZN_TRACE_ID`). */
  traceId?: string;
  debugSampled?: boolean;
}

export type RequestContextInput = Omit<RequestContext, 'debugSampled'>;

const storage: AsyncLocalStorage<RequestContext> = new AsyncLocalStorage<RequestContext>();

export const REQUEST_CONTEXT_FIELD_KEYS: readonly (keyof RequestContextInput)[] = [
  'awsRequestId',
  'correlationId',
  'service',
  'environment',
  'traceId',
];

/** Max UTF-8 bytes per bound context field at MUTS.run(). */
export const CONTEXT_FIELD_MAX_UTF8_BYTES = 256;

function boundContextField(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    return undefined;
  }
  let text: string = String(value).trim();
  if (text === '') {
    return undefined;
  }
  while (text.length > 0 && Buffer.byteLength(text, 'utf8') > CONTEXT_FIELD_MAX_UTF8_BYTES) {
    text = text.slice(0, -1);
  }
  return text === '' ? undefined : text;
}

/**
 * Coerce and bound caller context before ALS bind. Ids only; never raw headers.
 */
export function normalizeRequestContextInput(input: RequestContextInput): RequestContextInput {
  return {
    awsRequestId: boundContextField(input.awsRequestId),
    correlationId: boundContextField(input.correlationId),
    service: boundContextField(input.service),
    environment: boundContextField(input.environment) as LogEnvironment | undefined,
    traceId: boundContextField(input.traceId),
  };
}

/**
 * Current invocation context when inside MUTS.run().
 */
export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/**
 * Bind request context for one async chain. Uses als.run() so warm invocations do not leak.
 */
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}
