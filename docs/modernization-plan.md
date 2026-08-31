# `@mu-ts/logger` 4.x redesign

**Audience:** CTO / lead architect
**Mode:** explanation of direction and phased delivery
**Status:** Integration line is `v4-beta` (`4.0.0-beta.0`). Phase 3 redaction + Phase 2 compact JSON + Phase 1 tooling are on that tip. Later phases PR into `v4-beta`. `master` stays on 3.2.x until promote.
**Package:** `@mu-ts/logger` `4.0.0-beta.0` (npm dist-tag `beta` only). Stable `latest` remains `3.2.3`. GitHub [mu-ts/logger](https://github.com/mu-ts/logger)
**Related:** [Logging standards v2](./logging-standards-v2.md)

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

Factory ceremony becomes `MUTS` sugar. The pretty-print default becomes compact JSON. `@inOut` is an antipattern in integration and production. 4.x may break callers. Document each break. Keep `LoggerService.named()` as a thin alias to `MUTS.logger` for one major, then delete it. Do not grow a second permanent API.

## Four signals, two ship in 4.0

Use the right signal. Do not put rates and compliance history in logs.

| Signal | 4.0 | What ships |
|--------|-----|------------|
| Logs | Yes | Compact JSON on stdout |
| Metrics | Thin | EMF lines on stdout |
| Traces | Contract | Types and a hook. No full backend. |
| Audit | Contract only | Types only. The service owns the store. |

Human policy for levels and sparsity lives in [logging-standards-v2.md](./logging-standards-v2.md).

## Optional peer, zero required deps

Pino, or another emit engine, is an optional peer. If that peer is absent, the library has zero required runtime dependencies and still emits.

The library does not import tsyringe. Construction is DI-agnostic. You construct `MUTS` in your own container. The README shows that consumer factory pattern.

## Boot marker is `fmt muts-v4`

On init or first emit, the library writes `fmt muts-v4`. Canary checks and CloudWatch queries can tell 4.x compact lines from 3.x pretty dumps.

Local pretty output stays behind `LOG_PRETTY`. Production default is compact.

## Node 24 is primary

`engines` is `"^22.13.0 || >=24"`. Node 24 is the primary runtime. Node 22.13+ is the floor. Node 20 is unsupported.

Services still on Lambda `nodejs20.x` migrate the runtime first. They do not get a softer `engines` field.

## Six phases to `4.0.0`

Each phase ends in a check. Nothing publishes to npm until phase 6.

1. Tooling. Done on `feat/logger-tooling` and this stack.
2. Pipeline, compact JSON, boot marker, and `LOG_PRETTY`. Done on `feat/logger-pipeline-json`.
3. Whole-tree redaction. Org filters on by default. In progress on `feat/logger-redaction`.
4. AsyncLocalStorage context. Child loggers inherit filters and adornments.
5. `MUTS` sugar, slimmer factory, and the Metrics facade.
6. Optional Pino peer. README and standards finalized. Publish `4.0.0`.

Canary one Authvia service against compact JSON and the boot marker before any fleet bump.

## Risks to price

Compact JSON breaks Insights queries and metric filters that assume pretty multiline output. The canary and the migration notes exist to catch those queries.

Whole-tree redaction drops fields that used to leak through `msg` and `err`. Specs cover those paths. The changelog names the denylist.

A required Pino dependency would add weight to every Lambda. The optional peer avoids that. Measure cold start when the peer is present.

## Ask of leadership

1. Multi-signal facade in this package, plus greener 4.x breaks.
2. Node 24 primary and a 22.13+ floor.
3. Optional peer emit engine, and zero required runtime deps when the peer is absent.
4. Metrics ship thin. Traces and audit are contracts. 4.0 does not include full backends for those two.
5. Prereleases on `v4-beta` under npm dist-tag `beta` only. Promote metadata `4.0.0` to `master` / `latest` after canary soak. Never publish a prerelease as `latest`.

## Where the work sits

Docs redesign is folded into `v4-beta`. Phase 1–3 code is on that branch. A wiki mirror is optional.
