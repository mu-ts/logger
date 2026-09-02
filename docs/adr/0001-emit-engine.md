# ADR 0001: Emit engine (console default, optional Pino peer)

**Status:** Accepted (4.0.0-beta.5)
**Date:** 2026-09-01
**Related:** [Modernization plan](../modernization-plan.md), [Logging standards v2](../logging-standards-v2.md)

## Context

`@mu-ts/logger` 4.x owns the full emit pipeline: varargs → `LoggerStatement`, ALS context, adornments, sealed redaction, `LOG_MAX_BYTES`, compact `muts-v4` JSON, boot marker, and stdout write. Phase 6 must decide whether to adopt [Pino](https://getpino.io/#/) as an optional peer without splitting PCI surfaces or breaking fleet output shape.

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
4. **PCI: one sealed surface.** `sealLogStatement` runs before any sink. Sinks receive the **already-serialized line string**, not raw caller params.
5. **Explicit opt-in only.** No auto-detect of `pino` in `node_modules`. `LoggerService.setLoggerFactory()` overrides env for tests and DI.
6. **Reject Powertools** as 4.0 emit engine. EMF metrics remain custom.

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

- **Structured passthrough** (`pino.info(sealedObject)`) — output drift vs console path
- **Auto-detect peer** — surprise behavior when unrelated dep adds `pino`
- **Duplicate `PinoLogger` class** — DRY violation; sink composition wins
- **Pino `redact` as defense in depth** — two rule sets (`[Redacted]` vs `>>> REDACTED <<<`, no Luhn)

### pino-pretty

`LOG_PRETTY` emits indented JSON with the exact `muts-v4` fields CloudWatch receives. `pino-pretty` expects Pino numeric levels and `time` epoch ms. Local fidelity beats terminal colors for debugging Insights and truncation.

## Consequences

### Positive

- Zero required runtime deps when peer is absent
- Byte-identical output across console and Pino sinks (parity-tested)
- `EmitSink` enables future sinks without new logger classes
- Canary can measure cold-start with peer loaded

### Negative / risks

- Line-sink Pino adds little throughput win on Lambda with `sync: true` and sparse INFO
- Peer install adds bundle weight; soak must justify opt-in
- Fleet should **not** migrate to `LOG_EMIT_ENGINE=pino` until soak shows benefit

### Graduated roadmap

| Phase | Pino surface |
|-------|--------------|
| **4.0 beta.5** | Line-sink scaffold; cold-start measurement in canary |
| **4.1 (candidate)** | `pino.transport` for non-Lambda (OTel, Elasticsearch) |
| **4.1+ (candidate)** | Structured passthrough only with locked formatters + PCI re-review |
| **Never** | Pino redact, Pino child hierarchy, auto-detect peer |

### Cold-start measurement (canary procedure)

1. Pin `@mu-ts/logger@4.0.0-beta.5` on one payment-path Lambda
2. Run A/B: default console vs `LOG_EMIT_ENGINE=pino` with `pino` installed
3. Compare Init Duration and billed duration over 24–48h of authorize/settle traffic
4. Record result in this ADR or modernization plan before fleet guidance changes
