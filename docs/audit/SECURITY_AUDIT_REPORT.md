# Security audit report

Audit date: 2026-12-06. Scope: repository at `main` 5f81be9 plus this branch, Vercel and AWS configuration read through their APIs. No intrusive testing against production.

## Findings

| ID     | Severity | Component      | Location                                                            | Finding                                                                                         | Status                                                              |
| ------ | -------- | -------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| SEC-1  | High     | Infrastructure | RDS `propforce-staging`                                             | Database publicly reachable (5432 open to 0.0.0.0/0); protected by password and forced TLS only | Requires Owner Approval (needs Vercel static IPs)                   |
| SEC-2  | High     | Infrastructure | Vercel env                                                          | Previews built with production DB, JWT and encryption keys                                      | Fixed (2026-12-06: secrets limited to Production, previews skipped) |
| SEC-3  | High     | Credentials    | Chat history                                                        | OpenAI key and Meta system user token were pasted in chat                                       | Requires Owner Approval (rotation)                                  |
| SEC-4  | High     | Dependencies   | `sharp` 0.34.5                                                      | libvips/libheif/librsvg advisories, reachable through uploads                                   | Fixed and Verified (PR #60)                                         |
| SEC-5  | Medium   | Auth           | `auth.module.ts`                                                    | In-memory throttle per serverless instance                                                      | Fixed and Verified (PR #60)                                         |
| SEC-6  | Medium   | Auth           | `bootstrap.ts`                                                      | `req.ip` was the proxy address                                                                  | Fixed and Verified (PR #60)                                         |
| SEC-7  | Medium   | API            | marketing, import, media, kyc, payment-reminders, voice controllers | No per-account limits on costly routes                                                          | Fixed and Verified (this branch)                                    |
| SEC-8  | Medium   | Portal         | `captcha.ts`                                                        | Turnstile key unset, captcha skipped                                                            | Requires Manual Configuration                                       |
| SEC-9  | Medium   | Database       | `DATABASE_URL`                                                      | `sslmode=no-verify` (TLS without certificate check)                                             | Requires Owner Approval (code + env change)                         |
| SEC-10 | Medium   | Cloud IAM      | `claude-deployer`                                                   | AdministratorAccess                                                                             | Requires Owner Approval                                             |
| SEC-11 | Medium   | Browser        | web/portal                                                          | No Content-Security-Policy                                                                      | Unresolved (report-only CSP planned)                                |
| SEC-12 | Low      | API            | all signed-in routes                                                | No Cache-Control on private JSON                                                                | Fixed and Verified (this branch)                                    |
| SEC-13 | Low      | SEO/privacy    | app.propforce.io                                                    | CRM sign-in pages indexable                                                                     | Fixed (this branch: robots.txt + noindex)                           |
| SEC-14 | Low      | Email          | DNS                                                                 | DMARC `p=none`                                                                                  | Requires Manual Configuration                                       |
| SEC-15 | Info     | Dependencies   | cross-spawn, effect                                                 | Advisories in build-time tooling only (Windows-only / Prisma CLI)                               | Accepted, not reachable at runtime                                  |

## Areas checked and found secure

- Passwords: Argon2id; generic login errors with a dummy hash (no enumeration); registration answers the same for existing emails.
- Tokens: EdDSA JWT, algorithm pinned, issuer and audience checked, 15-minute life, bound to a session row (revocable). Refresh token httpOnly, Secure, SameSite=Strict, path-scoped, rotated, family revoked on reuse; CSRF header required on refresh/logout. Access token kept in memory, never in localStorage.
- 2FA: TOTP with replay protection and single-use recovery codes; required for owners, admins and platform admins.
- Tenant isolation: forced RLS on every tenant table, app role without BYPASSRLS, transaction-local context; CI test fails if any tenant table lacks RLS.
- Injection: Prisma parameterised queries; the one `$queryRawUnsafe` uses a fixed table-name union plus bound parameters. No server-side fetch to user-supplied URLs (SSRF surface: none found). Portal JSON-LD escapes `<`. Permit QR links limited to https `*.gov.ae`.
- Uploads: images re-encoded by sharp (metadata stripped); PDFs checked by magic bytes; private files served as attachment/inline with `Content-Security-Policy: default-src 'none'; sandbox` and `no-store`.
- Webhooks: WhatsApp HMAC-SHA256 over raw body (timing-safe), Vapi and cron Bearer secrets (timing-safe), all fail closed.
- Secrets: none in the repository (gitleaks in CI and a manual pattern scan). Only `NEXT_PUBLIC_*` values reach browsers (Meta app id and Embedded Signup config id, which are public by design).
