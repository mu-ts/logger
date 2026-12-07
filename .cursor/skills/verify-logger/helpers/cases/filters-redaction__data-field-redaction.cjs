'use strict';

const { installCapture, loadLib, finish } = require('../capture.cjs');

delete process.env.LOG_LEVEL;
const cap = installCapture();
const { LoggerService, CreditCardLoggerFilter, SensitiveNameLoggerFilter } = loadLib();

// Pass filters into named() on a fresh process/cache so this logger receives them.
const filters = [new CreditCardLoggerFilter(), new SensitiveNameLoggerFilter()];
const logger = LoggerService.named(
  { name: `VerifyFilters-${process.pid}`, level: 'info' },
  filters,
);

const pan = '4111111111111111';
const secret = 'super-secret-password-xyz';
logger.info('filter-data-path', {
  note: 'visible',
  card: pan,
  password: secret,
  panValue: pan,
});

cap.restore();
const texts = cap.lines.map((l) => l.text).join('\n');
const hasRedacted = texts.includes('>>> REDACTED <<<');
const leakedPassword = texts.includes(secret);
const leakedPanInData = (() => {
  try {
    const stmt = JSON.parse(cap.lines[0].text);
    const data = stmt.data || {};
    return data.card === pan || data.password === secret || data.panValue === pan;
  } catch (_) {
    return true;
  }
})();

const ok = hasRedacted && !leakedPassword && !leakedPanInData && texts.includes('visible');

finish({
  ok,
  case: 'data-field-redaction',
  lines: cap.lines,
  expect:
    'data.card, data.password, and data.panValue redacted in console JSON; note remains visible',
  observed: {
    hasRedacted,
    leakedPassword,
    leakedPanInData,
    sample: texts.slice(0, 800),
  },
});
