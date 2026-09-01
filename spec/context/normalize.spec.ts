import { describe, expect, it } from 'vitest';

import { normalizeRequestContextInput } from '../../src/context/requestContext';

describe('context/requestContext normalize', () => {
  it('drops non-scalar context values', () => {
    const normalized = normalizeRequestContextInput({
      awsRequestId: { bad: true } as unknown as string,
      correlationId: 'corr-1',
    });
    expect(normalized.awsRequestId).toBeUndefined();
    expect(normalized.correlationId).toBe('corr-1');
  });

  it('trims whitespace-only fields', () => {
    const normalized = normalizeRequestContextInput({
      service: '   ',
      environment: 'production',
    });
    expect(normalized.service).toBeUndefined();
    expect(normalized.environment).toBe('production');
  });
});
