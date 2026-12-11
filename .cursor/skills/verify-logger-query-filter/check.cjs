#!/usr/bin/env node
'use strict';

/**
 * Differential soak for SensitiveQueryLoggerFilter.
 * Head must not leak any secret that base already redacts, and must not emit
 * two sentinels separated only by whitespace (one secret, two markers).
 *
 * Usage (repo root, after npm run build on head):
 *   node .cursor/skills/verify-logger-query-filter/check.cjs
 *   BASE_REF=origin/v4-beta node .cursor/skills/verify-logger-query-filter/check.cjs
 *
 * Exit codes:
 *   0 — no new leaks vs base, no duplicate sentinels on head
 *   2 — new leaks or duplicate sentinels found (listed)
 *   1 — harness / load / build error
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = process.env.VERIFY_LOGGER_ROOT || path.resolve(__dirname, '../../..');
const baseRef = process.env.BASE_REF || 'origin/v4-beta';
const marker = 'PLACEHOLDER_SECRET_VALUE';
const redacted = '>>> REDACTED <<<';

function sh(cwd, args, opts = {}) {
  const result = spawnSync(args[0], args.slice(1), {
    cwd,
    encoding: 'utf8',
    ...opts,
  });
  if (result.status !== 0) {
    const err = (result.stderr || result.stdout || '').trim();
    throw new Error(`${args.join(' ')} failed in ${cwd}: ${err || `exit ${result.status}`}`);
  }
  return result.stdout;
}

function loadFilter(libRoot) {
  const filterPath = path.join(libRoot, 'lib', 'filters', 'SensitiveQueryLoggerFilter.js');
  if (!fs.existsSync(filterPath)) {
    throw new Error(`missing ${filterPath}; run npm run build`);
  }
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(path.join(libRoot, 'lib'))) delete require.cache[key];
  }
  const { SensitiveQueryLoggerFilter } = require(filterPath);
  return new SensitiveQueryLoggerFilter();
}

function redact(filter, input) {
  return String(filter.redact({ value: input }));
}

function leaks(output) {
  return output.includes(marker) || /\u0000/.test(output);
}

const duplicateSentinel = /REDACTED <<<\s*>>> REDACTED/;

function buildCases() {
  const prefixes = [
    '',
    'note ',
    'issued ',
    'x ',
    'calling ',
    'failed payload=',
    'https://h.example.test/x?',
    'https://h.example.test/x?ok=1&',
    'https://h.example.test/x#',
  ];
  const names = [
    'password',
    'client_secret',
    'access_token',
    'authorization',
    'token_type',
    'auth',
    'payload',
    'grant',
    'count',
    'api key',
    'private key',
    'account number',
    'security code',
    'passphrase',
  ];
  const spacings = ['=', ' =', '= ', ' = ', '\t=\t'];
  const values = [
    marker,
    `Bearer ${marker}`,
    `Basic ${marker}`,
    `Token ${marker}`,
    `DPoP ${marker}`,
    `${marker}?TAIL`,
    `form=client_secret=${marker}`,
    `https://h.example.test/x?client_secret=${marker}&ok=1`,
    `correct horse ${marker}`,
    'eyJhIjoxfQ==',
    'b?=',
  ];
  const suffixes = [
    '',
    ' ok=1',
    ' username=alice',
    ' now',
    ' y',
    ` private key=${marker}`,
    ` api key=${marker}`,
    ` account number=${marker}`,
    ` security code=${marker}`,
    ` access_token=${marker}`,
    `\npassword=${marker}`,
  ];

  const cases = new Set();

  // Hand cases that burned us on #53
  for (const hand of [
    `calling url=https://x.example.test?client_secret=${marker} now`,
    `hdr authorization=${marker}>>>evil ok=1`,
    `failed payload=form=client_secret=${marker}?TAIL username=alice`,
    `failed payload=client_secret=${marker}?x username=alice`,
    `password =${marker}`,
    `https://h/x?password =${marker}`,
    `a=1&client_secret =${marker}`,
    `login password =${marker}`,
    `password = ${marker}`,
    `hdr authorization = Bearer ${marker} ok=1`,
    `issued token_type = Bearer access_token=${marker}`,
    `issued token_type=Bearer access_token=${marker}`,
    `x auth = Bearer access_token=${marker} y`,
    `x token_type = Bearer password =${marker}`,
    `x note = password = ${marker}`,
    `login password=Bearer ${marker}`,
    `count = 3`,
    `Authorization: Bearer ${marker}`,
    `api key=${marker}`,
    `?api key=${marker}`,
    `private key=${marker}`,
    `account number=${marker}`,
    `security code=${marker}`,
    `failed payload=client_secret =${marker}`,
    `failed payload=api key=${marker}`,
    `user note=password= ${marker}`,
    `failed payload=authorization=Bearer ${marker} username=alice`,
    `failed payload=authorization=Token ${marker} username=alice`,
    `failed payload=passphrase=correct horse ${marker}`,
    `failed payload=client_secret=sekret private key=${marker}`,
    `failed payload=client_secret=sekret api key=${marker}`,
    `failed payload=client_secret=sekret account number=${marker}`,
    `failed payload=client_secret=sekret security code=${marker}`,
    `note url=https://h.example.test/x?password= ${marker}`,
    `a=b c=https://h.example.test?password= ${marker}`,
    `paging nextToken=eyJhIjoxfQ== access_token=${marker}`,
    `x cursor=abc==\npassword=${marker}`,
    `x a=b?= password=${marker}`,
    `x a=b= = password=${marker}`,
    `x a=c==d=  password=${marker}`,
  ]) {
    cases.add(hand);
  }

  for (const prefix of prefixes) {
    for (const name of names) {
      for (const spacing of spacings) {
        for (const value of values) {
          for (const suffix of suffixes) {
            cases.add(`${prefix}${name}${spacing}${value}${suffix}`);
          }
        }
      }
    }
  }

  return [...cases];
}

function prepareBaseLib() {
  const existing = process.env.BASE_LIB_ROOT;
  if (existing) {
    return { libRoot: existing, cleanup: () => {} };
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-ts-logger-base-'));
  sh(root, ['git', 'worktree', 'add', '--detach', work, baseRef]);
  try {
    // Reuse head node_modules via symlink when possible
    const nm = path.join(root, 'node_modules');
    if (fs.existsSync(nm) && !fs.existsSync(path.join(work, 'node_modules'))) {
      fs.symlinkSync(nm, path.join(work, 'node_modules'), 'dir');
    }
    sh(work, ['npm', 'run', 'build'], { env: { ...process.env, npm_config_loglevel: 'error' } });
  } catch (err) {
    spawnSync('git', ['worktree', 'remove', '--force', work], { cwd: root });
    throw err;
  }

  return {
    libRoot: work,
    cleanup: () => {
      spawnSync('git', ['worktree', 'remove', '--force', work], { cwd: root });
    },
  };
}

function main() {
  const cases = buildCases();
  const headFilter = loadFilter(root);
  const base = prepareBaseLib();

  try {
    const baseFilter = loadFilter(base.libRoot);
    const newLeaks = [];
    const duplicates = [];
    const fixed = [];
    let bothLeak = 0;
    let bothSafe = 0;

    for (const input of cases) {
      const headOut = redact(headFilter, input);
      const baseOut = redact(baseFilter, input);
      const headLeaks = leaks(headOut);
      const baseLeaks = leaks(baseOut);

      if (duplicateSentinel.test(headOut)) {
        duplicates.push({ input, headOut });
      }

      if (headLeaks && !baseLeaks) {
        newLeaks.push({ input, headOut, baseOut });
      } else if (!headLeaks && baseLeaks) {
        fixed.push(input);
      } else if (headLeaks && baseLeaks) {
        bothLeak += 1;
      } else {
        bothSafe += 1;
      }
    }

    const summary = {
      baseRef,
      cases: cases.length,
      newLeaks: newLeaks.length,
      duplicateSentinels: duplicates.length,
      fixedVsBase: fixed.length,
      bothLeak,
      bothSafe,
    };
    console.log(JSON.stringify(summary, null, 2));

    for (const [label, rows] of [['NEW LEAKS vs base', newLeaks], ['DUPLICATE SENTINELS on head', duplicates]]) {
      if (rows.length === 0) continue;
      console.error(`\n${label} (first 20):`);
      for (const row of rows.slice(0, 20)) {
        console.error(JSON.stringify(row));
      }
      if (rows.length > 20) {
        console.error(`… and ${rows.length - 20} more`);
      }
    }

    process.exitCode = newLeaks.length > 0 || duplicates.length > 0 ? 2 : 0;
  } finally {
    base.cleanup();
  }
}

try {
  main();
} catch (err) {
  console.error(String(err && err.stack ? err.stack : err));
  process.exitCode = 1;
}
