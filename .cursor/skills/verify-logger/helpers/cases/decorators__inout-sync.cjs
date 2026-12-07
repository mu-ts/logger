'use strict';

const { installCapture, loadLib, finish } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
process.env.LOG_LEVEL = 'debug';

const cap = installCapture();
const { LoggerService, inOut } = loadLib();

class Probe {
  doSync(value) {
    return `ok:${value}`;
  }
}

const descriptor = Object.getOwnPropertyDescriptor(Probe.prototype, 'doSync');
inOut({ atLevel: 'debug' })(Probe.prototype, 'doSync', descriptor);
Object.defineProperty(Probe.prototype, 'doSync', descriptor);

const probe = new Probe();
const returned = probe.doSync('verify-inout');
cap.restore();

const texts = cap.lines.map((l) => l.text).join('\n');
const ok =
  returned === 'ok:verify-inout' &&
  texts.includes('inOut -->') &&
  texts.includes('inOut <--') &&
  texts.includes('doSync()') &&
  texts.includes('Probe.inOut');

finish({
  ok,
  case: 'inout-sync',
  returned,
  lines: cap.lines,
  expect:
    'sync @inOut emits enter/exit debug JSON for doSync() (v4 logs argCount, not arg values; may warn deprecated)',
  observed: texts.slice(0, 1200),
});
