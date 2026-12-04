import type { LogEnvironment, RequestContextInput } from './requestContext';

/**
 * Subset of the AWS Lambda context object used for request binding.
 */
export interface LambdaInvokeContext {
  awsRequestId?: string;
}

function environmentFromEnv(): LogEnvironment | undefined {
  const raw: string | undefined = process.env.ENVIRONMENT || process.env.STAGE;
  if (!raw) {
    return undefined;
  }
  const normalized: string = raw.trim().toLowerCase();
  if (normalized === 'development' || normalized === 'integration' || normalized === 'production') {
    return normalized;
  }
  return undefined;
}

/**
 * Build RequestContextInput from Lambda invoke context and process env.
 * Does not read authorizer claims or request bodies.
 *
 * @param _event - Reserved for future safe id extraction; unused today
 * @param lambdaContext - Lambda context (awsRequestId)
 * @param overrides - Optional field overrides after env defaults
 */
export function contextFromLambda(
  _event: unknown,
  lambdaContext?: LambdaInvokeContext,
  overrides?: Partial<RequestContextInput>,
): RequestContextInput {
  const fromEnv: RequestContextInput = {
    awsRequestId: lambdaContext?.awsRequestId,
    service: process.env.SERVICE || process.env.SERVICE_NAME,
    environment: environmentFromEnv(),
    traceId: process.env._X_AMZN_TRACE_ID,
  };

  return {
    ...fromEnv,
    ...overrides,
  };
}
