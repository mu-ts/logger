import { describe, expect, it, vi } from 'vitest';

import { ConsoleEmitSink } from '../../../src/emit/sinks/ConsoleEmitSink';

describe('emit/sinks/ConsoleEmitSink', () => {
  it('maps trace and debug to console.debug', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('trace', '{"level":"trace"}');
    sink.write('debug', '{"level":"debug"}');
    expect(debugSpy).toHaveBeenCalledTimes(2);
  });

  it('maps info to console.log', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('info', '{"level":"info"}');
    expect(logSpy).toHaveBeenCalledWith('{"level":"info"}');
  });

  it('maps warn to console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('warn', '{"level":"warn"}');
    expect(warnSpy).toHaveBeenCalledWith('{"level":"warn"}');
  });

  it('maps error and fatal to console.error', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('error', '{"level":"error"}');
    sink.write('fatal', '{"level":"fatal"}');
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });
});
