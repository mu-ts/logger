# Decorators

Decorators `@inOut` and `@duration` wrap methods so a consumer sees enter/exit
logging or a timing line without writing those statements by hand.

## Sub-features

- `inout-sync` logs enter and exit for a synchronous method at a chosen level.
- `inout-async` adds the promisified middle statement for async methods.
- `duration-timer` emits `console.time` / `console.timeEnd` style timing for the
  method name.

## How to get to it (user POV)

- Import `inOut` / `duration` from `@mu-ts/logger`.
- Place `@inOut()` / `@duration()` on class methods (TypeScript with
  `experimentalDecorators`), or apply the decorator functions manually in plain
  Node the way the compiler would.
- Call the method and watch console output.

## Driving it with verify-logger

Preconditions:

- `verify-logger doctor` exits 0.
- Case sets `LOG_LEVEL=debug` (or uses `atLevel`) so `@inOut` default debug lines
  are enabled.

- **Sync inOut.** Run `verify-logger drive --feature decorators --case inout-sync`. Exit code `0`. Captured output includes `inOut -->`, `inOut <--`, `doSync()`, and logger name `Probe.inOut`. Return value is `ok:verify-inout`.
- **Proof.** Keep `decorators/inout-sync.result.json` and stdout.

## Gotchas

- `@inOut` defaults to level `debug`. An `info` default logger hides it.
- Decorator loggers are named `<Class>.inOut` / `<Class>.duration` via
  `LoggerService.named`.
- On v4, `@inOut` is deprecated (console warn) and logs `argCount` / `settled`
  instead of raw args/results.
- Async methods emit three `@inOut` lines (enter, promisified, exit).
- `@duration` uses `console.time`/`timeEnd`, not JSON statements.
