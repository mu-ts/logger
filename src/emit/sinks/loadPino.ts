import { createRequire } from 'node:module';

const requirePeer = createRequire(__filename);

export interface PinoDestination {
  write(line: string): void;
}

export interface PinoModule {
  destination(options: { sync: boolean; dest: number }): PinoDestination;
}

/**
 * Load optional pino peer. Returns undefined when the peer is not installed.
 */
export function loadPino(): PinoModule | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment -- optional peer
    const pino: PinoModule = requirePeer('pino');
    if (typeof pino?.destination !== 'function') {
      return undefined;
    }
    return pino;
  } catch {
    return undefined;
  }
}
