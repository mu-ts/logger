'use strict';

const { installCapture, loadLib, finish } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
const cap = installCapture();
const { LoggerService } = loadLib();

const logger = LoggerService.named({ name: 'VerifyGate', level: 'warn' });
logger.info('should-not-appear');
logger.warn('should-appear');
cap.restore();

const texts = cap.lines.map((l) => l.text).join('\n');
const ok = !texts.includes('should-not-appear') && texts.includes('should-appear');

finish({
  ok,
  case: 'level-gate',
  lines: cap.lines,
  expect: 'warn emits; info suppressed at level warn',
  observed: texts.slice(0, 500),
});
