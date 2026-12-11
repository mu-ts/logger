# Changelog

All notable changes to this project are documented here.

## [Unreleased]

## [4.0.0-beta.14] — 2026-12-11

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Fixed

- Org `SensitiveQueryLoggerFilter` (#53): nested free-form secrets no longer leave a duplicate `>>> REDACTED <<<` in the output. Nested secrets after `?` / `&` / `#` in prose are rescanned. Spaced compound query names (for example `api key=` / `login password =`) redact without quadratic whitespace collapse. Base64 padding (`==`) no longer fail-opens free-form value scans across the equals.

### Docs

- Pin guidance and modernization plan tip track `4.0.0-beta.14`.

## [4.0.0-beta.13] — 2026-12-10

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Fixed

- `buildStatement` / `safeFieldString` no longer throw when a logged value’s `toString` getter is hostile (#46).
- Org `SensitiveQueryLoggerFilter` redacts credential query/form params and Authorization Bearer/Basic tokens in string leaves (#47). Space-prefixed free-form assignments are covered (#50). Query names normalize against the shared SensitiveName set (plus Amz presign params); nested `?secret=` inside non-sensitive values is rescanned (#51).
- Published `.d.ts` keeps `@deprecated` on `Logger.start` / `Logger.stop` and the decorators (`removeComments: false`) (#49).

### Docs

- `@inOut`, `@duration`, and `Logger.start` / `Logger.stop` stay deprecated in 4.0 and are planned for **removal in 5.0**. Prefer sparse INFO and `MUTS.metrics()`.
- `Logger` interface JSDoc no longer points callers at `@duration` (#48).

## [4.0.0-beta.12] — 2026-12-05

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Changed

- **Breaking for Node 22:** Node engines are `^24.0.0 || >=26`, the same range as `@mu-ts/endpoints` 4. Node 22 is no longer supported. Node 24 is the floor and the primary runtime. Node 26 stays supported.
- CI tests on Node 24 and 26.

### Docs

- README and modernization plan quote the new engines range.

## [4.0.0-beta.11] — 2026-12-04

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Changed

- Node engines: `^22.13.0 || ^24.0.0 || >=26`. Node 26 is supported. Node 25 is no longer allowed. Node 24 stays primary and Node 22.13+ stays the floor.
- CI tests on Node 22, 24, and 26.

### Docs

- README and modernization plan quote the new engines range.

## [4.0.0-beta.10] — 2026-12-04

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Added

- Optional `traceId` on request context and every sealed log line when bound. `MUTS.runFromLambda` sets it from `_X_AMZN_TRACE_ID` when present.
- `MUTS.runFromLambda(event, lambdaContext, fn, overrides?)` fills `awsRequestId`, `service` (`SERVICE` or `SERVICE_NAME`), `environment` (`ENVIRONMENT` or `STAGE` when it is `development` | `integration` | `production`), and `traceId`. Does not read authorizer claims or bodies.
- `LOG_BOOT=0` (also `false` / `no`) suppresses the first-emit boot marker.

### Docs

- README: `runFromLambda`, `traceId`, `LOG_BOOT`, and `fmt`-last key order.
- Modernization plan tip: integration line is `4.0.0-beta.10`; Pino peer is gone; soak then promote.

## [4.0.0-beta.9] — 2026-12-03

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Changed

- Emitted JSON key order puts the human fields first and the format stamp last: `clazz`, `name`, `func`, `msg`, `data`, other fields, `at`, `fmt`. Lines now start with the class or logger name instead of `"fmt":"muts-v4"`, so they are easier to scan in CloudWatch. The fields and values are unchanged. Anything that matched the `{"fmt":"muts-v4"` line prefix must match the `"fmt":"muts-v4"` key instead. The boot marker and the `LOG_MAX_BYTES` truncation fallback use the same `fmt`-last order.

## [4.0.0-beta.8] — 2026-12-03

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

Tooling and release process, plus one runtime change: the optional Pino sink is removed.

### Removed

- Optional `pino` peer dependency, `PinoEmitSink`, and `LOG_EMIT_ENGINE`. The sink never ran under Lambda JSON logging, was slower than `console.log` in a local benchmark, was invisible to esbuild bundles, and its `^9.0.0` peer range failed `npm install` on projects using Pino 10. The library now has no runtime or peer dependencies. `LOG_EMIT_ENGINE` is ignored, so anyone who set it to `pino` on a beta gets console emit with no warning. `EmitSink` and `ConsoleEmitSink` stay. See ADR 0001.

### Changed
- Dev tooling moved to the shared floors: Vitest and `@vitest/coverage-v8` 5.1, ESLint 10.16, typescript-eslint 8.74, `@tsconfig/node24` 24.0.6. `npm audit` reports 0 findings.
- Publishing uses npm trusted publishing (GitHub OIDC) with provenance. The `npm_token` secret is no longer read. The workflow now runs when a release is `published` (draft releases included), checks the release tag against `package.json`, lints, and runs `check-pack` (publint and Are The Types Wrong) after the build. CI runs `check-pack` on every push and pull request.
- `package.json` declares `license: MIT` (replaces the deprecated `licenses` array). `clean` and `clean-all` remove only what the build and tests generate (`lib`, `coverage`, `*.tgz`, plus `node_modules` for `clean-all`).
- Vitest 5 config standard: `vitest.config.mts`, coverage reporters `text` (skip empty), `cobertura`, `json` (no `html`), baseline coverage excludes, thresholds set to the measured floor, `.vitest/` gitignored. JUnit stays at `coverage/junit.xml`.
- `eslint-plugin-import-x` 4.18 reordered imports in four `src/emit` files. Order only.

## [4.0.0-beta.7] — 2026-09-02

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Changed

- Under Lambda `AWS_LAMBDA_LOG_FORMAT=JSON`, the console sink passes one canonical object to `console.*` so ALC nests muts-v4 under `message` (not an escaped JSON string). Kill switch: `LOG_ALC_OBJECT=0`. `LOG_PRETTY` is a no-op on that path.
- `serializeStatement` returns `{ line, value }`. Boot marker writes through the same sink path as application lines.
- `MUTS.metrics()` emits EMF via `process.stdout.write` so `_aws` stays extractable under ALC JSON.
- `LOG_EMIT_ENGINE=pino` with ALC JSON falls back to console with one warning (Pino cannot nest ALC `message`).
- ADR 0001 amended: TEXT parity only; ALC object emit is console-only.

### Docs

- README: request timeline, three clocks, noise taxonomy, dual-shape Insights notes (`message.fmt` vs string `message`).

### Install (canary)

```bash
npm install -E @mu-ts/logger@4.0.0-beta.7
```

Optional Pino peer (opt-in emit only; not used under ALC JSON):

```bash
npm install -E @mu-ts/logger@4.0.0-beta.7 pino@^9
```

## [4.0.0-beta.6] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Fixed

- False-positive PAN redaction on UUID-shaped `awsRequestId` and `correlationId`. Context id fields skip value-based card scanning; hyphenated and separated-digit PAN patterns are tightened so UUID substrings no longer match.

### Install (canary)

```bash
npm install -E @mu-ts/logger@4.0.0-beta.6
```

Optional Pino peer (opt-in emit only):

```bash
npm install -E @mu-ts/logger@4.0.0-beta.6 pino@^9
```

## [4.0.0-beta.5] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Install (canary)

```bash
npm install -E @mu-ts/logger@4.0.0-beta.5
```

Optional Pino peer (opt-in emit only):

```bash
npm install -E @mu-ts/logger@4.0.0-beta.5 pino@^9
```

### Added

- Optional `pino` peer emit engine via `LOG_EMIT_ENGINE=pino`. Default remains console (`LOG_EMIT_ENGINE=console` or unset). Console is the recommended default on Lambda.
- `EmitSink` composition: one `ConsoleLogger`, pluggable `ConsoleEmitSink` or `PinoEmitSink`. Pino sink writes pre-serialized lines through `pino.destination({ sync: true })` only; it does not call `pino.info(obj)` or use Pino redact/serializers.
- ADR [docs/adr/0001-emit-engine.md](docs/adr/0001-emit-engine.md) documents emit-engine decision, Pino feature inventory, and PCI sealed-sink rule.
- Extracted `buildStatement` / `serializeStatement` in `src/emit/statement.ts`.

### Fixed before publish

- When `LOG_EMIT_ENGINE=pino` and the peer is not installed, emit falls back to console with one warning per process.

## [4.0.0-beta.4] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**.

### Install (canary)

```bash
npm install -E @mu-ts/logger@4.0.0-beta.4
```

### Added

- `MUTS.logger()` as an alias for `LoggerService.named()`.
- `MUTS.metrics()` writes thin EMF count lines to stdout. Allowlisted dimensions: `service`, `environment`, `name` (from ALS context and the component name). Optional env `METRICS_NAMESPACE` overrides the CloudWatch namespace (slashes allowed, e.g. `Authvia/Payments`).

### Fixed before publish

- Reject EMF metric names that collide with `_aws` or dimension keys (`name`, `service`, `environment`).
- Validate `METRICS_NAMESPACE` with a CloudWatch namespace charset; fall back to the component name with one warning when invalid.
- Allow digit-leading metric names such as `5xx.rate`.
- `MUTS.resetMetricsForTests()` clears the metrics cache in specs.

## [4.0.0-beta.3] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**. It does not update `latest`.

### Install (canary)

```bash
npm install -E @mu-ts/logger@4.0.0-beta.3
```

### Added

- `MUTS.run()` binds AsyncLocalStorage request context for one invocation. Fields `awsRequestId`, `correlationId`, `service`, and `environment` merge onto every log line.
- Request-scoped DEBUG sampling. `MUTS.run()` rolls one `LOG_SAMPLE_RATE` decision per invocation. `isDebugSampled()` reads the ALS store first, then falls back to the legacy process-wide window from `refreshSampling()`.
- ALC JSON mode matrix specs. Emitted lines stay parseable JSON (not double-encoded strings).

### Fixed before publish

- Legacy `refreshSampling()` state no longer leaks DEBUG elevation after `MUTS.run()` exits or across warm invocations.
- Redaction failure and `LOG_MAX_BYTES` minimal envelopes keep bound context fields.
- Context string fields are bounded to 256 UTF-8 bytes at `MUTS.run()` bind time.

### Changed

- `LoggerService.refreshSampling()` updates the current ALS store when called inside `MUTS.run()`. Prefer `MUTS.run()` at handler entry.
- DEBUG sampling uses `crypto.randomBytes` via `randomUnitFloat()` instead of `Math.random()`.
- README documents the Lambda handler wrapper pattern.

### Not yet in this beta

- `MUTS.logger()` / `MUTS.metrics()` facade (still coming in 4.0).
- Optional Pino peer emit engine.

## [4.0.0-beta.2] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**. It does not update `latest`.

### Install (canary)

Pin an exact version. Do not float on `@beta` alone in a payment-path service:

```bash
npm install -E @mu-ts/logger@4.0.0-beta.2
```

### Added

- `LoggerService.refreshSampling()` and `LoggerService.isDebugSampled()` for `LOG_SAMPLE_RATE` (float in `[0, 1]`; missing or invalid is `0`). One decision per invocation window. Call refresh at Lambda handler entry. `isDebugSampled()` is fail-closed. It does not roll on read. Sampling elevates `debug()` when the logger level is `info` (or more verbose). It does not elevate at `warn` or stricter, and it never elevates `isTrace()`.
- `LOG_MAX_BYTES` caps the emitted line after redaction. Measurement uses the same serializer as console, including `LOG_PRETTY`. Over-size lines set `_truncated: true`, drop `data`, strip `err` and `errs` stacks, shorten `msg`, then emit a minimal envelope, then a `{"_truncated":true}` floor. Size is UTF-8 bytes of the written string.

### Changed

- `@inOut` and `@duration` are deprecated. They stay exported. The first factory call of each warns once per process. `@inOut` logs entry and exit metadata only. It never logs argument or result values.
- README and logging-standards document Lambda Advanced Logging Controls. Level filtering requires `LogFormat: JSON`. AWS does not double-encode logs that are already JSON. Production default is `LOG_LEVEL=info` and ALC `applicationLogLevel=INFO` when you are not sampling. When `LOG_SAMPLE_RATE > 0`, ALC must allow DEBUG or sampled `console.debug` lines are dropped.

### Fixed before publish

- `isDebugSampled()` no longer lazy-rolls on first read.
- `LOG_MAX_BYTES` no longer measures compact `JSON.stringify` while emit may be pretty.
- ALC guidance no longer prefers text mode to avoid double-encoding.

### Not yet in this beta

- `MUTS.logger` / `MUTS.metrics` facade (still Coming in 4.0).
- AsyncLocalStorage context / request-scoped sampling.
- Optional Pino peer emit engine.

## [4.0.0-beta.1] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**. It does not update `latest`.

### Install (canary)

Pin an exact version. Do not float on `@beta` alone in a payment-path service:

```bash
npm install -E @mu-ts/logger@4.0.0-beta.1
```

### Added

- `sealLogStatement` redacts the full statement, including string-like `at`, before console sees it.
- Reserved adornment keys (`level`, `name`, `fmt`, `msg`, `at`, `err`, `errs`, `data`, `func`, `clazz`) cannot overwrite the envelope.
- Buffer / typed-array values emit `[binary Nb]`. Map and Set emit size markers. Shared object refs are cloned, not treated as circular.
- Field-name matching strips non-alphanumerics then lowercases. `x-api-key`, `cookie`, `userPassword`, `clientSecret`, and `card_number` redact. `idempotencyKey`, `tokenType`, and `publicKey` do not.
- Bare digit runs redact only when Luhn-valid. Dotted PANs redact. 13-digit epoch timestamps do not.
- `publish-beta` script: `prepublishOnly` then `npm publish --tag beta`.

### Changed

- `LoggerService.named` with the same adornments JSON and extra filter count returns the cached logger. It throws only when those values differ.
- `mergeFilters` snapshots org + extra filters. `registerFilter` after `named` applies to new loggers only.
- Invalid `LOG_LEVEL` tokens fall back to `info`.
- `child()` goes through `LoggerService.named` so the composed name can pick up `LOG_LEVEL`.
- A third or later `Error` argument appends to `errs`.

### Not yet in this beta

- `MUTS.logger` / `MUTS.metrics` facade (still Coming in 4.0).
- AsyncLocalStorage context.
- Optional Pino peer emit engine.

## [4.0.0-beta.0] — 2026-08-30

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**. It does not update `latest`.

### Install (canary)

Pin an exact version. Do not float on `@beta` alone in services you care about:

```bash
npm install -E @mu-ts/logger@4.0.0-beta.0
```

### Added

- Compact single-line JSON emit by default (`fmt: muts-v4` on every line).
- Boot marker on first emit: `@mu-ts/logger ready` with `version`.
- `LOG_PRETTY=1|true|yes` for indented local output.
- Whole-tree redaction across `msg`, `err`, adornments, and `data`.
- Org CreditCard + SensitiveName filters always apply (passing `[]` does not disable them).
- `publishConfig.tag: beta` and a release workflow that refuses to put prereleases on `latest`.
- `prepublishOnly` runs clean, build, and test before publish.

### Changed

- Node engines: `^22.13.0 || >=24` (Node 20 unsupported).
- Tooling: Vitest 4, ESLint 10, TypeScript 5.9+.

### Breaking (vs 3.2.3)

- Default stdout is compact JSON, not pretty-printed multiline.
- Sensitive keys redact the entire nested value (objects and arrays), not only leaf strings.
- Second `LoggerService.named(name, …)` with filters or adornments throws; level-only changes are allowed.
- `child()` inherits parent filters and adornments; child name is `Parent.child`.

### Not yet in this beta

- `MUTS.logger` / `MUTS.metrics` facade (still Coming in 4.0).
- Optional Pino peer emit engine.
- Full metrics / traces / audit backends.

### Rollback `latest` (ops)

If a bad publish ever moves `latest`, restore 3.2.3:

```bash
npm dist-tag add @mu-ts/logger@3.2.3 latest
```

### Promote to 4.0.0 (later)

1. Validate canaries on an exact `4.0.0-beta.N` SHA.
2. Bump to `4.0.0` (no prerelease suffix) on the validated tip.
3. Remove or change `publishConfig.tag` so stable publish uses `latest`.
4. Merge to `master`, GitHub Release, publish under `latest`.

## [3.2.3]

Last stable on `latest`. Pretty-print default. No `fmt: muts-v4` stamp.
