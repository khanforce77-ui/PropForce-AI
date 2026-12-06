# Monitoring and incident response

## Today

- Structured JSON logs (pino) with request ids; authorization and cookie headers redacted.
- Vercel request/function logs, kept 1 hour on Hobby.
- `/health/ready` checks the database.
- AWS budget alert (USD 30).
- No error tracking, no uptime alert.

## Proposed (free tiers; the owner creates the accounts)

| Need                    | Option                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Uptime                  | Better Stack or UptimeRobot free: check `https://app.propforce.io/health/ready` and `https://propforce.io` every 1–5 min |
| Errors                  | Sentry free: `@sentry/nextjs` (web, portal), `@sentry/nestjs` (API), with phone numbers and message bodies scrubbed      |
| Logs longer than 1 hour | Vercel Pro, or a log drain                                                                                               |
| Security events         | Already in audit logs: logins, 2FA, role changes, admin actions, consent changes                                         |

## Incident steps

1. **Contain**: suspend the account or agency, switch off the feature flag (`voice.outbound_calls`) or spending cap, or roll back the deployment (ROLLBACK_PLAN.md).
2. **Exposed key**: revoke it in the provider console first, then set the new key in Vercel and redeploy.
3. **Cross-tenant exposure or breach**: copy Vercel logs within the hour, take an RDS snapshot, find affected agencies in the audit log, get legal advice on UAE PDPL notification.
4. **Unexpected AI or calling cost**: lower the agency cap or switch off the flag; check `ai_run` and `voice_call`.
5. **Unauthorized WhatsApp activity**: disconnect the number in Settings → WhatsApp; review the message table.
6. **Outage**: check `/health/ready`, Vercel and RDS status; promote the last good deployment.
