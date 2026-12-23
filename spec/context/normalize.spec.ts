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

  it('bounds long context fields to 256 UTF-8 bytes', () => {
    const normalized = normalizeRequestContextInput({
      correlationId: 'c'.repeat(400),
      traceId: 'é'.repeat(200),
    });
    expect(Buffer.byteLength(normalized.correlationId ?? '', 'utf8')).toBe(256);
    expect(Buffer.byteLength(normalized.traceId ?? '', 'utf8')).toBeLessThanOrEqual(256);
    expect((normalized.traceId ?? '').length).toBeLessThan(200);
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
