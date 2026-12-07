#!/usr/bin/env node
'use strict';

/**
 * Bounded exhaustive check (v4 emit engine): with CreditCardLoggerFilter and
 * SensitiveNameLoggerFilter attached to ConsoleLogger, seeded secret
 * substrings must not appear in any console.* payload produced by log().
 *
 * Exit codes:
 *   0 — property holds for every case in the bound
 *   2 — property broken (findings listed); still a successful harness run
 *   1 — harness / load error
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

if (process.env.LOG_BOOT === undefined) process.env.LOG_BOOT = '0';
if (process.env.LOG_PRETTY === undefined) process.env.LOG_PRETTY = '1';

const root = process.env.VERIFY_LOGGER_ROOT || path.resolve(__dirname, '../../..');
const libPath = path.join(root, 'lib', 'index.js');
const consoleLoggerPath = path.join(root, 'lib', 'console', 'ConsoleLogger.js');
const factoryPath = path.join(root, 'lib', 'console', 'ConsoleLoggerFactory.js');

const PAN = '4111111111111111';
const PASSWORD = 'super-secret-password-xyz';
const REDACTED = '>>> REDACTED <<<';

function payloadText(arg) {
  if (typeof arg === 'string') return arg;
  if (arg !== null && typeof arg === 'object') {
    try {
      return JSON.stringify(arg);
    } catch (_) {
      return String(arg);
    }
  }
  return String(arg);
}

function load() {
  if (!fs.existsSync(libPath)) {
    throw new Error(`missing build at ${libPath}; run npm run build`);
  }
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(path.join(root, 'lib'))) delete require.cache[key];
  }
  const index = require(libPath);
  const { ConsoleLogger } = require(consoleLoggerPath);
  const { ConsoleLoggerFactory } = require(factoryPath);
  return { index, ConsoleLogger, ConsoleLoggerFactory };
}

function captureDuring(fn) {
  const lines = [];
  const levels = ['log', 'info', 'debug', 'warn', 'error'];
  const originals = {};
  for (const level of levels) {
    originals[level] = console[level].bind(console);
    console[level] = (...args) => {
      lines.push(args.map(payloadText).join(' '));
    };
  }
  try {
    fn();
  } finally {
    for (const level of levels) console[level] = originals[level];
  }
  return lines;
}

function runCases() {
  const { index, ConsoleLogger, ConsoleLoggerFactory } = load();
  const { CreditCardLoggerFilter, SensitiveNameLoggerFilter } = index;
  const factory = new ConsoleLoggerFactory();
  const filters = [new CreditCardLoggerFilter(), new SensitiveNameLoggerFilter()];
  const logger = new ConsoleLogger({ name: 'FormalProbe', level: 'info' }, factory, filters);

  const cases = [
    {
      id: 'data.password',
      secret: PASSWORD,
      run: () => logger.info('data-password', { password: PASSWORD, note: 'ok' }),
    },
    {
      id: 'data.card-name',
      secret: PAN,
      run: () => logger.info('data-card-name', { card: PAN }),
    },
    {
      id: 'data.pan-value-safe-key',
      secret: PAN,
      run: () => logger.info('data-pan-value', { reference: PAN }),
    },
    {
      id: 'data.nested-password',
      secret: PASSWORD,
      run: () => logger.info('nested', { outer: { password: PASSWORD } }),
    },
    {
      id: 'msg-string-pan',
      secret: PAN,
      run: () => logger.info(`payment pan ${PAN}`),
    },
    {
      id: 'msg-string-password',
      secret: PASSWORD,
      run: () => logger.info(`user password ${PASSWORD}`),
    },
    {
      id: 'error-message-pan',
      secret: PAN,
      run: () => logger.info(new Error(`boom ${PAN}`)),
    },
  ];

  const results = [];
  for (const c of cases) {
    const lines = captureDuring(c.run);
    const joined = lines.join('\n');
    const leaked = joined.includes(c.secret);
    results.push({
      id: c.id,
      secretKind: c.secret === PAN ? 'pan' : 'password',
      leaked,
      sawRedacted: joined.includes(REDACTED),
      sample: joined.slice(0, 400),
    });
  }
  return results;
}

function coverageRecord(commit) {
  return {
    property:
      'SafeFilteredEmission: with CreditCardLoggerFilter and SensitiveNameLoggerFilter on ConsoleLogger, seeded PAN/password substrings must not appear in any console payload from logger.info/log.',
    harm: 'Unredacted secrets or PANs in logs are a PCI and credential-leak risk for every consumer that trusts these filters.',
    tool: 'Node bounded exhaustive harness against the real built ConsoleLogger (TypeScript has no cheap code-level verifier for this I/O property).',
    whyTool:
      'The question is whether the real emission path redacts; a hand model of redact() alone would miss msg/err routing bugs. Exhaustive placements in a finite bound are cheap and faithful.',
    coveredFiles: [
      'src/console/ConsoleLogger.ts (log → buildStatement/serializeStatement → sink)',
      'src/emit/statement.ts',
      'src/emit/pipeline.ts (sealLogStatement)',
      'src/emit/redact.ts (redactDeep)',
      'src/emit/sinks/ConsoleEmitSink.ts',
      'src/filters/CreditCardLoggerFilter.ts',
      'src/filters/SensitiveNameLoggerFilter.ts',
      'src/console/ConsoleLoggerFactory.ts',
    ],
    coveredFunctions: [
      'ConsoleLogger.log',
      'buildStatement',
      'sealLogStatement',
      'redactDeep',
      'serializeStatement',
      'ConsoleEmitSink.write',
      'CreditCardLoggerFilter.redact',
      'SensitiveNameLoggerFilter.redact',
    ],
    bounds: {
      levels: ['info logger only'],
      env: ['LOG_BOOT=0', 'LOG_PRETTY=1', 'no AWS_LAMBDA_LOG_FORMAT'],
      secrets: [PAN, PASSWORD],
      placements: [
        'data.password',
        'data.card',
        'data.safeKey with PAN value',
        'nested data.password',
        'msg string with PAN',
        'msg string with password',
        'Error.message with PAN',
      ],
      notCovered: [
        'Other console methods at other levels (same seal path)',
        'Custom LoggerFilter implementations',
        'LoggerService org-filter merge / cache reuse',
        'ALC object emit (AWS_LAMBDA_LOG_FORMAT=json)',
        'Adornment fields containing secrets',
      ],
    },
    syncCommit: commit,
    command: 'node .cursor/skills/verify-logger-filter-emission/check.cjs',
  };
}

function findingPlain(f) {
  if (f.id.startsWith('msg-')) {
    return `Consumer logged a ${f.secretKind} in the message string. After buildStatement + sealLogStatement/redactDeep, the console payload still contains the raw secret.`;
  }
  if (f.id.startsWith('error-')) {
    return `Consumer logged an Error whose message contains a ${f.secretKind}. After sealLogStatement/redactDeep, the console payload still contains the raw secret.`;
  }
  return `Secret leaked for case ${f.id} after the v4 emit/redact pipeline.`;
}

function main() {
  let commit = 'unknown';
  try {
    commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
  } catch (_) {
    /* ignore */
  }

  let results;
  try {
    results = runCases();
  } catch (err) {
    process.stderr.write(`${err && err.stack ? err.stack : err}\n`);
    process.exit(1);
  }

  const findings = results.filter((r) => r.leaked);
  const report = {
    ok: findings.length === 0,
    findings: findings.map((f) => ({
      case: f.id,
      plain: findingPlain(f),
      sample: f.sample,
    })),
    results,
    coverage: coverageRecord(commit),
  };

  const outDir = process.env.VERIFY_FORMAL_OUT;
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  }

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (findings.length) process.exit(2);
  process.exit(0);
}

main();
