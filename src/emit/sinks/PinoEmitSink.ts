import type { LogLevelString } from '../../interfaces/LogLevelString';
import type { EmitSink } from '../EmitSink';
import { loadPino, type PinoDestination } from './loadPino';

/**
 * Writes pre-serialized lines via pino.destination (sync stdout).
 * Does not call pino.info() or pass objects to Pino serializers.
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

  public write(_level: LogLevelString, line: string): void {
    this.destination.write(`${line}\n`);
  }
}
