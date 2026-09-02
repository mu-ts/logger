import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConsoleEmitSink } from '../../../src/emit/sinks/ConsoleEmitSink';
import type { SerializedEmit } from '../../../src/emit/EmitSink';

function emitFromLine(line: string): SerializedEmit {
  return { line, value: JSON.parse(line) as unknown };
}

describe('emit/sinks/ConsoleEmitSink', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('maps trace and debug to console.debug with the string line by default', () => {
    const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('trace', emitFromLine('{"level":"trace"}'));
    sink.write('debug', emitFromLine('{"level":"debug"}'));
    expect(debugSpy).toHaveBeenCalledTimes(2);
    expect(debugSpy).toHaveBeenCalledWith('{"level":"trace"}');
  });

  it('maps info to console.log with the string line by default', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('info', emitFromLine('{"level":"info"}'));
    expect(logSpy).toHaveBeenCalledWith('{"level":"info"}');
  });

  it('maps warn to console.warn', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('warn', emitFromLine('{"level":"warn"}'));
    expect(warnSpy).toHaveBeenCalledWith('{"level":"warn"}');
  });

  it('maps error and fatal to console.error', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    sink.write('error', emitFromLine('{"level":"error"}'));
    sink.write('fatal', emitFromLine('{"level":"fatal"}'));
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });

  it('passes one object arg under AWS_LAMBDA_LOG_FORMAT=JSON', () => {
    vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    const payload = emitFromLine('{"fmt":"muts-v4","level":"info","msg":"ok"}');
    sink.write('info', payload);
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy.mock.calls[0]).toHaveLength(1);
    expect(logSpy.mock.calls[0][0]).toEqual(payload.value);
    expect(typeof logSpy.mock.calls[0][0]).toBe('object');
  });

  it('keeps the string path when LOG_ALC_OBJECT=0', () => {
    vi.stubEnv('AWS_LAMBDA_LOG_FORMAT', 'JSON');
    vi.stubEnv('LOG_ALC_OBJECT', '0');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const sink = new ConsoleEmitSink();
    const payload = emitFromLine('{"fmt":"muts-v4","level":"info"}');
    sink.write('info', payload);
    expect(logSpy).toHaveBeenCalledWith(payload.line);
  });
});
