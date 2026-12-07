# @mu-ts/logger verification map

This directory is the maintained source for verifying consumer-facing behavior of
`@mu-ts/logger`. Read this index before driving, then use the matching feature
file as the recipe.

## Baseline preconditions

- Repo root is the `@mu-ts/logger` checkout on the **v4-beta** line;
  `npm run build` has produced `lib/`.
- Node runtime is `^24 || >=26`.
- Set `VERIFY_LOGGER_ROOT` to the repo root and a unique `VERIFY_LOGGER_RUN_ID`.
- Evidence goes to `VERIFY_LOGGER_EVIDENCE` (default under
  `.cursor/skills/verify-logger/artifacts/<run-id>/`).
- Put `.cursor/skills/verify-logger/bin` on `PATH` or invoke
  `.cursor/skills/verify-logger/bin/verify-logger` with a relative path.
- Run `verify-logger doctor` and require package `@mu-ts/logger`, loadable
  `lib/index.js` (with `MUTS`), and Node `24` or `>=26`.
- Drive only through fresh Node child processes started by `verify-logger drive`.
  Never reuse a process that already imported `lib` when the case needs a clean
  `LOG_LEVEL` parse or empty `LoggerService` cache.
- Harness cases default `LOG_BOOT=0` and `LOG_PRETTY=1` unless you override them.

## Driving conventions

- Start every recipe from Launch + Doctor unless the case says otherwise.
- Treat API names, env strings, and CLI flags as literal.
- Run cases with `verify-logger drive --feature <id> [--case <id>]`.
- Prefer public exports from `lib/index.js` over reaching into private helpers.
- Restore nothing global except process exit; each case is a new process.

## Proof and skip reporting

- Capture the API call (and env) plus the console JSON or timer line, not only a
  boolean.
- Mutation of logging state is the console write itself; prove with the captured
  payload fields (`name`, `level`, `msg`, `data`, adornments).
- Record feature id and case id on every artifact (`meta.json`).
- Report an unreachable path with the command and unmet precondition.
- Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 and one paragraph of user-visible behavior,
then exactly four H2 sections: `Sub-features`, `How to get to it (user POV)`,
`Driving it with verify-logger`, `Gotchas`.

## Features

- [Named logging](./named-logging.md) — create a named logger and emit JSON.
- [LOG_LEVEL env](./log-level-env.md) — default, per-name, and `!` override levels.
- [Filters and redaction](./filters-redaction.md) — credit-card and sensitive-name filters on emit.
- [Decorators](./decorators.md) — `@inOut` and `@duration` on methods.
- [Adornments and timing](./adornments-and-timing.md) — static adornments and start/stop timers.
