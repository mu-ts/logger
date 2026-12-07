# Adornments and timing

Adornments attach static fields to every JSON statement from a logger. `start` /
`stop` mark durations with the console timer API.

## Sub-features

- `adornment-on-statement` copies adornment key/values onto emitted JSON.
- `start-stop` prints a timer line for `name.label`.

## How to get to it (user POV)

- Call `LoggerService.named({ name, adornments: { … } })`.
- Emit with `logger.info(...)` and confirm adornment keys on the JSON object.
- Call `logger.start('label')` / `logger.stop('label')` around work.

## Driving it with verify-logger

Preconditions:

- `verify-logger doctor` exits 0.

- **Adornments and timer.** Run `verify-logger drive --feature adornments-and-timing --case adornment-on-statement`. Exit code `0`. Parsed statement includes `squad: verify-logger` and `region: local`. Reserved key `service` must not appear from adornments. A captured line mentions the `tick` timer label.
- **Proof.** Keep `adornments-and-timing/adornment-on-statement.result.json` and stdout.

## Gotchas

- Adornments are not applied to decorator logger output (documented README limit).
- Timer output is not JSON; match the label substring on the console timer line.
- Reserved adornment keys (`service`, `level`, `msg`, context ids, …) are skipped
  on v4; use non-reserved keys such as `squad` / `region` in proofs.
