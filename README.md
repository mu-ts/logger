![Node.js CI](https://github.com/mu-ts/logger/actions/workflows/nodejs.yml/badge.svg)

# @mu-ts/logger

Lightweight logger for Authvia FaaS services. JSON goes to stdout. CloudWatch collects those lines on Lambda. The bundle target is under 10k.

This page is the how-to for the package API. Level policy, what to log, and PCI rules live in [Logging standards v2](docs/logging-standards-v2.md). The leadership plan lives in [Logger modernization plan](docs/modernization-plan.md).

## Install the package

Requires Node `^24.0.0 || >=26`. Node 24 is the floor and the primary runtime. Node 26 is supported. Node 20, Node 22 and Node 25 are not supported.

**Stable (`latest`):** still `3.2.3` until 4.0.0 promotes.

**4.x beta (this branch):** install an exact prerelease. Do not float on `@beta` alone in canaries:

```bash
npm install -E @mu-ts/logger@4.0.0-beta.14
```

See [CHANGELOG.md](CHANGELOG.md) for breaking changes vs 3.2.3 and the promote checklist.

## Create a class logger

`LoggerService.named()` is the working API on 4.0.0-beta. Pass the class name so `LOG_LEVEL` can target that logger.

```ts
import { Logger, LoggerService } from '@mu-ts/logger';

export class SettleService {
	private readonly logger: Logger;

	constructor() {
		this.logger = LoggerService.named(this.constructor.name);
	}

	public async settle(avid: string, provider: string): Promise<void> {
		this.logger.info('settle()', 'provider accepted', { avid, provider, outcome: 'accepted' });
	}
}
```

A string that ends with `()` becomes `func`. The next string becomes `msg`. Plain objects become `data`. Pass an `Error` as its own argument so type, message, and stack stay on `err`.

```ts
this.logger.error('settle()', 'capture failed', error, { avid, provider });
```

`LoggerService.named('SettleService')` is the same call as `MUTS.logger('SettleService')`.

## Bind request context with MUTS.run()

Wrap each Lambda handler (or HTTP request) in `MUTS.run()`. Context fields appear on every log line. One DEBUG sample rolls per invocation.

Optional context fields: `awsRequestId`, `correlationId`, `service`, `environment`, `traceId`.

```ts
import { MUTS } from '@mu-ts/logger';
import type { Context } from 'aws-lambda';

export async function handler(event: unknown, context: Context) {
  return MUTS.run(
    {
      awsRequestId: context.awsRequestId,
      correlationId: context.awsRequestId,
      service: process.env.SERVICE_NAME ?? 'unknown',
      environment: (process.env.STAGE as 'development' | 'integration' | 'production') ?? 'development',
      traceId: process.env._X_AMZN_TRACE_ID,
    },
    async () => {
      const logger = MUTS.logger(SettleService.name);
      logger.info('settle()', 'provider accepted', { avid, provider, outcome: 'accepted' });
    },
  );
}
```

For the common Lambda case, `MUTS.runFromLambda(event, context, fn)` fills `awsRequestId` from the Lambda context, `service` from `SERVICE` or `SERVICE_NAME`, `environment` from `ENVIRONMENT` or `STAGE` (`development` | `integration` | `production` only), and `traceId` from `_X_AMZN_TRACE_ID`. Pass a fourth argument to override any field (for example `correlationId`). It does not read authorizer claims or request bodies.

```ts
export async function handler(event: unknown, context: Context) {
  return MUTS.runFromLambda(event, context, async () => {
    const logger = MUTS.logger(SettleService.name);
    logger.info('settle()', 'provider accepted', { avid, provider, outcome: 'accepted' });
  });
}
```

Legacy handlers may still call `LoggerService.refreshSampling()` at entry without `MUTS.run()`. That path keeps a process-wide sample window until you migrate.

## Set LOG_LEVEL

`LOG_LEVEL` is read from `process.env`. The first token is the default level. Later tokens set a named logger.

```text
LOG_LEVEL=info
LOG_LEVEL=info;settlerservice debug
LOG_LEVEL=info;settlerservice debug;!paymentservice warn
```

Logger names are stored lowercase. `SettleService` matches `settlerservice`.

If you need to override a level you set in code, prefix the logger name with `!`.

Set `LOG_LEVEL` before the first `LoggerService.named()` call. The package reads and caches the env grammar on first use. Changes to `process.env.LOG_LEVEL` after that have no effect.

A logger emits its own level and every level above it.

## Sample DEBUG and cap line size

| Env | Shape | Missing or invalid |
|-----|-------|--------------------|
| `LOG_SAMPLE_RATE` | Float in `[0, 1]` | `0` (no DEBUG elevation) |
| `LOG_MAX_BYTES` | Positive integer | No cap |
| `LOG_BOOT` | `0` / `false` / `no` to suppress the first-emit boot marker | Boot on (default) |

`LOG_SAMPLE_RATE` is one decision per invocation, not per line. `MUTS.run()` at handler entry rolls the sample and binds context. Legacy `LoggerService.refreshSampling()` still works without ALS. Elevation requires an explicit roll. `isDebugSampled()` does not roll on read. Until you roll, it is false even if `LOG_SAMPLE_RATE=1`.

When the window is sampled, `debug()` emits even if `LOG_LEVEL=info`. Sampling does not elevate when the logger level is `warn` or stricter. `isTrace()` stays level-gated. TRACE payloads never elevate through sampling.

`LOG_MAX_BYTES` applies after redaction to the string that is written, including pretty output when `LOG_PRETTY` is on. An over-size line sets `_truncated: true`, drops `data`, strips `err` and `errs` stacks (keeps type and message), then shortens `msg`. If it still overflows, the library emits `{ fmt, name, level, msg: '[truncated]', _truncated: true, at }`, then shortens `name`, then drops optional fields. The last resort is `{"_truncated":true}`. Caps smaller than that fallback still emit it. Size is UTF-8 bytes of the emitted line, not character length.

## Lambda Advanced Logging Controls

Lambda application log-level filtering requires `LogFormat: JSON`. Text mode does not apply `applicationLogLevel`.

When `AWS_LAMBDA_LOG_FORMAT=JSON` (set by Lambda LoggingConfig), the console sink passes **one object** to `console.*` so ALC nests muts-v4 under `message` as a JSON object, not an escaped string. Kill switch: `LOG_ALC_OBJECT=0` forces the string path. `LOG_PRETTY` is a no-op under ALC object emit (cap and emit stay compact).

Unset `AWS_LAMBDA_LOG_FORMAT` (laptop, CI, Text mode): emit stays a compact JSON **string** so stdout remains parseable (not Node `util.inspect`).

When you are not sampling, set production `LOG_LEVEL=info` and ALC `applicationLogLevel=INFO`.

When `LOG_SAMPLE_RATE > 0`, set ALC `applicationLogLevel=DEBUG`. Otherwise the platform drops sampled `console.debug` lines.

### Request timeline in CloudWatch

| Event | Role |
|-------|------|
| `platform.start` | Request start (`record.requestId`) |
| Application muts-v4 lines | Middle (`awsRequestId` / `correlationId` on every line after `MUTS.run`) |
| `platform.report` | Request end (same `requestId`, `durationMs`) |

Sort mixed platform and app lines with Insights `@timestamp`. Filter one invocation:

```sql
fields @timestamp, @message
| filter @message like /YOUR-AWS-REQUEST-ID/
| sort @timestamp asc
```

Under ALC JSON after this release, query nested fields as `message.fmt`, `message.msg`, `message.data.*`. During rollout, support both string and object `message` (older versions and TEXT mode keep a string). Prefer dual-shape filters until the fleet is on `4.0.0-beta.7+`.

### Three clocks

| Field | Writer |
|-------|--------|
| `time` | Lambda platform telemetry |
| `timestamp` | ALC application envelope |
| `at` | muts-v4 body |
| `@timestamp` | CloudWatch ingest (use this to sort) |

Do not rename muts-v4 `at`. Do not expect every event to populate both `time` and `timestamp`.

Envelope `level` comes from the console method (`trace`/`debug` → DEBUG, `fatal` → ERROR). Body `level` keeps the muts value (`trace`, `fatal`). Alarms that filter ALC envelope levels should account for that mapping.

### Noise taxonomy (prefer sparse INFO)

| Pattern | Prefer |
|---------|--------|
| Empty `-->` / `<--` entry/exit at INFO | One outcome line at the boundary |
| Per-retry WARN | Metric each try; WARN at threshold; ERROR on give-up |
| Health-check init/`-->`/`<--` at INFO | Metric or sample |
| `/path-handle()-id: Xms` INFO | `platform.report` or EMF latency |
| Duplicate ERROR up the stack | One ERROR at the owning boundary |

Full policy: [Logging standards v2](docs/logging-standards-v2.md).

## Pass data

Destructure first. Log the fields you used, not the whole object.

```ts
const { avid, merchantId, provider } = payment;
this.logger.info('settle()', 'payment settled', { avid, merchantId, provider, outcome: 'settled' });
```

For arrays, log the count. Put large or sensitive-adjacent bodies behind `isTrace()`. Never pass a live SDK client, an Axios response, or a raw Lambda `event`.

## Register filters

Org filters load automatically the first time you call `LoggerService.named()` or `registerFilter()`. You do not need to register `CreditCardLoggerFilter`, `SensitiveNameLoggerFilter`, or `SensitiveQueryLoggerFilter` yourself unless you want extras.

```ts
import { LoggerService } from '@mu-ts/logger';

// Optional: add another filter on top of the org defaults
LoggerService.registerFilter(myCustomFilter);
```

`CreditCardLoggerFilter` replaces values that look like card or bank numbers with `>>> REDACTED <<<`. It does not value-scan `awsRequestId` or `correlationId` (ids-only context fields).

`SensitiveNameLoggerFilter` redacts a value when the field name looks like `password`, `secret`, `token`, `cardNumber`, or another name on its denylist.

`SensitiveQueryLoggerFilter` rewrites credential-bearing query parameter values (`password=`, `access_token=`, `apiKey=`, …) and `Authorization` Bearer/Basic tokens inside string leaves. Host and path stay visible.

You can pass extra filters as the second argument to `LoggerService.named()`. Those filters are merged with the org defaults. Org CreditCard, SensitiveName, and SensitiveQuery filters always apply. Passing `[]` does not disable them.

After the first `named()` call for a logger name, later calls cannot change filters or adornments. They may still change the level. A second call throws when it passes a different number of extra filters than the first call, or when it passes adornments that differ from the adornments stored for that logger. A second call with the same number of extra filters returns the cached logger and keeps the filters from the first call. A second call with identical adornments returns the cached logger.

Redaction walks the whole statement: `msg`, `err`, adornments, and `data`. Sensitive field names redact the entire value, including objects and arrays (for example `authorization: ['Bearer …']`). Do not put PAN, tokens, or secrets in fields on purpose. Filters are defense in depth.

Child loggers inherit the parent adornments and apply the organization filters. Extra filters passed as the second argument to the parent's `named()` call are not copied to the child.

## Choose a level

| Level | When you use it |
|-------|-----------------|
| error | The operation failed, or money-movement safety is uncertain. Log once at the owning boundary. Pass the `Error`. |
| warn | Degraded success, last-resort path, or a threshold you defined. |
| info | Sparse outcome. Intent, key ids, result. A few lines per invocation. |
| debug | Diagnosis. Off or sampled in production. |
| trace | Large or sensitive-adjacent payloads. Always behind `isTrace()`. |
| fatal | Do not choose this in new code. Prefer error plus a metric or alarm. |

Full policy is in [Logging standards v2](docs/logging-standards-v2.md).

## Guard debug work

Build expensive objects only when the level is on.

```ts
if (this.logger.isDebug()) {
	this.logger.debug('settle()', 'mapping chosen', { mappingId, provider });
}

if (this.logger.isTrace()) {
	this.logger.trace('settle()', 'provider payload', { body });
}
```

## Record metrics

Rates, counts, and latency belong in metrics, not INFO lines. Use `MUTS.metrics()` inside `MUTS.run()` so allowlisted dimensions (`service`, `environment`, `name`) merge from context.

```ts
MUTS.run({ service: 'payments', environment: 'production', awsRequestId: context.awsRequestId }, () => {
  MUTS.metrics(SettleService.name).count('settle.retry');
});
```

Optional env `METRICS_NAMESPACE` overrides the CloudWatch namespace (slashes allowed, e.g. `Authvia/Payments`). Default is the component name passed to `metrics()`.

EMF lines go to `process.stdout.write` (not `console.log`) so CloudWatch can extract `_aws` under ALC JSON. Do not use INFO as a counter.

## Read the output

Default emit is one compact JSON object per line. Every line includes `"fmt": "muts-v4"` as the last key (human fields first: `clazz`, `name`, `func`, `msg`, `data`, then other fields, then `at`, then `fmt`). The first emit also writes a boot line so Insights can detect modern format. Set `LOG_BOOT=0` (or `false` / `no`) to suppress the boot marker.

```json
{"name":"SettleService","func":"settle()","msg":"provider accepted","data":{"avid":"av_123","cardNumber":">>> REDACTED <<<"},"level":"info","at":"2026-08-30T16:00:00.000Z","fmt":"muts-v4"}
```

Set `LOG_PRETTY=1` (or `true` / `yes`) for indented JSON on your laptop. Do not use pretty print in production. CloudWatch stores each indented statement as several lines.

npm `3.2.3` (`latest`) still pretty-prints. This beta emits compact JSON. Do not write Insights queries that assume pretty multiline output on the 4.x line.

## Skip decorators and console.time helpers

`@inOut`, `@duration`, and `Logger.start` / `Logger.stop` are **deprecated**. They stay exported in 4.0 so existing callers can migrate. They are planned for **removal in 5.0**. Do not use them on integration or production paths.

The first factory call of each decorator warns once per process. `start` / `stop` have no runtime warn; their TypeScript `@deprecated` JSDoc ships in the published `.d.ts` so IDEs flag call sites.

Entry and exit logging from `@inOut` defaults to `debug` and writes metadata only (`func`, `clazz`, `msg`, `argCount`). Argument and result values are not logged. [Logging standards v2](docs/logging-standards-v2.md) still drops that ceremony. Use sparse INFO instead.

`@duration` and `start` / `stop` use `console.time` / `console.timeEnd`. Those lines are not muts-v4 JSON. Put duration in `MUTS.metrics()` instead.

## Migrate toward 4.0

1. Prefer `MUTS.logger()` and `MUTS.metrics()` with `MUTS.run()` or `MUTS.runFromLambda()` at handler entry.
2. Rely on default org filters. Extra filters on `named()` merge with them; they do not replace them.
3. Destructure `data` and keep secrets out of fields on purpose.
4. Drive levels with `LOG_LEVEL` and class names. Use `!` only when you must override a coded level.
5. `LoggerService.named()` remains an alias for `MUTS.logger()`.
6. Expect compact JSON and `fmt: muts-v4` on modern lines. The call shape of `func`, message, and fields stays.

## Related

- [Logging standards v2](docs/logging-standards-v2.md) is the org policy for levels, correlation, and what not to log.
- [Logger modernization plan](docs/modernization-plan.md) is the leadership plan for the 4.0 internals.
- [ADR 0001 emit engine](docs/adr/0001-emit-engine.md) records the console-only emit decision and why the Pino sink was removed.
