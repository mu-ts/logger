#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

function realpathOrResolve(candidate) {
  try {
    return fs.realpathSync(candidate);
  } catch (_) {
    return path.resolve(candidate);
  }
}

const rootLogical = process.env.VERIFY_LOGGER_ROOT || path.resolve(__dirname, '../../../..');
const root = realpathOrResolve(rootLogical);
const pkgPath = path.join(root, 'package.json');
const libPath = path.join(root, 'lib', 'index.js');

const report = {
  ok: true,
  root,
  rootLogical,
  checks: [],
};

function check(name, pass, detail) {
  report.checks.push({ name, pass, detail });
  if (!pass) report.ok = false;
}

check('package.json', fs.existsSync(pkgPath), pkgPath);
let pkg = null;
if (fs.existsSync(pkgPath)) {
  pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  check('package name', pkg.name === '@mu-ts/logger', pkg.name);
  check('package version', typeof pkg.version === 'string', pkg.version);
  check(
    'package engines.node (^24 || >=26)',
    typeof (pkg.engines && pkg.engines.node) === 'string'
      && (pkg.engines.node.includes('24') || pkg.engines.node.includes('26')),
    pkg.engines && pkg.engines.node,
  );
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
check(
  'node runtime (^24 || >=26)',
  nodeMajor === 24 || nodeMajor >= 26,
  process.versions.node,
);

check('lib/index.js present', fs.existsSync(libPath), libPath);

let loadError = null;
let exportsKeys = [];
if (fs.existsSync(libPath)) {
  try {
    const mod = require(libPath);
    exportsKeys = Object.keys(mod).sort();
    check(
      'lib exports LoggerService',
      typeof mod.LoggerService === 'function' || typeof mod.LoggerService === 'object',
      typeof mod.LoggerService,
    );
    check(
      'lib exports MUTS',
      typeof mod.MUTS === 'function' || typeof mod.MUTS === 'object',
      typeof mod.MUTS,
    );
    const resolvedLib = realpathOrResolve(require.resolve(libPath));
    const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    check(
      'lib resolves under VERIFY_LOGGER_ROOT',
      resolvedLib === root || resolvedLib.startsWith(rootPrefix),
      { resolvedLib, root },
    );
  } catch (err) {
    loadError = err;
    check('lib loadable', false, String(err && err.message ? err.message : err));
  }
}

report.exports = exportsKeys;
report.loadError = loadError ? String(loadError.message || loadError) : null;

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(report.ok ? 0 : 1);
