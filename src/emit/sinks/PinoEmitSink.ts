import type { LogLevelString } from '../../interfaces/LogLevelString';
import type { EmitSink, SerializedEmit } from '../EmitSink';
import { loadPino, type PinoDestination } from './loadPino';

/**
 * Writes pre-serialized lines via pino.destination (sync stdout).
 * Does not call pino.info() or pass objects to Pino serializers.
 * Always writes `emit.line` (ALC nested message is console-only).
 */
export class PinoEmitSink implements EmitSink {
  private readonly destination: PinoDestination;

  constructor(destination?: PinoDestination) {
    if (destination) {
      this.destination = destination;
      return;
    }
    const pino = loadPino();
    if (!pino) {
      throw new Error('Pino peer is not installed.');
    }
    this.destination = pino.destination({ sync: true, dest: 1 });
  }

  public write(_level: LogLevelString, emit: SerializedEmit): void {
    this.destination.write(`${emit.line}\n`);
  }
}
