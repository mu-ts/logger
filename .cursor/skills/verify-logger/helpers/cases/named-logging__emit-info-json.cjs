'use strict';

const { installCapture, loadLib, finish } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
const cap = installCapture();
const { LoggerService } = loadLib();

LoggerService.setLevel('info');
const logger = LoggerService.named({ name: 'VerifyNamed', level: 'info' });
logger.info('hello-verify', 'emitInfo()', { probe: true, run: 'named-logging' });
cap.restore();

const joined = cap.lines.map((l) => l.text).join('\n');
let parsed = null;
try {
  parsed = JSON.parse(cap.lines[0].text);
} catch (_) {
  /* leave null */
}

const ok =
  cap.lines.length >= 1 &&
  parsed &&
  parsed.name === 'VerifyNamed' &&
  parsed.msg === 'hello-verify' &&
  parsed.func === 'emitInfo()' &&
  parsed.data &&
  parsed.data.probe === true &&
  parsed.level === 'info';

finish({
  ok,
  case: 'emit-info-json',
  lines: cap.lines,
  parsed,
  expect: 'JSON info statement with name VerifyNamed, msg hello-verify, func emitInfo()',
  observed: joined.slice(0, 500),
});
