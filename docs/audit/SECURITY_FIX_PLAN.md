# Security fix plan

| Order | ID            | Fix                                                                                                      | Who                    | State                                   |
| ----- | ------------- | -------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------- |
| 1     | SEC-4         | Upgrade sharp                                                                                            | Claude                 | Done, live                              |
| 2     | SEC-5/6       | DB-backed throttle + trust proxy                                                                         | Claude                 | Done, live                              |
| 3     | SEC-2         | Previews skipped; secrets Production-only                                                                | Claude                 | Done 2026-12-06                         |
| 4     | SEC-7, 12, 13 | Per-account limits, no-store, CRM noindex                                                                | Claude                 | This branch, waiting for merge approval |
| 5     | SEC-3         | Rotate OpenAI key and Meta system user token (see ROTATION below)                                        | Owner                  | Open                                    |
| 6     | SEC-8         | Create Cloudflare Turnstile site (free), set `TURNSTILE_SECRET_KEY` (API) and the site key on the portal | Owner + Claude         | Open                                    |
| 7     | SEC-9         | Ship RDS CA bundle, connect with certificate check, then switch `DATABASE_URL` to verify-full            | Claude (infra thread)  | Open                                    |
| 8     | SEC-1         | Vercel Pro static IPs, then restrict the RDS security group                                              | Owner (plan) + Claude  | Open, after Pro                         |
| 9     | SEC-10        | Replace AdministratorAccess with scoped policies (RDS, CodeBuild, S3 ops bucket, SES, budgets)           | Claude, owner approval | Open                                    |
| 10    | SEC-11        | CSP in report-only mode, then enforce                                                                    | Claude                 | Open                                    |
| 11    | SEC-14        | DMARC to quarantine after email delivery test                                                            | Claude                 | Open                                    |

## Credential rotation procedure (no automatic rotation)

1. Create the new key in the provider console (OpenAI: API keys; Meta: Business Settings → System users → Generate token with the same permissions).
2. In Vercel → propforce-ai → Settings → Environment Variables, edit `OPENAI_API_KEY` / `META_SYSTEM_USER_TOKEN` (Production).
3. Redeploy production (Deployments → latest → Redeploy).
4. Check: send a WhatsApp message to the business number and confirm the AI reply; check `/health/ready`.
5. Revoke the old key in the provider console.
