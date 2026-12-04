# ADR 0001: Emit engine (console only, pluggable sink)

**Status:** Accepted. Amended: the optional Pino peer shipped in 4.0.0-beta.5 through beta.7 and was removed after that. Boot marker may be suppressed with `LOG_BOOT=0` (beta.10).
**Date:** 2026-09-01 (ALC amendment 2026-09-02, Pino removal 2026-12-03, LOG_BOOT 2026-12-04)
**Related:** [Modernization plan](../modernization-plan.md), [Logging standards v2](../logging-standards-v2.md)

## Context

`@mu-ts/logger` 4.x owns the full emit pipeline: varargs to `LoggerStatement`, ALS context, adornments, sealed redaction, `LOG_MAX_BYTES`, compact `muts-v4` JSON, boot marker, and stdout write.

Under Lambda Advanced Logging Controls (`LogFormat: JSON`), passing a JSON **string** to `console.*` leaves `message` as an escaped string. Passing **one object** nests muts-v4 under `message`. That requirement means the console path cannot be a pure string sink.

Alternatives considered:

| Option | Summary |
|--------|---------|
| **Custom console (chosen)** | Zero runtime dependencies; `console.*` after our serializer |
| **Pino optional peer (shipped in beta, removed)** | Line sink via `pino.destination({ sync: true })` only |
| **Powertools Logger** | AWS-coupled; does not replace the multi-signal facade |
| **Pino as foundation** | `pino()` logger with hooks and formatters replacing our pipeline |
| **pino-pretty** | Dev formatting; schema mismatch with `muts-v4` |

## Decision

1. **Console is the only emit engine.** The library has no runtime dependencies and no peer dependencies.
2. **One logger, pluggable sink.** `ConsoleLogger` takes an `EmitSink`. `ConsoleEmitSink` is the default. Tests and DI can inject another sink.
3. **PCI: one sealed surface.** `sealLogStatement` runs before any sink. Sinks receive a `SerializedEmit` (`line` plus JSON-primitive `value`), never raw caller params.
4. **ALC object emit.** When `AWS_LAMBDA_LOG_FORMAT=JSON` and `LOG_ALC_OBJECT` is not `0`, `ConsoleEmitSink` passes `value` as the single `console.*` argument so ALC nests `message` as an object. TEXT, local, and kill-switch paths write `line`. Boot uses the same sink write path unless `LOG_BOOT` is `0` / `false` / `no`.
5. **EMF.** `MUTS.metrics()` writes via `process.stdout.write`, not `console.log`, so `_aws` stays at the log-event root under ALC JSON.
6. **Reject Powertools** as the 4.0 emit engine. EMF metrics stay custom.

### Why the Pino sink was removed

The sink called one function, `pino.destination({ sync: true, dest: 1 })`, and wrote lines the library had already built. It never created a `pino()` logger and never used Pino redaction or serializers.

- **No Lambda use.** Under ALC JSON, the fleet's Lambda mode, the resolver fell back to console, so Pino only ran outside Lambda.
- **Slower than the default.** Measured on Node 24 writing 300k lines into a pipe: `process.stdout.write` 0.66 µs/line, `console.log` 1.08, `fs.writeSync` 1.00, `pino.destination` 1.41. Lambda patches `console`, so treat these as relative, not absolute.
- **Invisible to esbuild.** The loader used `createRequire(__filename)('pino')`. An esbuild bundle without `node_modules` next to it did not find the peer and fell back to console with a warning.
- **Peer range blocked current Pino.** The range was `^9.0.0` while Pino was at 10.4. With Pino 10 installed, `npm install` failed with `ERESOLVE`, and Pino 10 was never tested here.

### Rejected alternatives

- **Structured passthrough via Pino** (`pino.info(sealedObject)`): output drift against the console path on TEXT, and ALC nesting stays console-only.
- **Pino `redact` as defense in depth:** two rule sets (`[Redacted]` against `>>> REDACTED <<<`, no Luhn).
- **Auto-detect optional engines:** surprise behavior when an unrelated dependency adds a package.
- **Passing a pre-stringify `LoggerStatement` (with `Date` fields) to console:** unstable `at` and truncation shape.

### Pretty print

`LOG_PRETTY` emits indented JSON for TEXT and local use. Under ALC object emit, pretty is a no-op so `LOG_MAX_BYTES` measures compact bytes.

## Consequences

### Positive

- Zero runtime and peer dependencies.
- Readable ALC `message` object under Lambda JSON log format.
- `EmitSink` allows a future sink without new logger classes.
- EMF extraction survives ALC JSON.

### Negative and risks

- Console ALC and TEXT are two shapes. Insights must dual-query during rollout.
- Anyone who set `LOG_EMIT_ENGINE=pino` on a beta now gets console emit with no warning. The variable is ignored.
- Writing straight to stdout is faster than `console.log` in the benchmark above. Change the default only after measuring in Lambda.

### Cold-start measurement (canary procedure)

1. Pin `@mu-ts/logger@4.0.0-beta.N` on one payment-path Lambda.
2. Compare Init Duration and billed duration against `3.2.3` over 24 to 48 hours of authorize and settle traffic.
3. Record the result in this ADR or the modernization plan before fleet guidance changes.
