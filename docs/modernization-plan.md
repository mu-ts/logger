# `@mu-ts/logger` 4.x redesign

**Audience:** CTO / lead architect
**Mode:** explanation of direction and phased delivery
**Status:** Integration line is `v4-beta` (`4.0.0-beta.14`). Optional Pino peer (beta.5–beta.7) is removed. ALC object emit, `fmt`-last ordering, `MUTS.runFromLambda`, optional `traceId`, and `LOG_BOOT=0` are on the beta line. Next: soak, then `4.0.0` promote. `master` stays on 3.2.x until promote.
**Package:** `@mu-ts/logger` `4.0.0-beta.14` (npm dist-tag `beta` only). Stable `latest` remains `3.2.3`. GitHub [mu-ts/logger](https://github.com/mu-ts/logger)
**Related:** [Logging standards v2](./logging-standards-v2.md), [ADR 0001 emit engine](./adr/0001-emit-engine.md)

## Why 4.x redesigns the facade

The last ask was a stable public API with Pino as the only change. That ask is retired.

`@mu-ts/logger` already sits on every Authvia TypeScript service. The pain is not a faster `console.log`. Services pay factory ceremony, pretty multiline JSON in CloudWatch, and `@inOut` noise on integration and production traffic. A Pino-only swap would keep those costs and still leave metrics, traces, and audit as one-off work in each repo.

4.x treats this package as the org multi-signal facade. Named loggers and `LOG_LEVEL` stay. The call path, the default format, and the extra signals change. Greener breaks are acceptable when migration notes ship with `4.0.0`.

## One package, not a new umbrella

Expand `@mu-ts/logger`. Do not publish a second umbrella package. Another name splits imports and doubles versioning for no gain. Authvia already depends on this one.

Sugar:

```ts
MUTS.logger(name)
MUTS.metrics(name)
// traces and audit contracts later
```

Named loggers stay. You still pass a name. You get the logger from `MUTS.logger(name)`.

## Keep the grammar, drop the ceremony

Keep named loggers, the `LOG_LEVEL` grammar, filters, object-level config, and a slimmer sink swap.

Challenge the rest.

Factory ceremony becomes `MUTS` sugar. The pretty-print default becomes compact JSON. `@inOut` is an antipattern in integration and production. 4.x may break callers. Document each break. Keep `LoggerService.named()` as a thin alias to `MUTS.logger` for one major, then delete it. Keep `@inOut`, `@duration`, and `Logger.start` / `Logger.stop` deprecated through 4.x and remove them in **5.0**. Do not grow a second permanent API.

## Four signals, two ship in 4.0

Use the right signal. Do not put rates and compliance history in logs.

| Signal | 4.0 | What ships |
|--------|-----|------------|
| Logs | Yes | Compact JSON on stdout; sealed org redaction before any sink |
| Metrics | Thin | EMF lines on stdout |
| Traces | Contract | Types and a hook. No full backend. |
| Audit | Defer to 4.1 | Do not ship empty audit types in 4.0. The service owns the store. |

Human policy for levels and sparsity lives in [logging-standards-v2.md](./logging-standards-v2.md).

## Zero dependencies

The library has no runtime or peer dependencies. Console is the only emit engine. `EmitSink` stays so tests and DI can inject another sink.

The library does not import tsyringe. Construction is DI-agnostic. You construct `MUTS` in your own container. The README shows that consumer factory pattern.

## Boot marker is `fmt muts-v4`

On init or first emit, the library writes `fmt muts-v4`. Canary checks and CloudWatch queries can tell 4.x compact lines from 3.x pretty dumps.

Local pretty output stays behind `LOG_PRETTY`. Production default is compact.

## Node 24 is primary

`engines` is `"^24.0.0 || >=26"`, the same range as `@mu-ts/endpoints` 4. Node 24 is the floor and the primary runtime. Node 26 is supported. Node 20, Node 22 and Node 25 are unsupported.

Services still on Lambda `nodejs20.x` or `nodejs22.x` migrate the runtime first. They do not get a softer `engines` field.

## Phases to a testable beta, then `4.0.0`

Each phase ends in a check. npm `beta` is for pinned canaries. `latest` waits for promote.

1. Tooling. **Done.** Vitest 5, ESLint 10, Node 24/26, trusted npm publish.
2. Compact JSON, boot marker, `LOG_PRETTY`, `LOG_BOOT=0`. **Done.**
3. Whole-tree redaction; org filters on by default. **Done.** Child inherits adornments and applies the org filters. Extra filters passed to the parent are not copied to the child.
4. **Phase 3.5.** **Done.** Sealed redact-before-sink; denylist normalizer; Luhn-gated card digits; Buffer/`toJSON` handling; idempotent `named()`; adornment reserved keys. Pin `4.0.0-beta.1`.
5. **Phase 3.6.** **Done.** Deprecate `@inOut` / `@duration`; `LOG_SAMPLE_RATE` and `LOG_MAX_BYTES`; ALC JSON guidance. Pin `4.0.0-beta.2`.
6. **Phase 4.** **Done.** AsyncLocalStorage context via `MUTS.run()` / `MUTS.runFromLambda()`; optional `traceId`; request-level DEBUG sampling; context on every line. Pin `4.0.0-beta.3` (Lambda helper and `traceId` on beta.10).
7. **Phase 5.** **Done.** `MUTS.logger` / `MUTS.metrics` (EMF). Keep `LoggerService.named()` as alias. Pin `4.0.0-beta.4`.
8. **Phase 6.** **Scaffold done.** ADR + `EmitSink`. The optional Pino peer shipped in beta.5 to beta.7 and was removed. ALC object emit and `fmt`-last ordering shipped. Soak + promote `4.0.0` to `latest` remains.

Canary a payment-path Lambda on an exact `4.0.0-beta.N` pin. Match `@authvia-v3/dynamodb-utils` beta tagging.

## Risks to price

Compact JSON breaks Insights queries and metric filters that assume pretty multiline output. The canary and the migration notes exist to catch those queries.

Whole-tree redaction drops fields that used to leak through `msg` and `err`. Specs cover those paths. The changelog names the denylist.

Measure cold start on a canary before promote. See ADR 0001.

## Ask of leadership

1. Multi-signal facade in this package, plus greener 4.x breaks.
2. Node 24 primary and the floor.
3. Console as the only emit engine, with zero runtime and peer dependencies.
4. Metrics ship thin. Traces are a contract. Audit types wait for 4.1.
5. Prereleases under npm dist-tag `beta` only. Pin exact versions in canaries. Promote `4.0.0` to `master` / `latest` after soak. Never publish a prerelease as `latest`.

## Where the work sits

Docs and Phases 1–6 (minus promote) are on `v4-beta`. Pin `4.0.0-beta.14` for a canary with ALC object emit, `fmt`-last lines, request context, EMF counts, and org SensitiveQuery redaction. A wiki mirror is optional.
