# Filters and redaction

Filters let a consumer redact sensitive values before they hit the console.
Built-ins are `CreditCardLoggerFilter` (value shaped like a PAN/bank digits) and
`SensitiveNameLoggerFilter` (dangerous field names such as `password`).

## Sub-features

- `data-field-redaction` redacts sensitive fields and PAN-like values inside
  `data` on an emitted statement.
- `register-filter` attaches filters globally with `LoggerService.registerFilter`
  before the first `named()` for that logger name.
- `msg-path` places secrets in the string `msg` path (see Gotchas and the formal
  verify skill).

## How to get to it (user POV)

- Construct filters and pass them as the second argument to
  `LoggerService.named(config, filters)`, or call `LoggerService.registerFilter`
  before creating the logger.
- Log objects that contain payment or secret fields.
- Read the console JSON and confirm sensitive values show as `>>> REDACTED <<<`.

## Driving it with verify-logger

Preconditions:

- `verify-logger doctor` exits 0.
- Case uses a unique logger name so a cold cache receives the filters.

- **Data field redaction.** Run `verify-logger drive --feature filters-redaction --case data-field-redaction`. Exit code `0`. Result shows redaction markers, `note` still `visible`, and no raw `super-secret-password-xyz` or raw PAN left in `data`.
- **Proof.** Keep `filters-redaction/data-field-redaction.result.json` and stdout.

## Gotchas

- Filters passed to `named()` apply only when that lowercased name is first
  created. A cached logger keeps its original filters.
- On v4, `sealLogStatement` / `redactDeep` redacts the full statement tree
  (`msg`, `data`, `err`, …). The formal skill
  `verify-logger-filter-emission` covers that promise across placements.
- `LoggerService.named` always applies org CreditCard + SensitiveName filters;
  extra filters on `named(..., filters)` merge with those defaults.
- `registerFilter` is process-global; prefer per-`named` filters in isolated
  cases to avoid ordering surprises.
