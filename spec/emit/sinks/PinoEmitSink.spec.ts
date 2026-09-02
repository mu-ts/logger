import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreditCardLoggerFilter, LoggerService } from '../../../src';
import { ConsoleLogger } from '../../../src/console/ConsoleLogger';
import { resetEmitStateForTests } from '../../../src/emit/format';
import type { SerializedEmit } from '../../../src/emit/EmitSink';
import { ConsoleEmitSink } from '../../../src/emit/sinks/ConsoleEmitSink';
import * as loadPinoModule from '../../../src/emit/sinks/loadPino';
import { PinoEmitSink } from '../../../src/emit/sinks/PinoEmitSink';
import { MUTS_LOG_FORMAT } from '../../../src/packageMeta';

function emitFromLine(line: string): SerializedEmit {
  return { line, value: JSON.parse(line) as unknown };
}

describe('emit/sinks/PinoEmitSink', () => {
  afterEach(() => {
    resetEmitStateForTests();
    LoggerService.resetFiltersForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('writes line plus newline to the destination', () => {
    const write = vi.fn();
    const sink = new PinoEmitSink({ write });
    sink.write('info', emitFromLine('{"msg":"hello"}'));
    expect(write).toHaveBeenCalledWith('{"msg":"hello"}\n');
  });

  it('throws when pino peer is not installed', () => {
    vi.spyOn(loadPinoModule, 'loadPino').mockReturnValue(undefined);
    expect(() => new PinoEmitSink()).toThrow('Pino peer is not installed.');
  });

  it('emits the same serialized line as ConsoleEmitSink for the same log call', () => {
    const consoleLines: string[] = [];
    const pinoLines: string[] = [];

    vi.spyOn(console, 'log').mockImplementation((line: unknown) => {
      consoleLines.push(typeof line === 'string' ? line : JSON.stringify(line));
    });

    const consoleSink = new ConsoleEmitSink();
    const pinoSink = new PinoEmitSink({
      write: (line: string) => {
        pinoLines.push(line.endsWith('\n') ? line.slice(0, -1) : line);
      },
    });

    const config = { name: 'ParityService', level: 'info' as const };
    const filters = [new CreditCardLoggerFilter()];
    const mockFactory = { newLogger: vi.fn() };

    const consoleLogger = new ConsoleLogger(config, mockFactory, filters, consoleSink);
    const pinoLogger = new ConsoleLogger(config, mockFactory, filters, pinoSink);

    const payload = { cardNumber: '4111111111111111', avid: 'av_1' };
    consoleLogger.info('settle()', 'provider accepted', payload);
    pinoLogger.info('settle()', 'provider accepted', payload);

    expect(pinoLines).toHaveLength(1);
    expect(consoleLines.length).toBeGreaterThanOrEqual(1);

    const pinoPayload = JSON.parse(pinoLines[0]) as Record<string, unknown>;
    const consolePayload = JSON.parse(consoleLines[consoleLines.length - 1]) as Record<string, unknown>;
    delete pinoPayload.at;
    delete consolePayload.at;
    expect(pinoPayload).toEqual(consolePayload);

    expect(pinoLines[0]).toContain(MUTS_LOG_FORMAT);
    expect(pinoLines[0]).toContain('>>> REDACTED <<<');
    expect(pinoLines[0]).not.toContain('4111111111111111');
  });
});
