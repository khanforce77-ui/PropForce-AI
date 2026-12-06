# Regression test results

| Run                    | Scope                                  | Result          |
| ---------------------- | -------------------------------------- | --------------- |
| 2026-12-06 local       | `apps/api` vitest, 40 files            | 279/279 pass    |
| 2026-12-06 local       | `packages/media`                       | 7/7 pass        |
| 2026-12-06 local       | `next build` web and portal            | Pass            |
| 2026-12-06 CI (PR #60) | verify, e2e (Playwright), secrets-scan | Pass            |
| 2026-12-06 production  | `/health/ready` after PR #60 deploy    | ok, database up |
