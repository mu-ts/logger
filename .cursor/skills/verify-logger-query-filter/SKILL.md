---
name: verify-logger-query-filter
description: >-
  Differential soak for SensitiveQueryLoggerFilter: head must not leak any
  secret that origin/v4-beta (or BASE_REF) already redacts. Use before pushing
  query/form redaction changes, Bugbot soak, or /verify-logger-query-filter.
---

# Verify logger query filter (vs base)

## Property

**NoNewQueryLeaks** — For every generated and hand-seeded string leaf, if base
redacts `PLACEHOLDER_SECRET_VALUE`, head must redact it too. Head may fix base
leaks. Emitted output must not contain NUL (`\u0000`).

**Harm if broken** — A merge that only passes unit specs can still reopen
credential leakage Bugbot already caught on earlier tips of the same PR.

## When to run

Before **any push** that touches:

- `src/filters/SensitiveQueryLoggerFilter.ts`
- `src/filters/sensitiveNames.ts`
- specs under `spec/filters/SensitiveQuery*`

Also run after a Bugbot/Security finding on those files, **locally**, and batch
fixes into one push. Do not push mid-thread one-liners.

## How to run

From the repo root on Node `^24 || >=26`, with head already built:

```bash
npm run build
node .cursor/skills/verify-logger-query-filter/check.cjs
```

Optional:

```bash
BASE_REF=origin/v4-beta node .cursor/skills/verify-logger-query-filter/check.cjs
BASE_LIB_ROOT=/path/to/built-base node .cursor/skills/verify-logger-query-filter/check.cjs
```

Exit `0` means soak green. Exit `2` lists new leaks. Exit `1` is harness failure.

## Soak rule

Green differential + green `npm test` → at most **one** push → wait for Bugbot
and Security to finish before the next code change.
