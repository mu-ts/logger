---
name: verify-logger-query-filter
description: >-
  Differential soak for SensitiveQueryLoggerFilter plus local Bugbot before
  commit/push. Head must not leak secrets base already redacts. Use before
  committing query/form redaction changes, after Security/Bugbot findings, or
  /verify-logger-query-filter.
---

# Verify logger query filter (vs base)

## Property

**NoNewQueryLeaks** — For every generated and hand-seeded string leaf, if base
redacts `PLACEHOLDER_SECRET_VALUE`, head must redact it too. Head may fix base
leaks. Emitted output must not contain NUL (`\u0000`). Head must not emit two
sentinels separated only by whitespace (one secret, two markers).

**Harm if broken** — A merge that only passes unit specs can still reopen
credential leakage Bugbot already caught on earlier tips of the same PR.

## When to run

Before **any commit or push** that touches:

- `src/filters/SensitiveQueryLoggerFilter.ts`
- `src/filters/sensitiveNames.ts`
- specs under `spec/filters/SensitiveQuery*`

Also run after a Bugbot/Security finding on those files, **locally**, and batch
fixes into one push. Do not push mid-thread one-liners.

## Pre-commit gate (order)

1. `npm run build && npm test` (or at least the SensitiveQuery specs).
2. `npm run test:query-filter-diff` (exit 0).
3. `/review-bugbot` on **uncommitted changes** (or `branch changes` vs
   `v4-beta` if the work is already committed locally). Use
   `Base Branch: v4-beta`. Clear or deliberately park every High/Medium before
   the commit that will be pushed.
4. At most **one** push. Wait for remote Bugbot and Security to finish before
   the next code change.

Local Bugbot is judgment; the differential is the mechanical half. Run both.
Remote Bugbot is confirmation, not the first filter.

## How to run the differential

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

Exit `0` means soak green. Exit `2` lists new leaks or duplicate sentinels.
Exit `1` is harness failure.
