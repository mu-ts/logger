import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService } from '../../src';
import { isDebugSampled, parseSampleRate, refreshSampling, resetSamplingForTests } from '../../src/emit/sampling';

describe('emit/sampling', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    resetSamplingForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetSamplingForTests();
    vi.restoreAllMocks();
  });

  describe('parseSampleRate', () => {
    it('returns 0 when missing or invalid', () => {
      expect(parseSampleRate(undefined)).toBe(0);
      expect(parseSampleRate('')).toBe(0);
      expect(parseSampleRate('  ')).toBe(0);
      expect(parseSampleRate('nope')).toBe(0);
      expect(parseSampleRate('1.5')).toBe(0);
      expect(parseSampleRate('-0.2')).toBe(0);
    });

    it('accepts floats in [0, 1]', () => {
      expect(parseSampleRate('0')).toBe(0);
      expect(parseSampleRate('1')).toBe(1);
      expect(parseSampleRate('0.25')).toBe(0.25);
      expect(parseSampleRate('  0.5  ')).toBe(0.5);
    });
  });

  describe('refreshSampling', () => {
    it('never samples when the rate is 0', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0');
      vi.spyOn(Math, 'random').mockReturnValue(0);
      refreshSampling();
      expect(isDebugSampled()).toBe(false);
    });

    it('always samples when the rate is 1', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      vi.spyOn(Math, 'random').mockReturnValue(0.999);
      refreshSampling();
      expect(isDebugSampled()).toBe(true);
    });

    it('re-rolls on each refresh', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0.5');
      const random = vi.spyOn(Math, 'random');
      random.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);

      refreshSampling();
      expect(isDebugSampled()).toBe(true);

      refreshSampling();
      expect(isDebugSampled()).toBe(false);
    });

    it('never refreshed is false even if LOG_SAMPLE_RATE=1', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      const random = vi.spyOn(Math, 'random');
      expect(isDebugSampled()).toBe(false);
      expect(random).not.toHaveBeenCalled();
    });
  });

  describe('LoggerService sampling API', () => {
    it('rate 0 never samples after refresh', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0');
      LoggerService.refreshSampling();
      expect(LoggerService.isDebugSampled()).toBe(false);
    });

    it('rate 1 always samples after refresh', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      expect(LoggerService.isDebugSampled()).toBe(true);
    });

    it('refreshSampling re-rolls the window', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0.5');
      const random = vi.spyOn(Math, 'random');
      random.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);

      LoggerService.refreshSampling();
      expect(LoggerService.isDebugSampled()).toBe(true);

      LoggerService.refreshSampling();
      expect(LoggerService.isDebugSampled()).toBe(false);
    });

    it('resetFiltersForTests leaves isDebugSampled false until refreshSampling', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      LoggerService.refreshSampling();
      expect(LoggerService.isDebugSampled()).toBe(true);

      LoggerService.resetFiltersForTests();
      expect(LoggerService.isDebugSampled()).toBe(false);

      LoggerService.refreshSampling();
      expect(LoggerService.isDebugSampled()).toBe(true);
    });
  });
});
