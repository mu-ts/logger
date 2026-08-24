# `@mu-ts/logger` modernization plan

**Audience:** CTO / lead architect  
**Status:** Phase 1 (tooling) on `feat/logger-tooling`; logger behavior unchanged  
**Package:** `@mu-ts/logger` `3.2.3` (GitHub [`mu-ts/logger`](https://github.com/mu-ts/logger))  
**Related:** [Logging standards v2 draft](./logging-standards-v2.md)

---

## 1. Problem

`@mu-ts/logger` is the shared logging facade across Authvia services. It still works, but it lags current practice in ways that cost money and on-call time:

1. **Emit.** Pretty-printed multiline JSON to CloudWatch. Higher ingest cost, weaker Insights queries.
2. **Safety.** Redaction only touches leaf values under `data`. `msg` and `err` can leak PCI-adjacent content. Filters are easy to miss.
3. **Context.** No request-scoped correlation (`awsRequestId`, trace/correlation id). Child loggers drop filters and adornments.
4. **Platform.** Tooling and CI targeted EOL Node lines (16/18/20). GitHub Actions were outdated; Travis was leftover. No GitLab CI on this remote.

The library’s **org value** (stable `LoggerService.named()`, `LOG_LEVEL` grammar, filters, factory seam) is still worth keeping. The **implementation** should not be.

---

## 2. Goals

| Goal | Success look |
|------|----------------|
| Keep fleet migration cheap | Same import path and call surface across services |
| Cut CloudWatch cost / noise | Compact single-line JSON; sparse INFO; retries as metrics (org standard) |
| Raise safety | Whole-event redaction by default; mandatory correlation fields |
| Modern runtime | Node **24** primary, **22.13+** floor; no Node 20 (EOL 2026-04-30) |
| Maintainable core | Pipeline: fold → enrich → redact → emit; **Pino** as emit engine |

### Non-goals

- Forcing services to import Pino or Powertools directly
- Rewriting every Authvia call site
- Making Powertools the shared default backend
- Blocking library work on Confluence publish (parallel track)

---

## 3. Recommended approach

**Greenfield internals behind a stable public API.**

```text
Service code
  → @mu-ts/logger (unchanged API)
      → fold args → enrich (ALS/bindings) → redact (whole tree) → emit (Pino)
  → stdout / CloudWatch
```

| Layer | Owner |
|-------|--------|
| API, `LOG_LEVEL`, org filters, mocks | `@mu-ts/logger` |
| Serialization, children, hot path | **Pino** |
| Lambda context, sampling ideas | Facade (steal from Powertools; do not depend on it by default) |

**Why not evolve `ConsoleLogger` forever?** Fold, redact, and emit are fused today. Putting Pino behind the current factory without a pipeline split recreates the product inside another class.

**Why not raw Pino in every service?** Large migration, loses Authvia `LOG_LEVEL` and filter policy, inconsistent field shapes.

**Semver:** Publish the behavior break as **`4.0.0`** (compact JSON breaks pretty-multiline assumptions). Phase 1 tooling alone should **not** get a patch npm publish; fold engines + wire format into one major release.

---

## 4. Org logging standards (parallel)

Existing page: [Logging Standards for Microservices](https://authvia.atlassian.net/wiki/spaces/DEV/pages/2259288076/Logging+Standards+for+Microservices) (v1, Jan 2025).

**Recommendation:** refresh to v2. Full draft: [logging-standards-v2.md](./logging-standards-v2.md).

Main policy shifts:

- Production default **`INFO`**, but **sparse** (one or few business events per invocation), not “WARN only”
- **ERROR** = actionable; retries → metrics, not WARN spam
- Mandatory correlation on every line
- Drop required function entry/exit / `-->` ceremony
- Treat FATAL as ERROR + alarm for policy purposes
- Incident DEBUG: audited/time-boxed or request-scoped, not “malicious”

Library work enforces mechanics. Standards guide human behavior. They can ship on independent schedules.

---

## 5. Delivery plan

| Phase | Branch / PR | Outcome | Publish? |
|-------|-------------|---------|----------|
| **1** | `feat/logger-tooling` | Vitest 4, ESLint 10, Node 22/24 GHA, drop Travis | No (keep `3.2.3`) |
| **2** | `feat/logger-pipeline-json` | Internal `LogEvent`; compact JSON; `LOG_PRETTY` local-only | Bundle into 4.0 |
| **3** | `feat/logger-redaction` | Whole-tree redaction; expanded denylist | Bundle into 4.0 |
| **4** | `feat/logger-context` | ALS / Lambda bind; inheriting `child()` | Bundle into 4.0 |
| **5** | `feat/logger-pino` | Pino default emit | Bundle into 4.0 |
| **6** | `feat/logger-polish-4.0` | Structured duration; decorator policy; README; **`4.0.0`** | **Yes** |

**Canary:** After Phase 2 (or with a 4.0.0 RC), one Authvia service validates CloudWatch Insights against compact JSON before fleet bump.

**CI hosting:** Stay on **GitHub Actions** for this remote. No GitLab pipeline exists today; add only if the repo moves.

---

## 6. Node and CI (verified)

| Line | Status (2026-08) | Our stance |
|------|------------------|------------|
| Node 20 | EOL 2026-04-30 | **Do not** support |
| Node 22 | Maintenance LTS → EOL 2027-04-30 | Supported floor |
| Node 24 | Active LTS → EOL 2028-04-30 | Primary |

`engines`: `"^22.13.0 || >=24"`. Services still on Lambda `nodejs20.x` need a **runtime migration**, not a softer logger engines field.

---

## 7. Risk and mitigation

| Risk | Mitigation |
|------|------------|
| Insights / metric filters assume pretty JSON | Major version + migration notes; canary service |
| Stricter redaction surprises teams | Specs for `msg`/`err`; changelog; Steward review for opt-out |
| Pino bundle/cold start | Measured dependency; thin console for tests |
| Engines drop breaks old CI | Honest engines + 4.0; Authvia moving to 22+ |
| Scope creep (Powertools, OTel export) | Optional later; correlation first |

---

## 8. Cost / benefit

**Cost.** One library stack (~6 PRs), one major release, canary + gradual `package.json` bumps. No fleet rewrite of log call sites.

**Benefit.** Lower CloudWatch ingest for the same signal, queryable single-line JSON, enforceable redaction and request correlation, supported Node/tooling, one facade Authvia already knows.

---

## 9. Ask of leadership

1. **Approve** stable-API + greenfield-internals + Pino emit (not Powertools-as-default, not public API rewrite).
2. **Approve** Node 24/22 engines and no Node 20 support on the next major.
3. **Approve** Confluence standards v2 direction (sparse INFO in prod; ERROR = actionable).
4. **Confirm** release cadence: no npm publish until **`4.0.0`** (tooling merges without a version bump).

---

## 10. Current status

- Investigation and architecture decisions complete
- Org standards v2 draft in this repo ([logging-standards-v2.md](./logging-standards-v2.md))
- Phase 1 branch `feat/logger-tooling` (Vitest/ESLint/GHA; 116 tests); push/PR when credentials available

**Next engineering step:** open Phase 1 PR, then Phase 2 (pipeline + compact JSON).
