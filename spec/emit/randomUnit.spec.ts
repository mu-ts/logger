import { describe, expect, it } from 'vitest';

import { randomUnitFloat } from '../../src/emit/randomUnit';

describe('emit/randomUnit', () => {
  it('returns a value in [0, 1)', () => {
    const value: number = randomUnitFloat();
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(1);
  });
});
