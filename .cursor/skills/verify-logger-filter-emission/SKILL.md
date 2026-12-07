---
name: verify-logger-filter-emission
description: >-
  Formally check SafeFilteredEmission for @mu-ts/logger: with built-in credit-card
  and sensitive-name filters on ConsoleLogger, seeded secrets must not appear in
  console output. Use when changing ConsoleLogger serialization, filters, or
  log argument shaping.
---

# Verify logger filter emission

## Property

**SafeFilteredEmission** — When `CreditCardLoggerFilter` and
`SensitiveNameLoggerFilter` are attached to a `ConsoleLogger`, a seeded PAN or
password substring placed in a log argument must not appear in any string written
to `console.log` / `console.warn` / `console.error` / `console.debug` for that
call.

**Harm if broken** — Consumers that register these filters still leak PCI-sensitive
card numbers or credentials into log sinks.

## When to run

Run this skill when a change touches any of:

- `src/console/ConsoleLogger.ts`
- `src/filters/CreditCardLoggerFilter.ts`
- `src/filters/SensitiveNameLoggerFilter.ts`
- `src/console/ConsoleLoggerFactory.ts`
- filter registration or statement-shaping code paths that feed `log()`

If the change is outside those files and does not alter emission or redaction,
say so and skip.

## Tool and why

Node bounded exhaustive harness on the **real built** `ConsoleLogger`
(`.cursor/skills/verify-logger-filter-emission/check.cjs`).

TypeScript has no low-cost verifier that understands `console` I/O and
`JSON.stringify` replacers here. A hand model of `redact()` alone would miss
routing bugs (`msg` vs `data` vs `Error`). The placement set is finite; running
the compiled code is the faithful check.

This is not a TLA+ model. Do not use `/statechart` for this check.

## Sync commit

Last confirmed that this verification describes the code:

`b54a660a22b2e52b43e75d5986fabecfc2e619d7` (package `@mu-ts/logger@3.2.3` at skill creation).

Move this sync commit forward only after you confirm the harness still describes
the covered functions at the new commit (read the files; do not move it only
because the check ran).

## Bounds and assumptions

- Logger fixed at level `info`; uses `info()` only (same `serialize` path as other levels).
- Secrets: Visa test PAN `4111111111111111`, password `super-secret-password-xyz`.
- Placements: `data.password`, `data.card`, safe key with PAN value, nested
  `password`, `msg` string with PAN, `msg` string with password, `Error` message
  with PAN.
- Assumes filters are passed into `ConsoleLogger` construction (same as
  `ConsoleLoggerFactory.newLogger(..., filters)`).
- Does not cover custom filters, adornment keys, or `LoggerService` cache reuse.

## How to run

From the repo root, after `npm run build`:

```bash
node .cursor/skills/verify-logger-filter-emission/check.cjs
```

Optional evidence directory:

```bash
VERIFY_FORMAL_OUT=/path/to/out node .cursor/skills/verify-logger-filter-emission/check.cjs
# writes report.json into that directory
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
3. `ConsoleLogger.log` builds a `LoggerStatement` and prints JSON.
4. The printed string still contains the raw secret.

Distinguish:

- **Real bug** — steps are possible on the current source (open
  `toStatement` / `serialize`). Report it; do not weaken the property.
- **Modeling error** — harness looks at the wrong process, stale `lib/`, or a
  secret that the filter intentionally does not treat as sensitive. Fix the
  harness, not product code, unless asked.

### Known findings at sync commit

At `b54a660a22b2e52b43e75d5986fabecfc2e619d7` the check exits `2` with:

- `msg-string-pan` / `msg-string-password` — string messages become `statement.msg`
  and never pass through `filter.redact`.
- `error-message-pan` — `Error.message` is copied into `msg` / `err` without
  redaction (stack also retains the text).

Data-path cases (`data.password`, `data.card`, safe-key PAN, nested password)
hold. README text that says filters check `msg` is stronger than the
implementation; treat msg/err leaks as findings, not as a reason to narrow the
property.

## After an intentional change

If product code changes filter behavior on purpose, update the property text,
bounds, and cases to match the new promise, cite the evidence (commit message /
docs / tests), rebuild, rerun, and advance the sync commit.

## Maintenance

Use `/maintain-formal-verification-skill` when covered files changed without a
recheck, or when this skill's sync commit is behind `HEAD` on those files.
