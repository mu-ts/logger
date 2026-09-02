# ADR 0001: Emit engine (console default, optional Pino peer)

**Status:** Accepted (amended 4.0.0-beta.7)
**Date:** 2026-09-01 (amendment 2026-09-02)
**Related:** [Modernization plan](../modernization-plan.md), [Logging standards v2](../logging-standards-v2.md)

## Context

`@mu-ts/logger` 4.x owns the full emit pipeline: varargs → `LoggerStatement`, ALS context, adornments, sealed redaction, `LOG_MAX_BYTES`, compact `muts-v4` JSON, boot marker, and stdout write. Phase 6 must decide whether to adopt [Pino](https://getpino.io/#/) as an optional peer without splitting PCI surfaces or breaking fleet output shape.

Under Lambda Advanced Logging Controls (`LogFormat: JSON`), passing a JSON **string** to `console.*` leaves `message` as an escaped string. Passing **one object** nests muts-v4 under `message`. That requirement conflicts with a strict “sinks only ever see a string” rule for the console path.

Alternatives considered:

| Option | Summary |
|--------|---------|
| **Custom console (default)** | Zero required runtime deps; `console.*` after our serializer |
| **Pino optional peer** | Line-sink via `pino.destination({ sync: true })` only |
| **Powertools Logger** | AWS-coupled; does not replace multi-signal facade |
| **Pino as foundation** | `pino()` logger with hooks/formatters replacing our pipeline |
| **pino-pretty** | Dev human formatting; schema mismatch with `muts-v4` |

## Decision

1. **Default emit engine stays console.** `LOG_EMIT_ENGINE=console` (or unset). Recommended for Lambda.
2. **Optional Pino peer** via `LOG_EMIT_ENGINE=pino` when `pino` is installed. Falls back to console with one warning if peer is absent.
3. **One logger, pluggable sink.** `ConsoleLogger` injects `EmitSink` (`ConsoleEmitSink` | `PinoEmitSink`). No `PinoLogger` class.
4. **PCI: one sealed surface.** `sealLogStatement` runs before any sink. Sinks receive a `SerializedEmit` (`line` + JSON-primitive `value`), never raw caller params.
5. **ALC object emit (console only).** When `AWS_LAMBDA_LOG_FORMAT=JSON` and `LOG_ALC_OBJECT` is not `0`, `ConsoleEmitSink` passes `value` as the single `console.*` argument so ALC nests `message` as an object. TEXT / local / kill-switch paths write `line`. Boot uses the same sink write path.
6. **Parity scope.** Byte-equivalent console vs Pino output applies to **TEXT / string emit** only. Under ALC JSON, Pino cannot nest `message`; resolve falls back to console with one warning.
7. **EMF.** `MUTS.metrics()` writes via `process.stdout.write`, not `console.log`, so `_aws` stays at the log-event root under ALC JSON.
8. **Explicit opt-in only.** No auto-detect of `pino` in `node_modules`. `LoggerService.setLoggerFactory()` overrides env for tests and DI.
9. **Reject Powertools** as 4.0 emit engine. EMF metrics remain custom.

### What 4.0 uses from Pino

Only `pino.destination({ sync: true, dest: 1 })` (sonic-boom sync write to stdout). We do **not** create a `pino()` instance or call `pino.info(obj)`.

### Pino features: adopt / defer / reject

| Pino capability | Verdict |
|-----------------|---------|
| `pino.destination` sync | **Adopt** (optional sink only) |
| Async logging (`sync: false`) | **Reject on Lambda** — Pino docs recommend `sync: true`; frozen containers lose buffers |
| `pino.transport` (worker threads) | **Defer 4.1+** for non-Lambda services |
| `redact`, `serializers`, `formatters` | **Reject** — second PCI surface; drifts `muts-v4` shape |
| `child()`, `mixin`, bindings | **Reject** — we own `named()`, ALS, adornments |
| `pino-pretty` | **Reject** — `LOG_PRETTY` indented JSON preserves prod fidelity |
| Web framework bindings | **Out of scope** |

### Rejected alternatives

- **Structured passthrough via Pino** (`pino.info(sealedObject)`) — output drift vs console path on TEXT; ALC nesting stays console-only
- **Auto-detect peer** — surprise behavior when unrelated dep adds `pino`
- **Duplicate `PinoLogger` class** — DRY violation; sink composition wins
- **Pino `redact` as defense in depth** — two rule sets (`[Redacted]` vs `>>> REDACTED <<<`, no Luhn)
- **Passing pre-stringify `LoggerStatement` (with `Date` fields) to console** — unstable `at` / truncation shape

### pino-pretty

`LOG_PRETTY` emits indented JSON for TEXT / local. Under ALC object emit, pretty is a no-op so `LOG_MAX_BYTES` measures compact bytes.

## Consequences

### Positive

- Zero required runtime deps when peer is absent
- Readable ALC `message` object under Lambda JSON log format
- `EmitSink` enables future sinks without new logger classes
- EMF extraction survives ALC JSON

### Negative / risks

- Console ALC vs TEXT vs Pino are three shapes; Insights must dual-query during rollout
- Line-sink Pino adds little throughput win on Lambda with `sync: true` and sparse INFO
- Peer install adds bundle weight; soak must justify opt-in
- Fleet should **not** migrate to `LOG_EMIT_ENGINE=pino` on ALC JSON Lambdas (falls back to console)

### Graduated roadmap

| Phase | Pino surface |
|-------|--------------|
| **4.0 beta.5** | Line-sink scaffold; cold-start measurement in canary |
| **4.0 beta.7** | ALC object emit (console); EMF via stdout; Pino+ALC falls back to console |
| **4.1 (candidate)** | `pino.transport` for non-Lambda (OTel, Elasticsearch) |
| **Never** | Pino redact, Pino child hierarchy, auto-detect peer |

### Cold-start measurement (canary procedure)

1. Pin `@mu-ts/logger@4.0.0-beta.7` on one payment-path Lambda
2. Run A/B: default console vs `LOG_EMIT_ENGINE=pino` with `pino` installed (expect console fallback when ALC JSON is on)
3. Compare Init Duration and billed duration over 24–48h of authorize/settle traffic
4. Record result in this ADR or modernization plan before fleet guidance changes
