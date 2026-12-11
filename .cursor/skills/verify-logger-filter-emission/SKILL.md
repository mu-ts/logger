---
name: verify-logger-filter-emission
description: >-
  Formally check SafeFilteredEmission for @mu-ts/logger v4: with built-in
  credit-card and sensitive-name filters on ConsoleLogger, seeded secrets must
  not appear in console output after sealLogStatement/redactDeep. Use when
  changing emit/redact, ConsoleLogger, or filters.
---

# Verify logger filter emission

## Property

**SafeFilteredEmission** — When `CreditCardLoggerFilter` and
`SensitiveNameLoggerFilter` are attached to a `ConsoleLogger`, a seeded PAN or
password substring placed in a log argument must not appear in any string written
to `console.log` / `console.warn` / `console.error` / `console.debug` for that
call.

**Harm if broken** — Consumers that trust these filters still leak PCI-sensitive
card numbers or credentials into log sinks.

## When to run

Run this skill when a change touches any of:

- `src/console/ConsoleLogger.ts`
- `src/emit/statement.ts`
- `src/emit/pipeline.ts`
- `src/emit/redact.ts`
- `src/emit/sinks/ConsoleEmitSink.ts`
- `src/filters/CreditCardLoggerFilter.ts`
- `src/filters/SensitiveNameLoggerFilter.ts`
- `src/console/ConsoleLoggerFactory.ts`

For `SensitiveQueryLoggerFilter` / `sensitiveNames` changes, use
`verify-logger-query-filter` instead (base differential soak).

If the change is outside those files and does not alter emission or redaction,
say so and skip.

## Tool and why

Node bounded exhaustive harness on the **real built** `ConsoleLogger`
(`.cursor/skills/verify-logger-filter-emission/check.cjs`).

TypeScript has no low-cost verifier that understands `console` I/O and the v4
emit pipeline. A hand model of `redact()` alone would miss routing bugs through
`buildStatement` → `sealLogStatement` → `redactDeep` → sink. The placement set
is finite; running the compiled code is the faithful check.

This is not a TLA+ model. Do not use `/statechart` for this check.

## Sync commit

Last confirmed that this verification describes the code:

`v4-beta` tip / `@mu-ts/logger@4.0.0-beta.14` (pin the published beta SHA after release).

Move this sync commit forward only after you confirm the harness still describes
the covered functions at the new commit (read the files; do not move it only
because the check ran).

## Bounds and assumptions

- Logger fixed at level `info`; uses `info()` only (same seal path as other levels).
- Env: `LOG_BOOT=0`, `LOG_PRETTY=1`, no `AWS_LAMBDA_LOG_FORMAT` (string emit path).
- Secrets: Visa test PAN `4111111111111111`, password `super-secret-password-xyz`.
- Placements: `data.password`, `data.card`, safe key with PAN value, nested
  `password`, `msg` string with PAN, `msg` string with password, `Error` message
  with PAN.
- Filters passed into `ConsoleLogger` construction (same as
  `ConsoleLoggerFactory.newLogger(..., filters)`). Org defaults on
  `LoggerService.named` are out of scope for this harness.
- Does not cover custom filters, ALC object emit, or adornment keys with secrets.

## How to run

From the repo root, after `npm run build` on Node `^24 || >=26`:

```bash
node .cursor/skills/verify-logger-filter-emission/check.cjs
```

Optional evidence directory:

```bash
VERIFY_FORMAL_OUT=/path/to/out node .cursor/skills/verify-logger-filter-emission/check.cjs
```

Exit codes:

| Code | Meaning |
|------|---------|
| 0 | Property holds for every case in the bound |
| 2 | Findings: property broken on current code (harness worked) |
| 1 | Build/load/harness error |

## Reading a failure

Each finding names a case id and a plain-language sequence:

1. Consumer attaches both built-in filters to `ConsoleLogger`.
2. Consumer calls `info` with a secret in the described placement.
3. `ConsoleLogger.log` builds, seals (`redactDeep`), and writes JSON via the sink.
4. The printed payload still contains the raw secret.

Distinguish real bugs (steps possible on current source) from modeling errors
(wrong env, stale `lib/`, secret the filters intentionally ignore). Do not
weaken the property to hide a leak.

### Known findings at sync commit

At `cabeb7f1237e9286f701f8769305325ae35ac085` the check exits `2` with:

- `msg-string-password` — a password substring inside the free-text `msg` string
  is not redacted. `SensitiveNameLoggerFilter` only matches field names;
  `CreditCardLoggerFilter` only matches PAN-like digit values. Data-path
  password fields, PAN in `msg`/`data`/`err`, and nested password fields hold.

Treat `msg-string-password` as a finding, not a reason to narrow the property.

## After an intentional change

If product code changes filter behavior on purpose, update the property text,
bounds, and cases to match the new promise, cite the evidence, rebuild, rerun,
and advance the sync commit.

## Maintenance

Use `/maintain-formal-verification-skill` when covered files changed without a
recheck, or when this skill's sync commit is behind `HEAD` on those files.
