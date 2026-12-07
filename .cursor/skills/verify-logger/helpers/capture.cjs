#!/usr/bin/env node
'use strict';

/** Capture console.* writes for a drive case (v4 emit path). */

function installCapture() {
  if (process.env.LOG_BOOT === undefined) process.env.LOG_BOOT = '0';
  if (process.env.LOG_PRETTY === undefined) process.env.LOG_PRETTY = '1';

  const lines = [];
  const levels = ['log', 'info', 'debug', 'warn', 'error'];
  const originals = {};
  for (const level of levels) {
    originals[level] = console[level].bind(console);
    console[level] = (...args) => {
      lines.push({
        stream: level,
        text: args
          .map((a) => {
            if (typeof a === 'string') return a;
            if (a !== null && typeof a === 'object') {
              try {
                return JSON.stringify(a);
              } catch (_) {
                return String(a);
              }
            }
            return String(a);
          })
          .join(' '),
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

/** Prefer the first captured line that parses as a muts log statement. */
function firstStatement(lines) {
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line.text);
      if (parsed && typeof parsed === 'object' && (parsed.name || parsed.fmt || parsed.msg)) {
        return parsed;
      }
    } catch (_) {
      /* keep scanning */
    }
  }
  return null;
}

module.exports = { installCapture, loadLib, finish, firstStatement };
