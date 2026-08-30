import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  emitBootMarkerOnce,
  isLogPretty,
  resetEmitStateForTests,
  stringifyLogLine,
} from '../../src/emit/format';
import { MUTS_LOG_FORMAT, PACKAGE_NAME, PACKAGE_VERSION } from '../../src/packageMeta';

describe('emit/format', () => {
  beforeEach(() => {
    resetEmitStateForTests();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    resetEmitStateForTests();
    vi.unstubAllEnvs();
  });

  describe('isLogPretty', () => {
    it('defaults to compact', () => {
      expect(isLogPretty()).toBe(false);
    });

    it('treats 1, true, and yes as pretty', () => {
      vi.stubEnv('LOG_PRETTY', '1');
      expect(isLogPretty()).toBe(true);
      vi.stubEnv('LOG_PRETTY', 'TRUE');
      expect(isLogPretty()).toBe(true);
      vi.stubEnv('LOG_PRETTY', 'yes');
      expect(isLogPretty()).toBe(true);
    });

    it('ignores other values', () => {
      vi.stubEnv('LOG_PRETTY', '0');
      expect(isLogPretty()).toBe(false);
    });
  });

  describe('stringifyLogLine', () => {
    it('emits compact JSON by default', () => {
      const line: string = stringifyLogLine({ msg: 'payment settled', level: 'info' });
      expect(line).toBe('{"msg":"payment settled","level":"info"}');
      expect(line.includes('\n')).toBe(false);
    });

    it('pretty-prints when LOG_PRETTY is set', () => {
      vi.stubEnv('LOG_PRETTY', '1');
      const line: string = stringifyLogLine({ msg: 'payment settled' });
      expect(line).toContain('\n');
      expect(line).toContain('  "msg"');
    });
  });

  describe('emitBootMarkerOnce', () => {
    it('writes one boot line with fmt muts-v4', () => {
      const writes: string[] = [];
      emitBootMarkerOnce((line: string): void => {
        writes.push(line);
      });
      emitBootMarkerOnce((line: string): void => {
        writes.push(line);
      });

      expect(writes).toHaveLength(1);
      const boot: Record<string, unknown> = JSON.parse(writes[0]) as Record<string, unknown>;
      expect(boot.fmt).toBe(MUTS_LOG_FORMAT);
      expect(boot.name).toBe(PACKAGE_NAME);
      expect(boot.msg).toBe(`${PACKAGE_NAME} ready`);
      expect(boot.version).toBe(PACKAGE_VERSION);
      expect(boot.level).toBe('info');
    });
  });
});
