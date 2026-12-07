'use strict';

const { installCapture, loadLib, finish, firstStatement } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
const cap = installCapture();
const { LoggerService } = loadLib();

LoggerService.setLevel('info');
const logger = LoggerService.named({ name: 'VerifyNamed', level: 'info' });
logger.info('hello-verify', 'emitInfo()', { probe: true, run: 'named-logging' });
cap.restore();

const parsed = firstStatement(cap.lines);
const joined = cap.lines.map((l) => l.text).join('\n');

const ok =
  Boolean(parsed) &&
  parsed.name === 'VerifyNamed' &&
  parsed.msg === 'hello-verify' &&
  parsed.func === 'emitInfo()' &&
  parsed.data &&
  parsed.data.probe === true &&
  parsed.level === 'info' &&
  parsed.fmt === 'muts-v4';

finish({
  ok,
  case: 'emit-info-json',
  lines: cap.lines,
  parsed,
  expect:
    'JSON info statement with name VerifyNamed, msg hello-verify, func emitInfo(), fmt muts-v4',
  observed: joined.slice(0, 500),
});
