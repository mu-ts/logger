# Logging Standards for Microservices

**Status:** Draft v2 (replace Confluence v1)  
**Applies to:** Authvia TypeScript microservices on AWS Lambda  
**Logger:** `@mu-ts/logger` only. Do not use `console.*` for application logs.  
**Replaces:** Logging Standards v1 (2025-01-23)  
**Confluence target:** [Logging Standards for Microservices](https://authvia.atlassian.net/wiki/spaces/DEV/pages/2259288076/Logging+Standards+for+Microservices)  
**Related:** [Logger modernization plan](./modernization-plan.md)

This page is the org reference for what to log, which level to use, and how to keep CloudWatch cheap and useful. It is not a tutorial for `@mu-ts/logger` APIs.

## Goals

1. Reconstruct a request or payment from logs without raising `LOG_LEVEL`.
2. Keep ERROR-class failures actionable for on-call.
3. Control CloudWatch ingest cost with sparse events, compact JSON, sampling, and metrics.
4. Prevent PCI, secrets, and PII from entering logs.

## Signal ownership

Use the right signal. Do not put everything in logs.

| Signal | Use for | Examples |
|--------|---------|----------|
| **Logs** | Discrete decisions and failures with context | Outcome of a settle attempt, provider give-up, degraded path |
| **Metrics** | Rates, counts, latency, saturation | Retry count, 5xx rate, duration, pool utilization |
| **Traces** | Request path across services | Handler → DynamoDB → provider HTTP |
| **Audit store** | Compliance-grade history | Immutable payment or consent records |

Retries, health checks, and high-frequency success counts belong in metrics first. Logs explain the exception cases.

## Log levels

Levels in `@mu-ts/logger`, lowest to highest:

`trace` → `debug` → `info` → `warn` → `error` → `fatal`

A logger set to a level emits that level and everything above it.

### Level meanings

| Level | When to use | Prod |
|-------|-------------|------|
| **ERROR** | The operation failed, or money-movement safety is uncertain. A human should investigate. Log **once** at the boundary that owns the failure. Include the `Error` when you have one. | Always on |
| **WARN** | The request succeeded in a degraded way, a last-resort path ran, or a defined threshold was crossed. Not a page by default. | Always on |
| **INFO** | Sparse business or system event. Intent, key ids, and outcome. **One or a few lines per invocation.** | Always on |
| **DEBUG** | Flow and diagnosis for developers. Branch choices, non-sensitive params, intermediate state. | Off, or sampled / request-scoped |
| **TRACE** | Large or sensitive-adjacent payloads. Full bodies, big lists, deep graphs. Always behind `isTrace()`. | Never, except single-request override |
| **FATAL** | Do not choose this for new code. Treat as ERROR plus a metric or page for process-wide corruption or double-charge risk. Keep the method only for library compatibility. | Prefer ERROR + alarm |

### On-call test

If nobody should open a ticket or look at the line, it is not ERROR.

### Do not use levels this way

| Anti-pattern | Do this instead |
|--------------|-----------------|
| ERROR at every layer that catches and rethrows | ERROR once at the owning boundary |
| WARN on every retry attempt | Metric for attempts; WARN or ERROR on final failure or threshold |
| INFO on every function entry and exit | One INFO outcome (or a trace span) |
| DEBUG as the default style for all functions | DEBUG only while diagnosing |
| FATAL because the failure “feels serious” | ERROR + metric + alarm |

## When to log

Log when at least one of these is true:

1. **Outcome.** The invocation or domain operation finished (success or failure) with ids.
2. **Decision.** You took a non-obvious path (fallback provider, skip step, circuit open).
3. **Failure.** The owning boundary failed the operation.
4. **External give-up.** Downstream calls exhausted retries or returned a hard failure.
5. **Risk.** Auth, PCI-adjacent handling, or money-movement safety is involved.

Do not log when:

- The line would repeat in a hot loop with no new fields.
- You would dump a live HTTP client, SDK client, Axios response, or raw Lambda `event`.
- The value is a rate or count that belongs in a metric.
- The content is PCI, secrets, tokens, passwords, or full PII records.
- You already logged the same failure at an outer boundary.

## Environment defaults

| Environment | Default `LOG_LEVEL` | Notes |
|-------------|---------------------|--------|
| **Production** | `info` | Sparse INFO only. DEBUG off unless sampled or temporarily raised under Steward process. |
| **Integration** | `debug` or `info` | Prefer `debug` for diagnosis. INFO events must stay as cheap as in production. |
| **Local** | `debug` | Full flow is fine. |

### Rules

- IaC owns the deployed default. Do not bake a permanent prod override into application code.
- Temporary verbosity for an incident is normal operations. Prefer request-scoped or sampled DEBUG. Prefer a Steward time-box with automatic revert over a standing fleet change.
- Unauthorized **standing** prod level changes remain a security issue. Incident debug is not malicious.
- CI and IaC should enforce prod defaults and redaction. They should not invent a second vocabulary of levels for integration.

## Mandatory context

Bind these at handler entry so they appear on every log line (AsyncLocalStorage, adornments, or child bindings once the logger supports them):

| Field | Required | Purpose |
|-------|----------|---------|
| `awsRequestId` | Yes | Join to Lambda platform logs and X-Ray |
| Correlation or trace id | Yes | Join across Lambdas, SNS, SQS, Step Functions |
| `service` | Yes | Service name |
| `environment` | Yes | `production`, `integration`, etc. |
| Business id | When known | AVID, transaction id, conversation id, merchant id, idempotency key |

If you cannot join service A’s ERROR to service B’s INFO for the same payment, context is incomplete.

## Efficiency

Cost control is how expensive each line is, not deleting INFO.

1. **Sparse INFO.** Prefer one outcome line over entry/exit chatter.
2. **Compact JSON.** Production output is one JSON object per line. No pretty-print indent.
3. **Retries → metrics.** Emit a counter. Log the final failure or a threshold breach.
4. **Sample high-volume success.** Always keep ERROR. Sample routine success INFO on hot paths when volume hurts (for example health checks).
5. **Retention.** Set explicit retention on every log group. Example starting point: production 30–90 days, integration shorter. Do not leave retention as Never expire.
6. **Payload caps.** Prefer ids and counts in `data`. Cap serialized size. Use approved serializers for downstream errors (status, provider request id, duration, safe message).
7. **Lambda platform controls.** Align application log configuration with these defaults where Advanced Logging Controls are in use. Avoid double-encoding nested JSON blobs.

## Message and field conventions

### Call shape

Use `@mu-ts/logger` structured calls:

```typescript
logger.info('settle()', 'provider accepted', { avid, provider, outcome: 'accepted' });
logger.error('settle()', 'provider failed', err, { avid, provider, attempt });
```

Until the logger accepts explicit `func` fields, keep the transitional `functionName()` string so CloudWatch queries on `$.func` keep working.

### Message text

- Describe what happened or is about to happen in plain language.
- Prefer a stable event idea in the message or fields (`provider accepted`, `mapping missing`).
- Do not require `-->` or `<--` entry/exit markers.
- Do not require a DEBUG log on every function entry.

### Data

- Log only fields the code used. Destructure first.
- For arrays and large collections, log the **count**, not the full list.
- Full objects and bodies only under `isTrace()`, and never in production except a single-request override.
- Never pass live Axios responses, SDK clients, request objects with circular refs, or raw Lambda events into the logger.

### Errors

```typescript
logger.error('settle()', 'provider failed', err, { avid, provider });
```

Pass the `Error` instance so type, message, and stack survive. Do not log only `err.message` when you have the object.

## Security and PCI

- **Never** log PAN, track data, CVV, full account or routing numbers, passwords, shared secrets, bearer tokens, or `authorization` header values.
- Near payment methods, log **ids only**, not full records.
- Register org redaction filters by default (`CreditCardLoggerFilter`, `SensitiveNameLoggerFilter`, and any successor denylist). Do not treat redaction as optional per service.
- Treat accidental PCI or secret material in logs as a **security incident**, not a style miss.
- DEBUG and TRACE can still leak. Raising verbosity does not relax PCI rules.

## Incident debug

When you need more detail in production:

1. Prefer request-scoped or sampled DEBUG if available.
2. Otherwise use a Steward-approved, **time-boxed** level raise with automatic revert.
3. Keep TRACE off unless you are inspecting one request and have confirmed no PCI in the payload path.
4. Revert when the incident ends.

## Anti-patterns

| Do not | Why |
|--------|-----|
| Prod `LOG_LEVEL=warn` as the org default | Hides the payment timeline; turns retries into the main stream |
| `logger.debug` on every function entry | High cost, low signal; unsafe when DEBUG is enabled |
| WARN on every retry | Noise and cost; use metrics |
| ERROR in every catch that rethrows | Duplicate alarms; log once at the owner |
| Pretty-printed multiline JSON in prod | Inflates CloudWatch ingest for no query gain |
| Logging full provider or Axios payloads | Circular refs, PCI risk, size |
| Leaving AWS request id as “nice to have” | Blocks cross-service forensics |

## Quick examples

**Good (sparse INFO outcome):**

```typescript
logger.info('settle()', 'payment settled', {
  avid,
  merchantId,
  provider,
  outcome: 'settled',
});
```

**Good (ERROR at owning boundary):**

```typescript
try {
  await provider.capture(input);
} catch (error: unknown) {
  this.logger.error('settle()', 'capture failed', error, { avid, provider });
  throw error;
}
```

**Good (degraded success):**

```typescript
logger.warn('settle()', 'primary provider unavailable, used fallback', {
  avid,
  primary,
  fallback,
});
```

**Bad (control-flow noise):**

```typescript
logger.debug('settle()', '-->');
// ... work ...
logger.debug('settle()', '<--');
```

**Bad (retry spam):**

```typescript
logger.warn('settle()', 'retrying', { attempt }); // every attempt
```

## Related

- Package: `@mu-ts/logger`
- Modernization plan: [modernization-plan.md](./modernization-plan.md)
- PSA (historical): [PSA: Logging Standards for Microservices](https://authvia.atlassian.net/wiki/spaces/DEV/blog/2025/01/23/2260500481/PSA+Logging+Standards+for+Microservices)
- Core microservice baseline: structured logging through `@mu-ts/logger` only; never `console.*`; never log secrets or PII

## Changelog

| Version | Date | Summary |
|---------|------|---------|
| 2 | TBD | Sparse INFO in prod; mandatory correlation; ERROR = actionable; drop entry/exit ceremony and Fatal-as-policy; efficiency and redaction defaults |
| 1 | 2025-01-23 | Initial levels, prod WARN, formatting and PCI notes |
