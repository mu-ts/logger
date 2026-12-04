# Logging standards for microservices

**Status.** Draft v2. This repo is canonical.

**Applies to.** Authvia TypeScript microservices on AWS Lambda.

**Logger.** `@mu-ts/logger` only. Do not use `console.*` for application logs. Constructor and call signatures live in the [package README](../README.md).

This page explains why Authvia logs this way. It is also the lookup for levels, fields, and codes. It is not an API tutorial.

## Goals

1. Reconstruct a request or payment from logs without raising `LOG_LEVEL`.
2. Keep ERROR-class failures actionable for on-call.
3. Keep CloudWatch ingest cheap with sparse events, compact JSON, sampling, and metrics.
4. Keep PCI data, secrets, and PII out of log fields.

## Signal ownership

Use the channel that matches the question. A log line is a discrete decision or failure. A metric is a rate or count. Mixing those jobs makes Insights noisy and CloudWatch expensive.

| Signal | Authvia destination | This page |
|--------|---------------------|-----------|
| Logs | CloudWatch Logs | Yes. Levels, context, cost, and message rules live here. |
| Metrics | Time series through EMF or CloudWatch Metrics, via the `@mu-ts/logger` metrics facade | Named here. Emit counts and latency there, not as INFO spam. |
| Traces | X-Ray and CloudWatch | Pointer only. A separate standard covers traces. |
| Audit | Service-owned immutable store | Named here. Audit records do not belong in CloudWatch Logs. |

Put retries, health checks, and high-frequency success counts on metrics first. Logs explain the exception cases around those counts.

Do not treat CloudWatch Logs as an audit vault. Retention, mutability, and access controls on a log group are the wrong shape for compliance history.

## Log levels

Levels in `@mu-ts/logger`, lowest to highest:

`trace` → `debug` → `info` → `warn` → `error` → `fatal`

A logger set to a level emits that level and everything above it.

| Level | Meaning | Production default |
|-------|---------|--------------------|
| TRACE | Large or sensitive-adjacent payloads. Full bodies, big lists, deep graphs. Always behind `isTrace()`. | Off. Single-request override only after you confirm the path holds no PAN. |
| DEBUG | Developer flow. Branch choices, non-sensitive params, intermediate state. | Off, or sampled and request-scoped. |
| INFO | Sparse outcome. Intent, key ids, and result. A few lines per invocation. | On. Stay sparse. |
| WARN | Degraded success, last-resort path, or a defined threshold crossed. Include a code. Not a page by default. | On. |
| ERROR | The operation failed, or money-movement safety is uncertain. Log once at the owning boundary. Include a code and the `Error` when you have one. | On. |
| FATAL | Do not choose this in new code. Prefer ERROR plus a metric or alarm for process-wide corruption or double-charge risk. The method stays for library compatibility. | Prefer ERROR plus an alarm. |

**On-call test.** If nobody should open a ticket or look at the line, it is not ERROR.

FATAL because a failure "feels serious" trains people to ignore FATAL. Page from a metric or alarm. Keep the log at ERROR.

## When to log

Pick the level from the situation. Then write one stable line at that level.

| Situation | Level | What you write |
|-----------|-------|----------------|
| The invocation or domain operation finished | INFO | Layman outcome and the ids a colleague needs to find the work. |
| The request succeeded in a degraded way, or a defined threshold was crossed | WARN | What degraded, plus a code. |
| The owning boundary failed the operation | ERROR | What failed, plus a code, plus the `Error`. |
| You are tracing developer flow on your laptop | DEBUG | Branch choices and intermediate state. Fine in Development. |
| The payload is large or sits next to sensitive data | TRACE | Full body only behind `isTrace()`. |
| You want line-number or stack-intimate awareness | DEBUG in Development only | Never the default you ship to integration or production. |

### Chooser examples

**Outcome, INFO.** The settle path accepted the payment. One line. Ids and result. No entry chatter.

```typescript
this.logger.info('settle()', 'payment settled', { avid, merchantId, provider, outcome: 'settled' });
```

**Degraded, WARN.** The primary provider was down. Fallback ran. The request still succeeded.

```typescript
this.logger.warn('settle()', 'primary provider unavailable, used fallback', {
	avid,
	primary,
	fallback,
	code: 'ST.PV.FALLBACK',
});
```

**Owning-boundary failure, ERROR.** `settle()` owns the capture. It logs once, then rethrows. Inner helpers do not log the same failure.

```typescript
try {
	await provider.capture(input);
} catch (error: unknown) {
	this.logger.error('settle()', 'capture failed', error, { avid, provider, code: 'ST.PV.CAPTURE' });
	throw error;
}
```

**Developer flow, DEBUG.** On your laptop you may log a branch. That style does not ship as the integration default.

```typescript
this.logger.debug('mapProvider()', 'selected fallback route', { route });
```

**Large payload, TRACE.** Guard the call. Production stays off unless you override one request.

```typescript
if (this.logger.isTrace()) {
	this.logger.trace('settle()', 'provider response body', { status, requestId });
}
```

**Intimate awareness, antipattern outside Development.** Line numbers, empty markers, and "entered persist() at 214" help you locally. They are noise once the service runs with other people's code. Integration and production need the outcome, not the stack intimacy of the author.

If the line does not help reconstruct the request, do not log it at INFO or above.

## Environments

| Environment | What it is | Default `LOG_LEVEL` |
|-------------|------------|---------------------|
| Development | Your laptop | `debug`. Intimate flow is fine. |
| Integration | Authvia integration | `info`. Raise a named logger for a short investigation. Do not ship stack-intimate DEBUG as the service default. |
| Production | Production | `info`. Sparse. DEBUG off unless sampled, request-scoped, or time-boxed. |

Authvia also deploys an environment called development that is the first place code runs together, and an environment called integration that sits closer to staging or test. This page keeps those org names and treats your laptop as Development.

IaC owns the deployed default. Do not bake a permanent production override into application code.

## Mandatory context

Bind these at handler entry so they appear on every line. Some fields let you group. Some fields let you open one request.

Use `MUTS.run()` or `MUTS.runFromLambda()` at Lambda handler entry (see package README). Pass ids only in context fields. Do not put raw headers, tokens, or cookies in `correlationId`, `awsRequestId`, or `traceId`.

| Field | Required | Why |
|-------|----------|-----|
| `awsRequestId` | Yes | Pinpoint. This Lambda invocation. Join to platform logs and X-Ray. |
| `correlationId` | Yes | Join. One request across Lambdas, SNS, SQS, and Step Functions. Aggregation of the journey. |
| `traceId` | When present | Join to X-Ray / ALB (`_X_AMZN_TRACE_ID`). Optional; `runFromLambda` binds it when set. |
| `service` | Yes | Aggregation. Group or filter by which service wrote the line. |
| `environment` | Yes | Aggregation. Separate production from integration without guessing. |
| Business id | When known | Pinpoint. This AVID, transaction id, conversation id, merchant id, or idempotency key. |

If you cannot join service A's ERROR to service B's INFO for the same payment, context is incomplete.

## Cost control

Cost is how expensive each line is. Sparse INFO is not "delete INFO". A few outcome lines per invocation are how you reconstruct a payment without turning on DEBUG.

1. **Sparse INFO.** A few outcome lines per invocation. Not an entry or exit line on every function.
2. **Destructure first.** Log the fields you used. Do not pass the whole object unless you are on TRACE and you can justify the body.

	```typescript
	const { avid, merchantId, provider } = payment;
	this.logger.info('settle()', 'payment settled', { avid, merchantId, provider, outcome: 'settled' });
	```

3. **Compact JSON.** Production output is one JSON object per line. No pretty-print indent. Pretty print is a local convenience. It inflates CloudWatch ingest and breaks Insights.
4. **Retries go to metrics.** Increment a counter on each try. Log a WARN at a defined threshold. Log ERROR on the final failure.
5. **Sample high-volume success.** Always keep ERROR. Sample routine success INFO on hot paths when volume hurts, such as health checks.
6. **Retention.** Set explicit retention on every log group. A starting point is 30 to 90 days in production, shorter in integration. Do not leave retention as Never expire.
7. **Payload caps.** Prefer ids and counts in `data`. Set `LOG_MAX_BYTES` so a sealed line that still overflows drops `data`, strips `err` and `errs` stacks, then shortens `msg`, then emits a minimal envelope that keeps `awsRequestId`, `correlationId`, `service`, and `environment` when bound. The cap is the UTF-8 size of the emitted string, including pretty output.
8. **Sampled DEBUG.** Set `LOG_SAMPLE_RATE` in `[0, 1]`. Wrap the handler in `MUTS.run()` or `MUTS.runFromLambda()` at entry. That rolls one sample per invocation and binds context on every line. Legacy `LoggerService.refreshSampling()` still works for unmigrated handlers. Elevation requires an explicit roll. `isDebugSampled()` does not roll on read. Sampling can elevate `debug()` when `LOG_LEVEL=info`. It does not elevate at `warn` or stricter. It never elevates `isTrace()`.
9. **Lambda Advanced Logging Controls.** Application log-level filtering requires Lambda `LogFormat: JSON`. When `AWS_LAMBDA_LOG_FORMAT=JSON`, `@mu-ts/logger` passes one object to `console.*` so ALC nests muts-v4 under `message` (object). Stringify-then-`console.log` leaves an escaped string. Kill switch: `LOG_ALC_OBJECT=0`. Production default is `LOG_LEVEL=info` and ALC `applicationLogLevel=INFO` when you are not sampling. When `LOG_SAMPLE_RATE > 0`, ALC must allow DEBUG, typically `applicationLogLevel=DEBUG`. Otherwise Lambda drops sampled `console.debug` lines. EMF goes through `process.stdout.write`, not `console.log`. Set `LOG_BOOT=0` only when you must suppress the first-emit boot marker.

## Message text

Write a stable, layman outcome or decision at a meaningful boundary. The reader is on-call at 2 a.m. The reader is not you, staring at the line you wrote.

Good messages name the outcome in business terms. Use `payment settled`, `primary provider unavailable, used fallback`, or `capture failed`.

Ban ceremony. Do not log `instantiated the string`. Do not log empty `-->` or `<--`. Do not log "about to call the function" when the next line is the call.

Prefer one event idea you can search later. Put variance in fields (`provider`, `outcome`, `attempt`), not in a unique sentence every time.

Until the logger accepts an explicit `func` field, keep the transitional `functionName()` string so CloudWatch queries on `$.func` keep working.

## Errors and codes

Pass the `Error` instance on ERROR so type, message, and stack survive. Do not log only `err.message` when you have the object.

```typescript
this.logger.error('persist()', 'provider rejected the update', error, {
	avid,
	code: 'US.PI.412',
});
```

Put a code on WARN, ERROR, and any leftover FATAL. Shape is `SERVICE.OBJECT.REASON` in capital letters.

`US.PI.412` is user-service, PersistenceImpl, HTTP 412.

A code means one place. If another site has the same reason, add a suffix. Use `412B` or `4122`. Insights groups on `{ code: 'US.PI.412' }`. Missing codes are a habit gap in 4.0, not a hard fail.

## Incident debug

When you need more detail in production, raise verbosity for the smallest scope and put a clock on it.

1. Prefer request-scoped or sampled DEBUG when the library can bind it to one `awsRequestId` or correlation id.
2. If you must raise the named logger, open a Steward change with an expiry. Set `LOG_LEVEL` in IaC or the runtime env. The runbook reverts the same change when the clock runs out.
3. Keep TRACE off unless you are inspecting one request and you have confirmed the payload path holds no PAN.
4. Revert when the incident ends. Do not leave the fleet on DEBUG.

**Request-scoped example.** One AVID fails to settle. You enable DEBUG for that correlation id. The rest of production stays at INFO. You read branch choices for that payment, then the override expires.

**Fleet time-box example.** A class of failures needs a named logger at DEBUG for two hours. Steward records `LOG_LEVEL=info;settleimpl debug` with an end time. IaC or the runbook writes `info` back. Unauthorized standing production level changes remain a security issue. Incident debug is not a standing change.

Time-boxing is the expiry plus the revert path. A Slack thread is not a time-box.

## Anti-patterns

| Do not | Do this |
|--------|---------|
| Default production to `LOG_LEVEL=warn` | Sparse INFO keeps the payment timeline. WARN-only hides it and turns retries into the main stream. |
| `logger.debug` on every function entry, or empty `-->` or `<--` | One INFO outcome at the boundary. `@inOut` is deprecated. Do not use it on integration or production. |
| The same message in a retry loop or `for` body with no index or circumstance | Start once. Metric each try. WARN at about half of max attempts. ERROR on the final failure. |
| WARN on every retry | Metric for attempts. WARN at the threshold. ERROR when you give up. |
| ERROR in every `catch` that rethrows | ERROR once at the owning boundary. |
| Intimate DEBUG as the integration default | Laptop DEBUG can follow your stack. Integration ships outcomes. |
| Pretty-printed multiline JSON in production | Compact one-line JSON. |
| Whole payment, Axios, or SDK objects in `data` | Destructure ids. TRACE only for a justified body. |
| PAN, track data, CVV, full account numbers, tokens, or `authorization` values in fields | Primary control is do not put them in fields. Org filters such as `CreditCardLoggerFilter` and `SensitiveNameLoggerFilter` are defense in depth. Accidental PCI or secrets in logs is still an incident. |
| Leaving `awsRequestId` as optional | You cannot pinpoint the invocation without it. |

DEBUG and TRACE still leak if you put a card number in a field. Raising verbosity does not relax PCI rules.

## Examples

### Good settle

```typescript
this.logger.info('settle()', 'payment settled', {
	avid,
	merchantId,
	provider,
	outcome: 'settled',
});
```

### Bad settle

```typescript
this.logger.debug('settle()', '-->');
this.logger.info('settle()', 'instantiated the payment');
this.logger.info('settle()', 'calling provider', payment);
this.logger.debug('settle()', '<--');
```

The bad version is ceremony plus a whole object. On-call cannot tell if money moved.

### Destructuring

```typescript
const { avid, merchantId, provider } = payment;
this.logger.info('settle()', 'payment settled', { avid, merchantId, provider, outcome: 'settled' });
```

### Codes

```typescript
this.logger.error('persist()', 'provider rejected the update', error, {
	avid,
	status: 412,
	code: 'US.PI.412',
});
```

A second site with the same 412 uses `US.PI.412B` or `US.PI.4122`.

### Retry

```typescript
this.logger.info('settle()', 'starting provider retries', { avid, maxAttempts });

for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
	// 4.0: this.metrics.count('settle.retry', { provider })
	// Until then, emit the retry counter the way your service already does.
	try {
		await provider.capture(input);
		this.logger.info('settle()', 'payment settled', { avid, provider, attempt, outcome: 'settled' });
		return;
	} catch (error: unknown) {
		if (attempt === Math.ceil(maxAttempts / 2)) {
			this.logger.warn('settle()', 'half of provider attempts failed', {
				avid,
				attempt,
				maxAttempts,
				code: 'ST.PV.RETRY',
			});
		}
		if (attempt === maxAttempts) {
			this.logger.error('settle()', 'provider retries exhausted', error, {
				avid,
				attempt,
				maxAttempts,
				code: 'ST.PV.GIVEUP',
			});
			throw error;
		}
	}
}
```

Start once. Count every try on a metric (service path today, `MUTS.metrics` in 4.0). WARN near half of max. ERROR on the last failure, inside the `catch`.

### Compact versus pretty

Production is one object per line.

```text
{"level":"info","msg":"payment settled","func":"settle()","avid":"av_123","outcome":"settled"}
```

Pretty indent is for your laptop. Do not ship it to CloudWatch.

### Boot marker

A process on the modern format writes one boot line so Insights can detect it.

```text
{"fmt":"muts-v4","msg":"@mu-ts/logger ready","version":"4.0.0"}
```

Under ALC JSON, that boot payload is nested under envelope `message` as an object. Query `message.fmt = 'muts-v4'` (or parse string `message` on older / TEXT lines). See the package README for request timeline, three clocks (`time` / `timestamp` / `at` / `@timestamp`), and dual-shape Insights notes.

## Related

- [`@mu-ts/logger` README](../README.md) for package APIs
- [modernization-plan.md](./modernization-plan.md) for direction and phases
- [Logging Standards for Microservices](https://authvia.atlassian.net/wiki/spaces/DEV/pages/2259288076/Logging+Standards+for+Microservices) as an optional wiki mirror

## Changelog

| Version | Date | Summary |
|---------|------|---------|
| 2.3 | 2026-12-04 | `MUTS.runFromLambda`, optional `traceId`, `LOG_BOOT=0`. |
| 2.2 | 2026-09-02 | ALC object emit under `AWS_LAMBDA_LOG_FORMAT=JSON`. Dual-shape Insights (`message.fmt`). EMF via stdout. |
| 2.1 | 2026-09-01 | `LOG_SAMPLE_RATE` and `LOG_MAX_BYTES`. ALC filtering needs `LogFormat: JSON`. Sampling needs ALC DEBUG. `@inOut` / `@duration` deprecated. |
| 2 | 2026-08-30 | Sparse INFO as a few outcome lines. Authvia signal map. Development as local. Codes. Unique retry lines. Context why. Confluence is a mirror. |
| 1 | 2025-01-23 | Initial levels, production WARN, formatting and PCI notes. |
