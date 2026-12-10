'use strict';

/**
 * Host-style caller for the null-constructor logging tests.
 * Queues other work, then logs parsed JSON with no catch around the log call.
 * mode "sync" calls the logger directly. Any other mode uses an async handler,
 * so a throw becomes a rejected promise with no rejection handler.
 */
const { LoggerService } = require('../../src/index.ts');

const logger = LoggerService.named('request-handler');
const rawBody = '{"constructor":null,"requestId":"r-1"}';
const mode = process.argv[2] || 'async';

setTimeout(() => {
  process.stdout.write('other-finished\n');
}, 50);

if (mode === 'sync') {
  const parsed = JSON.parse(rawBody);
  logger.info('request body', parsed);
  process.stdout.write('logged\n');
} else {
  async function handle(body) {
    const parsed = JSON.parse(body);
    logger.info('request body', parsed);
    process.stdout.write('logged\n');
    return 'handled';
  }

  handle(rawBody);
}
