# Named logging

Named logging lets a consumer create a logger by name, emit at a level, and see
a JSON statement on the console with `name`, `level`, `msg`, and optional
`func` / `data`.

## Sub-features

- `emit-info-json` emits an info statement as pretty-printed JSON.
- `level-gate` suppresses statements below the logger's configured level.
- `named-string` creates a logger with `LoggerService.named('Name')` and the
  service default level.

## How to get to it (user POV)

- Call `LoggerService.named('MyLogger')` or `LoggerService.named({ name, level })`.
- Call `logger.info(...)`, `logger.warn(...)`, or `logger.log(level, ...)`.
- Optionally call `LoggerService.setLevel(level)` before named creation when no
  per-logger level is set.

## Driving it with verify-logger

Preconditions:

- `verify-logger doctor` exits 0.
- No prior import of `lib` in the drive process (the harness spawns a child).

- **Emit info JSON.** Run `verify-logger drive --feature named-logging --case emit-info-json`. Exit code `0`. Evidence `named-logging/emit-info-json.result.json` has `ok: true` and parsed statement `name` `VerifyNamed`, `msg` `hello-verify`, `func` `emitInfo()`, `fmt` `muts-v4`.
- **Level gate.** Run `verify-logger drive --feature named-logging --case level-gate`. Exit code `0`. Captured output contains `should-appear` and does not contain `should-not-appear`.
- **Proof.** Keep `meta.json`, `*.stdout.txt`, and `*.result.json` under `VERIFY_LOGGER_EVIDENCE`.

## Gotchas

- `LoggerService` caches loggers by lowercased name inside one process. A second
  `named()` call returns the cached instance and only refreshes level.
- Level checks are case-normalized on set (`INFO` becomes `info`).
- With harness `LOG_PRETTY=1`, JSON is indented; assert on parsed fields, not
  exact whitespace alone. Production default without `LOG_PRETTY` is compact.
- First emit can write a boot marker unless `LOG_BOOT=0` (harness default).
