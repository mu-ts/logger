import { randomBytes } from 'node:crypto';

/**
 * Uniform float in [0, 1) from crypto.randomBytes.
 */
export function randomUnitFloat(): number {
  const bytes: Buffer = randomBytes(4);
  return bytes.readUInt32BE(0) / 0x1_0000_0000;
}
