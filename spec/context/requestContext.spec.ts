import { describe, expect, it } from 'vitest';

import { getRequestContext, runWithRequestContext } from '../../src/context/requestContext';

describe('context/requestContext', () => {
  it('returns undefined outside runWithRequestContext', () => {
    expect(getRequestContext()).toBeUndefined();
  });

  it('does not leak context between sequential runs', async () => {
    const seen: string[] = [];

    await runWithRequestContext({ awsRequestId: 'req-1' }, async () => {
      seen.push(getRequestContext()?.awsRequestId ?? '');
      await Promise.resolve();
      seen.push(getRequestContext()?.awsRequestId ?? '');
    });

    runWithRequestContext({ awsRequestId: 'req-2' }, () => {
      seen.push(getRequestContext()?.awsRequestId ?? '');
    });

    expect(seen).toEqual(['req-1', 'req-1', 'req-2']);
    expect(getRequestContext()).toBeUndefined();
  });

  it('restores outer context after nested run', () => {
    runWithRequestContext({ awsRequestId: 'outer' }, () => {
      runWithRequestContext({ awsRequestId: 'inner' }, () => {
        expect(getRequestContext()?.awsRequestId).toBe('inner');
      });
      expect(getRequestContext()?.awsRequestId).toBe('outer');
    });
  });
});
