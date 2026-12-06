# PropForce AI: initial assessment

Audit date: 2026-12-06. Market: Dubai only. Rollback reference: `main` at `e4f3b0d`.

## Baseline

| Check                               | Result (2026-12-06)                                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET app.propforce.io/health/ready` | `{"status":"ok","checks":{"database":"up","redis":"skipped"}}`                                                                                 |
| Last production deploy              | `dpl_6PMFgY6V5ELjU4BSsS1ziszYvwyk`, commit e4f3b0d, READY (26 Nov 2026)                                                                        |
| CI on `main`                        | Last 5 runs green (verify, e2e, secrets-scan)                                                                                                  |
| Production requests, last hour      | 32 requests, all 2xx (Hobby plan keeps 1 hour of logs)                                                                                         |
| `pnpm audit --prod`                 | 1 critical + 6 high: 3 in sharp (real: decodes uploads), 3 in cross-spawn (Windows only, build tooling), 1 in effect (Prisma CLI, not runtime) |
| Secrets in repo                     | None found (gitleaks in CI + manual pattern scan)                                                                                              |

## Verdict

Not ready for a paid public launch. Ready for a small free pilot once the blockers below are closed.

## Blockers

| ID  | Finding                                                                                                       | Evidence                                             | Fix                                                                     | Needs owner approval |
| --- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------- | -------------------- |
| B1  | Vercel team on Hobby plan                                                                                     | Vercel API `billing.plan = hobby`                    | Upgrade to Pro (Hobby is non-commercial; 1 h logs)                      | Yes (paid)           |
| B2  | Live DB is the staging instance: db.t4g.micro, single AZ, backup retention 1 day                              | `aws rds describe-db-instances`                      | New production instance or upgrade; 7–14 day backups, PITR              | Yes (paid, infra)    |
| B3  | RDS publicly accessible, SG allows 5432 from 0.0.0.0/0; app connects with `sslmode=no-verify`                 | SG `sg-042aa1953f0093508`; deploy notes              | `sslmode=verify-full` with RDS CA; restrict ingress (Vercel static IPs) | Yes (prod config)    |
| B4  | Preview deployments use the production `DATABASE_URL`                                                         | Vercel env targets `production,preview`              | Separate preview database                                               | Yes (infra)          |
| B5  | Auth rate limits in memory per instance; client IP not trusted from proxy                                     | `auth.module.ts`, `bootstrap.ts`                     | **Fixed in this branch** (see below)                                    | Merge = deploy       |
| B6  | Portal captcha off                                                                                            | `TURNSTILE_SECRET_KEY` unset                         | Create free Turnstile keys, set env (code ready)                        | Yes (prod env)       |
| B7  | Privacy policy and terms marked "working draft"                                                               | `apps/portal/app/privacy`, `terms`                   | Lawyer review (UAE PDPL, cross-border transfer to EU/US processors)     | Owner                |
| B8  | No payment provider; prices unset; trial not enforced                                                         | `billing` module                                     | Choose provider, then build adapter                                     | Yes (billing)        |
| B9  | OpenAI key and Meta system user token were pasted in chat; IAM user `claude-deployer` has AdministratorAccess | Project notes; `aws iam list-attached-user-policies` | Rotate both; scope IAM policy                                           | Yes (credentials)    |
| B10 | Email delivery through Resend never tested live                                                               | Env set 26 Nov; DNS present                          | Owner runs "forgot password" test                                       | Owner                |
| B11 | sharp 0.34.5 has high-severity libvips/libheif/librsvg advisories                                             | `pnpm audit`                                         | **Fixed in this branch** (sharp 0.35.5)                                 | Merge = deploy       |

## Should fix (first month)

| ID  | Finding                                                       | Fix                                                                                                                                                          |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | `CRON_SECRET` unset, daily payment-reminder cron answers 503  | Set env                                                                                                                                                      |
| S2  | `SUPPORTED_EMIRATES` unset, sign-up still offers Abu Dhabi    | Set `Dubai` on API and `NEXT_PUBLIC_SUPPORTED_EMIRATES` on web (existing Abu Dhabi listings must be checked first, since listing edits validate the emirate) |
| S3  | No error monitoring or uptime alerts                          | Sentry free tier or Vercel monitoring + uptime check                                                                                                         |
| S4  | Most new screens never browser-tested                         | Click-through QA pass on a preview with its own database                                                                                                     |
| S5  | Test users/agencies in the live DB                            | Remove after owner confirms the list                                                                                                                         |
| S6  | Uploads stored in Postgres `bytea` (20 GB disk)               | Move to private S3 + CDN                                                                                                                                     |
| S7  | Meta App Review pending; WhatsApp business profile incomplete | Owner in Meta dashboard                                                                                                                                      |
| S8  | SMS provider, Google OAuth client not set up                  | Owner choices                                                                                                                                                |
| S9  | Outbound AI calls not live-tested                             | Test on consenting numbers only, inside calling hours                                                                                                        |
| S10 | DMARC `p=none`                                                | Raise to `quarantine` after email test passes                                                                                                                |
| S11 | Data in Frankfurt                                             | Decide on UAE region before enterprise/government clients                                                                                                    |
| S12 | No Content-Security-Policy on web/portal                      | Add in report-only mode first (Meta SDK + inline theme script need allow-listing)                                                                            |

## Fixed in branch `claude/project-thread-rss4b1`

1. **sharp 0.35.5** (B11). Media tests 7/7 pass.
2. **Database-backed rate limits** (B5). `DbThrottlerStorage` stores hashed keys in `public_rate_hit` (existing table, no migration). On by default when `NODE_ENV` is staging/production; override with `RATE_LIMIT_STORE`. Test: two app instances share one limit (`401, 401, 401, 429` across instances, `Retry-After` set, no IP stored).
3. **Real client IP behind Vercel** (B5). `trust proxy` when `VERCEL=1` or `TRUST_PROXY=true`. Test: two visitors behind the proxy are limited separately.
4. **HSTS** on the web app (the portal and API already send it).

No migration, no auth flow change, no billing change. Deploying needs a merge to `main`, which the owner approves.
