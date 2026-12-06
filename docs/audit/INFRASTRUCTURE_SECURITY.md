# Infrastructure security

| Item                | State (2026-12-06)                                                                                              | Status                                      |
| ------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Hosting             | Vercel team on **Hobby** plan (non-commercial use only, 1 h logs)                                               | Requires Owner Approval (Pro on launch day) |
| Functions           | fra1, Node 24                                                                                                   | OK                                          |
| Domains             | app.propforce.io, propforce.io verified, HTTPS, HSTS                                                            | Already Secure                              |
| Preview deployments | Skipped (ignored build step: only `main` builds); secrets Production-only                                       | Fixed                                       |
| Database            | See DATABASE_SECURITY_REPORT.md                                                                                 | Partly open                                 |
| AWS IAM             | `claude-deployer` AdministratorAccess; one active key (chat-pasted key no longer present); SES SMTP user scoped | Requires Owner Approval                     |
| Root account        | MFA on                                                                                                          | Already Secure                              |
| Budget              | USD 30 monthly alert                                                                                            | OK                                          |
| CI                  | GitHub Actions: format, lint, typecheck, tests on Postgres, Playwright, gitleaks                                | Already Secure                              |
| Branch protection   | Not checked (needs admin scope)                                                                                 | Not Tested                                  |
| Monitoring          | No error tracking or uptime alerts; Vercel logs 1 h                                                             | Unresolved                                  |
| Worker / Redis      | Not deployed (no queue work exists)                                                                             | Not Applicable                              |
