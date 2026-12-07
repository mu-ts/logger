'use strict';

const { installCapture, loadLib, finish } = require('../capture.cjs');

process.env.LOG_LEVEL = 'info;envnamed debug;!forced warn';

const cap = installCapture();
const { LoggerService } = loadLib();

const fromEnv = LoggerService.named('envnamed');
const forced = LoggerService.named({ name: 'forced', level: 'trace' });
const plain = LoggerService.named('plain');

const levels = {
  envnamed: fromEnv.getLevel(),
  forced: forced.getLevel(),
  plain: plain.getLevel(),
  defaultService: LoggerService.getLevel(),
};

forced.trace('forced-trace-should-not');
forced.warn('forced-warn-should');
fromEnv.debug('envnamed-debug-should');
plain.info('plain-info-should');
plain.debug('plain-debug-should-not');

cap.restore();
const texts = cap.lines.map((l) => l.text).join('\n');

const ok =
  levels.envnamed === 'debug' &&
  levels.forced === 'warn' &&
  levels.plain === 'info' &&
  levels.defaultService === 'info' &&
  !texts.includes('forced-trace-should-not') &&
  texts.includes('forced-warn-should') &&
  texts.includes('envnamed-debug-should') &&
  texts.includes('plain-info-should') &&
  !texts.includes('plain-debug-should-not');

finish({
  ok,
  case: 'named-and-bang-override',
  levels,
  lines: cap.lines,
  expect:
    'LOG_LEVEL info;envnamed debug;!forced warn → envnamed=debug, forced overrides hardcode to warn, plain=info; emissions match',
  observed: { levels, sample: texts.slice(0, 800) },
});
