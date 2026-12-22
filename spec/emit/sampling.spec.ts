import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LoggerService, MUTS } from '../../src';
import * as randomUnitModule from '../../src/emit/randomUnit';
import {
  isDebugSampled,
  parseSampleRate,
  refreshSampling,
  resetSamplingForTests,
  rollSampled,
} from '../../src/emit/sampling';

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

  describe('rollSampled', () => {
    it('returns false for rate 0 without drawing randomness', () => {
      const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
      expect(rollSampled(0)).toBe(false);
      expect(unit).not.toHaveBeenCalled();
    });

    it('returns true for rate 1 without drawing randomness', () => {
      const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
      expect(rollSampled(1)).toBe(true);
      expect(unit).not.toHaveBeenCalled();
    });

    it('compares randomUnitFloat against fractional rates', () => {
      const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
      unit.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);
      expect(rollSampled(0.5)).toBe(true);
      expect(rollSampled(0.5)).toBe(false);
    });
  });

  describe('refreshSampling', () => {
    it('never samples when the rate is 0', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0');
      refreshSampling();
      expect(isDebugSampled()).toBe(false);
    });

    it('always samples when the rate is 1', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      refreshSampling();
      expect(isDebugSampled()).toBe(true);
    });

    it('re-rolls on each refresh', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0.5');
      const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
      unit.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);

      refreshSampling();
      expect(isDebugSampled()).toBe(true);

      refreshSampling();
      expect(isDebugSampled()).toBe(false);
    });

    it('never refreshed is false even if LOG_SAMPLE_RATE=1', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
      expect(isDebugSampled()).toBe(false);
      expect(unit).not.toHaveBeenCalled();
    });

    it('updates debugSampled on the request context when refreshed inside MUTS.run', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '0');
      MUTS.run({ awsRequestId: 'req-refresh' }, () => {
        expect(isDebugSampled()).toBe(false);
        vi.stubEnv('LOG_SAMPLE_RATE', '1');
        refreshSampling();
        expect(isDebugSampled()).toBe(true);
      });
    });

    it('reads debugSampled from MUTS.run context without process-wide refresh', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');

      MUTS.run({ awsRequestId: 'req-1' }, () => {
        expect(isDebugSampled()).toBe(true);
      });

      expect(isDebugSampled()).toBe(false);
    });

    it('does not leak legacy process-wide sampling after MUTS.run exits', () => {
      vi.stubEnv('LOG_SAMPLE_RATE', '1');
      refreshSampling();
      expect(isDebugSampled()).toBe(true);

      vi.stubEnv('LOG_SAMPLE_RATE', '0');
      MUTS.run({ awsRequestId: 'req-2' }, () => {
        expect(isDebugSampled()).toBe(false);
      });

      expect(isDebugSampled()).toBe(false);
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
      const unit = vi.spyOn(randomUnitModule, 'randomUnitFloat');
      unit.mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);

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
