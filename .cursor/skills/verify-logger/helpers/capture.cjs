#!/usr/bin/env node
'use strict';

/** Capture console.* writes for a drive case. */

function installCapture() {
  const lines = [];
  const levels = ['log', 'info', 'debug', 'warn', 'error'];
  const originals = {};
  for (const level of levels) {
    originals[level] = console[level].bind(console);
    console[level] = (...args) => {
      lines.push({
        stream: level,
        text: args.map((a) => (typeof a === 'string' ? a : String(a))).join(' '),
      });
    };
  }
  return {
    lines,
    restore() {
      for (const level of levels) console[level] = originals[level];
    },
  };
}

function loadLib() {
  const path = require('path');
  const root = process.env.VERIFY_LOGGER_ROOT || path.resolve(__dirname, '../../../..');
  return require(path.join(root, 'lib'));
}

function finish(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
  process.exit(payload.ok ? 0 : 1);
}

module.exports = { installCapture, loadLib, finish };
