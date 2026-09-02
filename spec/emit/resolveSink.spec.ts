import { afterEach, describe, expect, it, vi } from 'vitest';

import { resetResolveSinkForTests, resolveEmitSink } from '../../src/emit/resolveSink';
import { ConsoleEmitSink } from '../../src/emit/sinks/ConsoleEmitSink';
import { PinoEmitSink } from '../../src/emit/sinks/PinoEmitSink';
import * as loadPinoModule from '../../src/emit/sinks/loadPino';

describe('emit/resolveSink', () => {
  afterEach(() => {
    resetResolveSinkForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('returns ConsoleEmitSink by default', () => {
    expect(resolveEmitSink()).toBeInstanceOf(ConsoleEmitSink);
  });

  it('returns ConsoleEmitSink when LOG_EMIT_ENGINE=console', () => {
    vi.stubEnv('LOG_EMIT_ENGINE', 'console');
    expect(resolveEmitSink()).toBeInstanceOf(ConsoleEmitSink);
  });

  it('returns PinoEmitSink when LOG_EMIT_ENGINE=pino and peer is present', () => {
    vi.stubEnv('LOG_EMIT_ENGINE', 'pino');
    expect(resolveEmitSink()).toBeInstanceOf(PinoEmitSink);
  });

  it('falls back to ConsoleEmitSink when LOG_EMIT_ENGINE=pino but peer is missing', () => {
    vi.stubEnv('LOG_EMIT_ENGINE', 'pino');
    vi.spyOn(loadPinoModule, 'loadPino').mockReturnValue(undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(resolveEmitSink()).toBeInstanceOf(ConsoleEmitSink);
    expect(warnSpy).toHaveBeenCalledWith(
      '@mu-ts/logger: LOG_EMIT_ENGINE=pino but pino peer is not installed; using console emit.',
    );
  });

  it('warns only once when falling back from pino to console', () => {
    vi.stubEnv('LOG_EMIT_ENGINE', 'pino');
    vi.spyOn(loadPinoModule, 'loadPino').mockReturnValue(undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    resolveEmitSink();
    resolveEmitSink();
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('falls back to ConsoleEmitSink when LOG_EMIT_ENGINE=pino under ALC JSON', () => {
    vi.stubEnv('LOG_EMIT_ENGINE', 'pino');
    vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(resolveEmitSink()).toBeInstanceOf(ConsoleEmitSink);
    expect(warnSpy).toHaveBeenCalledWith(
      '@mu-ts/logger: LOG_EMIT_ENGINE=pino with AWS_LAMBDA_LOG_FORMAT=JSON falls back to console so ALC can nest message as an object.',
    );
  });
});
