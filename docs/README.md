# Sharing these docs

These drafts live in this repo. **The repo is canonical.** Confluence is an optional wiki mirror if Steward wants one. It is not required for the standard to be valid.

| Doc | File | For |
|-----|------|-----|
| Package how-to | [../README.md](../README.md) | Install, `LoggerService.named()`, filters, 4.x migration notes |
| Modernization plan | [modernization-plan.md](./modernization-plan.md) | CTO / architect review; MUTS facade and 4.x direction |
| ADR 0001 emit engine | [adr/0001-emit-engine.md](./adr/0001-emit-engine.md) | Console-only emit decision, Pino removal, and PCI sink rule |
| Logging standards v2 | [logging-standards-v2.md](./logging-standards-v2.md) | Org logging policy (levels, correlation, signal ownership) |
| Sharing guide | [README.md](./README.md) | How to distribute these drafts |

## Share options

1. **Slack / email.** Attach the `.md` files or paste excerpts.
2. **GitHub.** Link files on your branch:
   - `https://github.com/mu-ts/logger/blob/<branch>/docs/modernization-plan.md`
   - `https://github.com/mu-ts/logger/blob/<branch>/docs/logging-standards-v2.md`
3. **Local.** Open the files in the editor from `docs/`.

## Optional Confluence mirror

If Steward wants a wiki copy, paste into the existing [Logging Standards for Microservices](https://authvia.atlassian.net/wiki/spaces/DEV/pages/2259288076/Logging+Standards+for+Microservices) page (Markdown macro or paste). Link to the modernization plan from a child page or comment. This step does not gate approval or validity of the repo drafts.

## Suggested Slack blurb

```text
Two drafts for review (canonical in mu-ts/logger repo):

1) @mu-ts/logger modernization (multi-signal MUTS.logger / MUTS.metrics, zero dependencies, Node 24/22, phased 4.0.0)
   → docs/modernization-plan.md

2) Logging standards v2 (sparse INFO, ERROR = actionable, logs vs metrics vs traces vs audit)
   → docs/logging-standards-v2.md

Ask: approve multi-signal facade + greener 4.x breaks + Node engines + beta canaries on dist-tag beta (exact pin) before promoting 4.0.0 to latest.
```
