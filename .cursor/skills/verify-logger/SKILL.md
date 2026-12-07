---
name: verify-logger
description: >-
  Drive @mu-ts/logger as a consumer does: build the library, run isolated Node
  scripts against lib/, capture console JSON evidence. Use for /verify-logger,
  proving logging, LOG_LEVEL, filters, or decorator behavior after a change.
---

# Verify @mu-ts/logger

Project-local behavioral verification for the `@mu-ts/logger` TypeScript library.
There is no long-lived server: consumers import the built package and write to
`console`. Drive the real public API from a fresh Node process, capture stdout
and stderr, and treat that output as the user-visible surface.

Read `features/README.md` before driving. Use the matching feature file as the
recipe. One mapped feature is enough for a proof run; cover the rest when the
change touches them.

## Launch

From the repo root (`@mu-ts/logger`):

```bash
export VERIFY_LOGGER_ROOT="$(pwd)"
export VERIFY_LOGGER_RUN_ID="${VERIFY_LOGGER_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)-$$}"
export VERIFY_LOGGER_EVIDENCE="${VERIFY_LOGGER_EVIDENCE:-$VERIFY_LOGGER_ROOT/.cursor/skills/verify-logger/artifacts/$VERIFY_LOGGER_RUN_ID}"
mkdir -p "$VERIFY_LOGGER_EVIDENCE"
npm ci
npm run build
test -f lib/index.js
```

Ready means `lib/index.js` exists and `node -e "require('./lib')"` prints the
exports object without throwing. There is no port and no seed database.

Isolation: every drive step is a **new Node process**. `LoggerService` keeps a
process-wide logger cache and parses `LOG_LEVEL` once; do not reuse a process
across cases that need a clean env or cache. Concurrent runs may share the
checkout's `lib/` build; do not run two launches that rewrite `lib/` at once.

Teardown of the build is optional. Prefer Cleanup below for evidence-safe
process cleanup (this surface creates no daemons).

## Doctor

```bash
.cursor/skills/verify-logger/bin/verify-logger doctor
```

Require exit `0` and these facts in the report:

- `package` is `@mu-ts/logger` (v4 beta line)
- `lib/index.js` is present and loadable; exports include `LoggerService` and `MUTS`
- `node` major is `24` or `>=26` (package `engines.node`: `^24.0.0 || >=26`)
- `build` path resolves under this repo (not a global install; realpath-aware)

If doctor fails, rebuild with Launch. Never drive a different package version or
an unbuilt tree.

## Drive

```bash
.cursor/skills/verify-logger/bin/verify-logger drive --feature <id> [--case <id>]
```

Harness: Node child processes that `require` `./lib` (or absolute
`VERIFY_LOGGER_ROOT/lib`). Capture `console.log` / `console.warn` /
`console.error` / `console.debug` by monkey-patching in the child, or by
redirecting the child's stdout/stderr when the script prints JSON lines itself.

Stable handles (public API, not DOM):

| Handle | Meaning |
|--------|---------|
| `LoggerService.named(name\|config)` | create/get named logger (org filters auto-applied on v4) |
| `LoggerService.setLevel` / `getLevel` | default level |
| `LoggerService.registerFilter` | attach extra filters (org defaults already present) |
| `logger.info\|debug\|…` / `logger.log(level, …)` | emit via v4 pipeline (`fmt: muts-v4`) |
| `process.env.LOG_LEVEL` | `default;name level;!name level` (set before first `LoggerService` use in that process) |
| `LOG_BOOT` / `LOG_PRETTY` | harness defaults `0` / `1` so statements are stable and pretty |
| `@inOut` / `@duration` | decorators on methods |
| `CreditCardLoggerFilter` / `SensitiveNameLoggerFilter` | built-in filters (also org defaults) |

Prefer feature recipes under `features/` over inventing new entry points.

## Evidence

Write under `$VERIFY_LOGGER_EVIDENCE` (default
`.cursor/skills/verify-logger/artifacts/<run-id>/`):

- `meta.json` — run id, commit (`git rev-parse HEAD`), package version, feature, case
- `commands.log` — exact commands and exit codes
- `<feature>/<case>.stdout.txt` — captured console / script stdout
- `<feature>/<case>.stderr.txt` — stderr
- `<feature>/<case>.result.json` — structured assertions (expected vs observed)

Proof standards:

- Exercise the public consumer path (`require('./lib')` + documented APIs), not
  private methods or test-only mocks as the sole proof.
- Capture the action (API call + env) and the resulting console payload, not
  only a boolean pass.
- Side effects here are console writes (and `console.time`/`timeEnd` for
  duration). Assert on those strings/JSON fields.
- Do not mock `ConsoleLogger` away; mocking `console.*` inside the drive script
  to capture bytes is fine.

Evidence survives Cleanup.

## Cleanup

```bash
.cursor/skills/verify-logger/bin/verify-logger cleanup
```

Removes only scratch state this run created under `/tmp/verify-logger-$VERIFY_LOGGER_RUN_ID*`
if present. Does **not** delete `$VERIFY_LOGGER_EVIDENCE`. Does not kill by
process name; this harness starts short-lived Node children only.

After cleanup, confirm evidence still exists:

```bash
test -d "$VERIFY_LOGGER_EVIDENCE" && ls "$VERIFY_LOGGER_EVIDENCE"
```

## Helpers

Executable entrypoint:

```bash
.cursor/skills/verify-logger/bin/verify-logger <launch|doctor|drive|cleanup> …
```

Supporting scripts live in `.cursor/skills/verify-logger/helpers/` and are
invoked only through that bin (paths printed by `drive --help`).

## Maintenance

Keep the feature map honest with `/maintain-verification-skill` when public
APIs, `LOG_LEVEL` semantics, filters, or decorators change.
