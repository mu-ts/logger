'use strict';

const { installCapture, loadLib, finish } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
const cap = installCapture();
const { LoggerService } = loadLib();

const logger = LoggerService.named({
  name: `VerifyAdorn-${process.pid}`,
  level: 'info',
  adornments: { service: 'verify-logger', region: 'local' },
});

logger.info('adorn-check');
logger.start('tick');
logger.stop('tick');
cap.restore();

let parsed = null;
try {
  parsed = JSON.parse(cap.lines.find((l) => l.text.includes('adorn-check')).text);
} catch (_) {
  /* ignore */
}

const timingLine = cap.lines.find(
  (l) => l.text.includes('tick') && (l.text.includes('VerifyAdorn') || l.stream === 'log'),
);

const ok =
  parsed &&
  parsed.service === 'verify-logger' &&
  parsed.region === 'local' &&
  parsed.msg === 'adorn-check' &&
  Boolean(timingLine);

finish({
  ok,
  case: 'adornment-on-statement',
  parsed,
  timingLine: timingLine || null,
  lines: cap.lines,
  expect: 'info JSON includes adornments service/region; start/stop emit console.time line for tick',
  observed: {
    adornments: parsed ? { service: parsed.service, region: parsed.region } : null,
    timing: timingLine ? timingLine.text : null,
  },
});
