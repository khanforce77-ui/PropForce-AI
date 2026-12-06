# Database security report

| Check                 | Result                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Engine                | PostgreSQL 16.12 on AWS RDS (eu-central-1), extensions vector, citext, pg_trgm                                                   |
| Schema                | 56 Prisma models, 32 migrations                                                                                                  |
| App role              | `propforce_app` via login role: no superuser, no BYPASSRLS, owns no tables (CI-tested)                                           |
| RLS                   | Enabled and forced on every table with `tenant_id`; fail closed without context (CI-tested)                                      |
| Platform admin access | Read-only policies that need both an explicit context and the user's flag                                                        |
| Audit log             | App role cannot update or delete audit rows                                                                                      |
| Money                 | `Decimal(14,2)` for prices, commissions, installments; VAT as `Decimal(5,2)`                                                     |
| Encryption at rest    | RDS storage encrypted; WhatsApp tokens and TOTP secrets additionally AES-256-GCM in the app                                      |
| Encryption in transit | `rds.force_ssl=1`, TLS 1.2 minimum; client does **not** verify the certificate (`sslmode=no-verify`)                             |
| Network               | Publicly accessible, security group open on 5432 to 0.0.0.0/0                                                                    |
| Backups               | Automated, retention **1 day** (raise to 14 handled in the infra thread); manual snapshot `propforce-pre-audit-2026-12-06` taken |
| Instance              | db.t4g.micro, 20 GB, single AZ, deletion protection on                                                                           |
| Files                 | Photos, logos, permits and KYC documents in `bytea` columns                                                                      |

Recommendations, in order: certificate verification, 14-day retention with point-in-time restore, network restriction after Vercel Pro static IPs, move files to a private S3 bucket, larger instance class before real load. No migrations were written in this audit; none were needed for the fixes.
