# Changelog

All notable changes to this project are documented here.

## [4.0.0-beta.2] — 2026-09-01

Prerelease on the `v4-beta` line. Published only under the npm dist-tag **`beta`**. It does not update `latest`.

### Install (canary)

Pin an exact version. Do not float on `@beta` alone in a payment-path service:

```bash
npm install -E @mu-ts/logger@4.0.0-beta.2
```

### Added

- `LoggerService.refreshSampling()` and `LoggerService.isDebugSampled()` for `LOG_SAMPLE_RATE` (float in `[0, 1]`; missing or invalid is `0`). One decision per invocation window. Call refresh at Lambda handler entry. Sampling can elevate `debug()` when the logger level is `info`. It never elevates `isTrace()`.
- `LOG_MAX_BYTES` caps a sealed compact JSON line after redaction. Over-size lines set `_truncated: true`, drop `data`, then shorten `msg`, then emit a minimal envelope. Size is UTF-8 bytes.

### Changed

- `@inOut` and `@duration` are deprecated. They stay exported. The first factory call of each warns once per process.
- README and logging-standards document Lambda Advanced Logging Controls. Align `applicationLogLevel` with `LOG_LEVEL` (production `info`). Prefer ALC text mode to avoid double-encoding a JSON console line.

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
