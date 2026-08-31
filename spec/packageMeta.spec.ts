import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { MUTS_LOG_FORMAT, PACKAGE_NAME, PACKAGE_VERSION } from '../src/packageMeta';

describe('packageMeta', () => {
  it('PACKAGE_VERSION matches package.json version', () => {
    const pkg: { name: string; version: string } = JSON.parse(
      readFileSync(join(process.cwd(), 'package.json'), 'utf8'),
    ) as { name: string; version: string };
    expect(PACKAGE_NAME).toBe(pkg.name);
    expect(PACKAGE_VERSION).toBe(pkg.version);
  });

  it('muts-v4 lines require package major >= 4', () => {
    if (MUTS_LOG_FORMAT !== 'muts-v4') {
      return;
    }
    const major: number = Number.parseInt(PACKAGE_VERSION.split('.')[0] ?? '0', 10);
    expect(major).toBeGreaterThanOrEqual(4);
  });
});
