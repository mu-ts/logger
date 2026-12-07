# LOG_LEVEL env

`LOG_LEVEL` configures the default level and optional per-logger levels before
the first `LoggerService` level read in a process. A `!name` entry overrides a
hard-coded level on `named()`.

## Sub-features

- `default-segment` uses the first `LOG_LEVEL` segment as `default_level`.
- `named-segment` applies `name level` when `named(name)` has no hard-coded level.
- `bang-override` applies `!name level` even when `named({ name, level })` sets a level.

## How to get to it (user POV)

- Set `process.env.LOG_LEVEL` to a string such as
  `info;payments debug;!noisy warn` before using `LoggerService`.
- Create loggers with `LoggerService.named(...)`.
- Observe `logger.getLevel()` and which `logger.debug` / `logger.info` lines print.

## Driving it with verify-logger

Preconditions:

- `verify-logger doctor` exits 0.
- Drive uses a fresh child (harness default) so `getDefaultLevels()` parses this
  case's `LOG_LEVEL`.

- **Named and bang override.** Run `verify-logger drive --feature log-level-env --case named-and-bang-override`. Exit code `0`. Result `levels` are `envnamed=debug`, `forced=warn`, `plain=info`. Output includes `forced-warn-should` and `envnamed-debug-should`, and excludes `forced-trace-should-not` and `plain-debug-should-not`.
- **Proof.** Inspect `log-level-env/named-and-bang-override.result.json` and the matching stdout capture.

## Gotchas

- `LOG_LEVEL` is parsed once per process on first `getDefaultLevels()`. Changing
  the env afterward has no effect without a new process.
- Names are looked up lowercased; keep env keys lowercased to match.
- Segments are split on `;`, then each named segment on the first space
  (`name` then `level`).
- Unit tests seed a process-wide `LOG_LEVEL` at import time; verification cases
  must not share that process.
