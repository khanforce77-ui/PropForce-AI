# Deployment readiness

**Classification: CONDITIONALLY READY for a free pilot, NOT READY for a paid public launch.**

| Gate                        | State                                              |
| --------------------------- | -------------------------------------------------- |
| Build, typecheck, lint      | Pass (CI + local)                                  |
| API tests                   | 279/279 pass locally (Postgres 16, all migrations) |
| Tenant isolation tests      | Pass                                               |
| Production secrets exposure | None found                                         |
| Migrations                  | None in this audit                                 |
| Backup + rollback plans     | Written                                            |
| Monitoring                  | Missing                                            |
| Critical/high open items    | Public DB network, unrotated keys, Hobby plan      |

## Deploying this branch

1. Owner approves the PR.
2. Merge to main (squash). Vercel builds `main` only.
3. Verify: `https://app.propforce.io/health/ready` is ok; sign in; `https://app.propforce.io/robots.txt` disallows all.
4. Rollback: see ROLLBACK_PLAN.md.

Env vars used by this branch (names only, all optional): `RATE_LIMIT_STORE`, `TRUST_PROXY`.
