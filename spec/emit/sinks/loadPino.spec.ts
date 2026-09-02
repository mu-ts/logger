import { describe, expect, it } from 'vitest';

import { PinoEmitSink } from '../../../src/emit/sinks/PinoEmitSink';
import { loadPino } from '../../../src/emit/sinks/loadPino';

describe('emit/sinks/loadPino', () => {
  it('loads the installed pino peer', () => {
    const pino = loadPino();
    expect(pino).toBeDefined();
    expect(typeof pino?.destination).toBe('function');
  });

  it('creates a default PinoEmitSink when the peer is present', () => {
    const sink = new PinoEmitSink();
    expect(sink).toBeInstanceOf(PinoEmitSink);
    expect(() => sink.write('info', { line: '{"msg":"ok"}', value: { msg: 'ok' } })).not.toThrow();
  });
});
