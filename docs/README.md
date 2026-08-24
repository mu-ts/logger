# Sharing these docs

Two shareable drafts live in this folder:

| Doc | File | For |
|-----|------|-----|
| Modernization plan (CTO / architect) | [modernization-plan.md](./modernization-plan.md) | Leadership review, Slack/email attach, PR description |
| Logging standards v2 | [logging-standards-v2.md](./logging-standards-v2.md) | Paste into Confluence page 2259288076 |

## Quick share options

1. **Slack / email.** Attach both `.md` files, or paste the CTO plan body.
2. **GitHub.** After `feat/logger-tooling` is pushed, link:
   - `https://github.com/mu-ts/logger/blob/<branch>/docs/modernization-plan.md`
   - `https://github.com/mu-ts/logger/blob/<branch>/docs/logging-standards-v2.md`
3. **Confluence.** Open [Logging Standards for Microservices](https://authvia.atlassian.net/wiki/spaces/DEV/pages/2259288076/Logging+Standards+for+Microservices), replace body with `logging-standards-v2.md` (Markdown macro or paste). Add a short child page or link for the modernization plan if you want both in DEV space.
4. **Local.** Open the files in the editor from `docs/`.

## Suggested Slack blurb

```text
Two drafts for review:

1) @mu-ts/logger modernization (stable API, greenfield internals, Pino, Node 24/22, phased 4.0.0)
   → docs/modernization-plan.md

2) Logging standards v2 (sparse INFO in prod, ERROR = actionable, mandatory correlation)
   → docs/logging-standards-v2.md
   Target Confluence: Logging Standards for Microservices

Ask: approve approach + Node engines + no npm publish until 4.0.0.
```
