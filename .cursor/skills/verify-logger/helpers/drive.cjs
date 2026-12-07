#!/usr/bin/env node
'use strict';

/**
 * Spawns an isolated child for each case so LoggerService static cache and
 * LOG_LEVEL parse stay per-case. Writes evidence under VERIFY_LOGGER_EVIDENCE.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = process.env.VERIFY_LOGGER_ROOT || path.resolve(__dirname, '../../../..');
const evidenceRoot =
  process.env.VERIFY_LOGGER_EVIDENCE ||
  path.join(root, '.cursor/skills/verify-logger/artifacts', `adhoc-${process.pid}`);

const args = process.argv.slice(2);
let feature = '';
let caseId = '';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--feature') feature = args[++i] || '';
  else if (args[i] === '--case') caseId = args[++i] || '';
}

const defaults = {
  'named-logging': 'emit-info-json',
  'log-level-env': 'named-and-bang-override',
  'filters-redaction': 'data-field-redaction',
  decorators: 'inout-sync',
  'adornments-and-timing': 'adornment-on-statement',
};

if (!feature || !defaults[feature]) {
  process.stderr.write(
    `Unknown or missing --feature. Expected one of: ${Object.keys(defaults).join(', ')}\n`,
  );
  process.exit(2);
}
if (!caseId) caseId = defaults[feature];

const caseScript = path.join(__dirname, 'cases', `${feature}__${caseId}.cjs`);
if (!fs.existsSync(caseScript)) {
  process.stderr.write(`No case script at ${caseScript}\n`);
  process.exit(2);
}

fs.mkdirSync(path.join(evidenceRoot, feature), { recursive: true });

let commit = 'unknown';
try {
  commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();
} catch (_) {
  /* ignore */
}

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const meta = {
  runId: process.env.VERIFY_LOGGER_RUN_ID || null,
  commit,
  package: pkg.name,
  version: pkg.version,
  feature,
  case: caseId,
  startedAt: new Date().toISOString(),
};

const child = spawnSync(process.execPath, [caseScript], {
  cwd: root,
  env: {
    ...process.env,
    VERIFY_LOGGER_ROOT: root,
    VERIFY_LOGGER_CASE: caseId,
    VERIFY_LOGGER_FEATURE: feature,
  },
  encoding: 'utf8',
});

const stdoutPath = path.join(evidenceRoot, feature, `${caseId}.stdout.txt`);
const stderrPath = path.join(evidenceRoot, feature, `${caseId}.stderr.txt`);
const resultPath = path.join(evidenceRoot, feature, `${caseId}.result.json`);
const metaPath = path.join(evidenceRoot, 'meta.json');
const commandsPath = path.join(evidenceRoot, 'commands.log');

fs.writeFileSync(stdoutPath, child.stdout || '');
fs.writeFileSync(stderrPath, child.stderr || '');

let result;
try {
  result = JSON.parse((child.stdout || '').trim().split('\n').filter(Boolean).pop() || '{}');
} catch (err) {
  result = {
    ok: false,
    error: `failed to parse case stdout as JSON: ${err.message}`,
    rawStdout: child.stdout,
  };
}

result.exitCode = child.status;
result.signal = child.signal;
meta.finishedAt = new Date().toISOString();
meta.ok = Boolean(result.ok) && child.status === 0;

fs.writeFileSync(resultPath, `${JSON.stringify(result, null, 2)}\n`);
fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
fs.appendFileSync(
  commandsPath,
  `${new Date().toISOString()} node ${caseScript} exit=${child.status}\n`,
);

process.stdout.write(`${JSON.stringify({ meta, resultPath, stdoutPath, stderrPath }, null, 2)}\n`);
process.exit(meta.ok ? 0 : 1);
