# PropForce AI: verified architecture

Audit date: 2026-12-06. Rollback reference: `main` at `e4f3b0d` (last production deploy, 26 Nov 2026).
Everything below was read from the repository, the Vercel API and the AWS API. Nothing here is assumed.

## Components

| Part                                     | Technology                                                                   | Where it runs                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/web` (agency CRM + super admin)    | Next.js 16, React 19, Tailwind 4                                             | Vercel project `propforce-ai` (service `web`), app.propforce.io                                  |
| `apps/api`                               | NestJS 12 on Express, zod config, pino logs                                  | Same Vercel project (service `api`), routes `/v1/*` and `/health/*`, region fra1, Node 24        |
| `apps/portal` (public buyer site)        | Next.js 16                                                                   | Vercel project `propforce-portal`, propforce.io; calls the API server-side with `PORTAL_API_KEY` |
| `apps/worker`                            | NestJS context, no processors                                                | Not deployed (no queue work exists yet)                                                          |
| Database                                 | PostgreSQL 16.12 + pgvector, citext, pg_trgm; Prisma 7.10                    | AWS RDS `propforce-staging`, eu-central-1 (db.t4g.micro, single AZ)                              |
| Files (photos, logos, permits, KYC docs) | Postgres `bytea`                                                             | Same database (S3 planned)                                                                       |
| Scheduled jobs                           | Vercel Cron: `GET /v1/cron/payment-reminders` daily 06:00 UTC                | Needs `CRON_SECRET` (not set)                                                                    |
| Redis / BullMQ                           | Not used in production; `/health/ready` reports `redis: skipped`             | —                                                                                                |
| DNS                                      | Vercel DNS for propforce.io; ImprovMX inbound mail; Resend + old SES records | —                                                                                                |

Packages: `packages/db` (schema, 32 migrations, 56 models, RLS helpers), `packages/ai` (tool gateway, OpenAI adapter, grounding), `packages/whatsapp` (Cloud API + Embedded Signup), `packages/calendar` (Google adapter, pending), `packages/media` (sharp re-encode + watermark), `packages/contracts`, `packages/config`.

## External services (verified in code and env)

| Service                                                                              | Used for                                                  | State                                                            |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------- |
| OpenAI                                                                               | WhatsApp AI replies, captions, KYC document read-out      | Key set (Production + Preview)                                   |
| Meta WhatsApp Cloud API                                                              | Inbox, AI replies, templates, Embedded Signup             | Keys set; App Review pending                                     |
| Vapi                                                                                 | Inbound call log webhook, outbound AI calls (white-label) | 4 keys set (Production only); outbound flag off; not live-tested |
| Resend                                                                               | Transactional email                                       | Key set (Production only); delivery not live-tested              |
| AWS SES                                                                              | Old SMTP path (sandbox, production access denied)         | `SMTP_URL` still set as fallback                                 |
| Cloudflare Turnstile                                                                 | Portal captcha                                            | Code ready; key not set (captcha off)                            |
| Google Calendar                                                                      | Viewing sync                                              | Adapter only; no OAuth client                                    |
| SMS provider                                                                         | Payment reminders                                         | Not chosen (`PendingSmsSender`)                                  |
| Payment provider                                                                     | Subscriptions                                             | Not chosen (adapter returns "not set up")                        |
| Anthropic, Twilio, SIP/GSM/Android gateways, Firebase, Supabase, Stripe, Google Maps | —                                                         | Not present in the code                                          |

## Diagram

```mermaid
flowchart LR
  buyer[Buyer browser] --> portal[propforce.io<br/>apps/portal]
  agent[Agent / admin browser] --> web[app.propforce.io<br/>apps/web]
  portal -- server-side, PORTAL_API_KEY --> api
  web -- /v1 same origin, JWT + refresh cookie --> api[apps/api NestJS<br/>Vercel fra1]
  api -- Prisma, app role, RLS --> db[(RDS Postgres 16<br/>eu-central-1)]
  cron[Vercel Cron daily] -- Bearer CRON_SECRET --> api
  meta[Meta WhatsApp Cloud API] -- webhook HMAC --> api
  api -- Graph API --> meta
  vapi[Vapi voice] -- webhook Bearer secret --> api
  api -- outbound call API --> vapi
  api --> openai[OpenAI]
  api --> resend[Resend email]
  portal --> turnstile[Cloudflare Turnstile<br/>key pending]
  api -.pending.-> gcal[Google Calendar]
  api -.pending.-> pay[Payment provider]
  api -.pending.-> sms[SMS provider]
```

## Security model (verified)

- Tenancy: every tenant table has row-level security enabled and forced; the API connects as `propforce_app` (no BYPASSRLS, owns no tables); context is set per transaction. Covered by database tests in CI.
- Auth: Argon2id passwords, EdDSA access JWT (15 min) bound to a session row, rotating httpOnly SameSite=Strict refresh cookie with reuse detection, CSRF header on refresh/logout, TOTP 2FA required for owners, admins and platform admins.
- Webhooks: WhatsApp HMAC over the raw body; Vapi Bearer secret; cron Bearer secret; all fail closed when unset.
- Consent: `mayContact()` gate (fail closed) before WhatsApp, campaigns, AI calls and reminders.
- CI: format, lint, typecheck, unit + e2e against real Postgres, Playwright browser e2e, gitleaks secret scan.
