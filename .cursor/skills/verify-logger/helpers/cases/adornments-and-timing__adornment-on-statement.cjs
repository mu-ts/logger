'use strict';

const { installCapture, loadLib, finish, firstStatement } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
const cap = installCapture();
const { LoggerService } = loadLib();

const logger = LoggerService.named({
  name: `VerifyAdorn-${process.pid}`,
  level: 'info',
  // `service` is reserved on v4 and will not apply; use non-reserved keys.
  adornments: { squad: 'verify-logger', region: 'local', service: 'must-not-apply' },
});

logger.info('adorn-check');
logger.start('tick');
logger.stop('tick');
cap.restore();

const parsed = firstStatement(cap.lines);
const timingLine = cap.lines.find(
  (l) => l.text.includes('tick') && (l.text.includes('VerifyAdorn') || l.stream === 'log'),
);

const ok =
  parsed &&
  parsed.squad === 'verify-logger' &&
  parsed.region === 'local' &&
  parsed.service === undefined &&
  parsed.msg === 'adorn-check' &&
  Boolean(timingLine);

finish({
  ok,
  case: 'adornment-on-statement',
  parsed,
  timingLine: timingLine || null,
  lines: cap.lines,
  expect:
    'info JSON includes adornments squad/region; reserved service omitted; start/stop emit console.time line for tick',
  observed: {
    adornments: parsed
      ? { squad: parsed.squad, region: parsed.region, service: parsed.service }
      : null,
    timing: timingLine ? timingLine.text : null,
  },
});
