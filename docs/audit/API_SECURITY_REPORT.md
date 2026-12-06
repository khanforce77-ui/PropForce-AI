# API security report

Generated 2026-12-06 from the controllers in `apps/api/src` (script: parse of @Controller, @Get/@Post/..., @UseGuards, @RequirePermission, @Throttle/@UserRateLimit). 253 routes.

## How access is enforced

- **AuthGuard**: EdDSA access token, issuer and audience checked, bound to a live session row.
- **TenantGuard**: `X-Tenant-Id` must match an active membership (or a platform admin with 2FA); owners/admins must have 2FA; route permission checked (default deny). The database then enforces the same tenant through forced row-level security, so a changed id in a URL or body returns nothing.
- **PlatformAdminGuard**: `is_platform_admin` flag plus 2FA, and database policies that only open read access under an explicit platform context.
- **Input**: zod `strictObject` schemas (unknown fields rejected, so no mass assignment). JSON body limit 2 MB; raw uploads 15 MB (Vercel caps at 4.5 MB).
- **Public routes** (21): portal read endpoints (RLS policy shows only live listings with a valid permit), enquiry/contact/report (DB-backed per-IP limits, honeypot, Turnstile when its key is set), webhooks (HMAC or Bearer secret, fail closed), cron (Bearer secret, 503 when unset), health.

## Findings

| ID    | Severity | Finding                                                                                                                                       | Status                           |
| ----- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| API-1 | Medium   | Throttle counters were per instance on serverless                                                                                             | Fixed and Verified (PR #60)      |
| API-2 | Medium   | Client IP was the Vercel proxy address                                                                                                        | Fixed and Verified (PR #60)      |
| API-3 | Medium   | No per-account limit on AI captions, AI document checks, imports, uploads, test emails, AI calls                                              | Fixed and Verified (this branch) |
| API-4 | Low      | Signed-in JSON responses had no Cache-Control                                                                                                 | Fixed and Verified (this branch) |
| API-5 | Low      | Banner click counter is public and unthrottled (can inflate ad click stats)                                                                   | Unresolved (low impact)          |
| API-6 | Info     | Webhook replay: WhatsApp and Vapi are idempotent by message/call id; Meta signs without a timestamp, so replay protection is idempotency only | Already Secure                   |

## Route inventory

Rate limit column shows route-specific limits; auth routes without a value use the default (AUTH_RATE_LIMIT_PER_MINUTE, 10/min).

| Method | Route                                                | Guards                                     | Permission         | Rate limit | Module            |
| ------ | ---------------------------------------------------- | ------------------------------------------ | ------------------ | ---------- | ----------------- |
| POST   | /v1/auth/register                                    | ThrottlerGuard                             |                    |            | auth              |
| POST   | /v1/auth/verify-email                                | ThrottlerGuard                             |                    |            | auth              |
| POST   | /v1/auth/resend-verification                         | ThrottlerGuard                             |                    | 3/min      | auth              |
| POST   | /v1/auth/login                                       | ThrottlerGuard                             |                    |            | auth              |
| POST   | /v1/auth/mfa/verify                                  | ThrottlerGuard                             |                    | 5/min      | auth              |
| POST   | /v1/auth/refresh                                     | ThrottlerGuard                             |                    |            | auth              |
| POST   | /v1/auth/logout                                      | ThrottlerGuard                             |                    |            | auth              |
| POST   | /v1/auth/password/forgot                             | ThrottlerGuard                             |                    | 3/min      | auth              |
| POST   | /v1/auth/password/reset                              | ThrottlerGuard                             |                    |            | auth              |
| POST   | /v1/me/mfa/totp/setup                                | AuthGuard, UserThrottlerGuard              |                    |            | auth              |
| POST   | /v1/me/mfa/totp/confirm                              | AuthGuard, UserThrottlerGuard              |                    | 5/min      | auth              |
| POST   | /v1/me/mfa/disable                                   | AuthGuard, UserThrottlerGuard              |                    | 5/min      | auth              |
| GET    | /v1/me/mfa                                           | AuthGuard, UserThrottlerGuard              |                    |            | auth              |
| GET    | /v1/me                                               | AuthGuard, UserThrottlerGuard              |                    |            | auth              |
| GET    | /v1/me/sessions                                      | AuthGuard, UserThrottlerGuard              |                    |            | auth              |
| DELETE | /v1/me/sessions/:id                                  | AuthGuard, UserThrottlerGuard              |                    |            | auth              |
| GET    | /v1/billing                                          | AuthGuard, TenantGuard                     | billing:read       |            | billing           |
| POST   | /v1/billing/checkout                                 | AuthGuard, TenantGuard                     | billing:manage     |            | billing           |
| PUT    | /v1/billing/spending-caps                            | AuthGuard, TenantGuard                     | billing:manage     |            | billing           |
| GET    | /v1/platform/billing                                 | AuthGuard, PlatformAdminGuard              |                    |            | billing           |
| GET    | /v1/platform/billing/usage                           | AuthGuard, PlatformAdminGuard              |                    |            | billing           |
| PUT    | /v1/platform/billing/plans/:code                     | AuthGuard, PlatformAdminGuard              |                    |            | billing           |
| PUT    | /v1/platform/billing/agencies/:id/subscription       | AuthGuard, PlatformAdminGuard              |                    |            | billing           |
| GET    | /v1/calculator/rules                                 | AuthGuard, TenantGuard                     | property:read      |            | calculator        |
| POST   | /v1/calculator/estimate                              | AuthGuard, TenantGuard                     | property:read      |            | calculator        |
| POST   | /v1/calculator/roi                                   | AuthGuard, TenantGuard                     | property:read      |            | calculator        |
| POST   | /v1/calculator/affordability                         | AuthGuard, TenantGuard                     | property:read      |            | calculator        |
| PUT    | /v1/calculator/rules                                 | AuthGuard, TenantGuard                     | agency:settings    |            | calculator        |
| DELETE | /v1/calculator/rules/:emirate/:code                  | AuthGuard, TenantGuard                     | agency:settings    |            | calculator        |
| GET    | /v1/campaigns                                        | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| GET    | /v1/campaigns/senders                                | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| POST   | /v1/campaigns                                        | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| GET    | /v1/campaigns/:id                                    | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| PATCH  | /v1/campaigns/:id                                    | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| GET    | /v1/campaigns/:id/preview                            | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| GET    | /v1/campaigns/:id/recipients                         | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| POST   | /v1/campaigns/:id/submit                             | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| POST   | /v1/campaigns/:id/approve                            | AuthGuard, TenantGuard                     | campaign:approve   |            | campaigns         |
| POST   | /v1/campaigns/:id/return-to-draft                    | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| POST   | /v1/campaigns/:id/send                               | AuthGuard, TenantGuard                     | campaign:approve   |            | campaigns         |
| POST   | /v1/campaigns/:id/cancel                             | AuthGuard, TenantGuard                     | campaign:write     |            | campaigns         |
| GET    | /v1/crm/summary                                      | AuthGuard, TenantGuard                     | crm:read           |            | crm               |
| GET    | /v1/contacts                                         | AuthGuard, TenantGuard                     | crm:read           |            | crm               |
| POST   | /v1/contacts                                         | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| POST   | /v1/contacts/bulk                                    | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| GET    | /v1/contacts/:id                                     | AuthGuard, TenantGuard                     | crm:read           |            | crm               |
| PATCH  | /v1/contacts/:id                                     | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| DELETE | /v1/contacts/:id                                     | AuthGuard, TenantGuard                     | crm:manage         |            | crm               |
| POST   | /v1/contacts/:id/consents                            | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| GET    | /v1/leads                                            | AuthGuard, TenantGuard                     | crm:read           |            | crm               |
| POST   | /v1/leads                                            | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| GET    | /v1/leads/:id                                        | AuthGuard, TenantGuard                     | crm:read           |            | crm               |
| PATCH  | /v1/leads/:id                                        | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| POST   | /v1/leads/:id/stage                                  | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| POST   | /v1/leads/:id/assign                                 | AuthGuard, TenantGuard                     | crm:manage         |            | crm               |
| POST   | /v1/leads/:id/notes                                  | AuthGuard, TenantGuard                     | crm:write          |            | crm               |
| DELETE | /v1/leads/:id                                        | AuthGuard, TenantGuard                     | crm:manage         |            | crm               |
| GET    | /v1/deals                                            | AuthGuard, TenantGuard                     | crm:read           |            | deals             |
| GET    | /v1/deals/summary                                    | AuthGuard, TenantGuard                     | crm:read           |            | deals             |
| GET    | /v1/deals/revenue                                    | AuthGuard, TenantGuard                     | crm:manage         |            | deals             |
| POST   | /v1/deals                                            | AuthGuard, TenantGuard                     | crm:write          |            | deals             |
| GET    | /v1/deals/:id                                        | AuthGuard, TenantGuard                     | crm:read           |            | deals             |
| PATCH  | /v1/deals/:id                                        | AuthGuard, TenantGuard                     | crm:write          |            | deals             |
| POST   | /v1/deals/:id/stage                                  | AuthGuard, TenantGuard                     | crm:write          |            | deals             |
| POST   | /v1/deals/:id/splits                                 | AuthGuard, TenantGuard                     | crm:manage         |            | deals             |
| POST   | /v1/deals/:id/commission                             | AuthGuard, TenantGuard                     | crm:manage         |            | deals             |
| POST   | /v1/deals/:id/tasks                                  | AuthGuard, TenantGuard                     | crm:write          |            | deals             |
| PATCH  | /v1/deals/:id/tasks/:taskId                          | AuthGuard, TenantGuard                     | crm:write          |            | deals             |
| DELETE | /v1/deals/:id/tasks/:taskId                          | AuthGuard, TenantGuard                     | crm:write          |            | deals             |
| GET    | /v1/health/live                                      | Public                                     |                    |            | health            |
| GET    | /v1/health/ready                                     | Public                                     |                    |            | health            |
| POST   | /v1/import/contacts                                  | AuthGuard, TenantGuard                     | crm:write          | 10/min     | import            |
| POST   | /v1/import/listings                                  | AuthGuard, TenantGuard                     | property:write     | 10/min     | import            |
| GET    | /v1/dashboard/summary                                | AuthGuard, TenantGuard                     | agency:read        |            | inventory         |
| GET    | /v1/properties                                       | AuthGuard, TenantGuard                     | property:read      |            | inventory         |
| POST   | /v1/properties                                       | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| GET    | /v1/properties/:id                                   | AuthGuard, TenantGuard                     | property:read      |            | inventory         |
| PATCH  | /v1/properties/:id                                   | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| POST   | /v1/properties/:id/status                            | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| POST   | /v1/properties/:id/verify                            | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| DELETE | /v1/properties/:id                                   | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| POST   | /v1/properties/:id/permits                           | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| PATCH  | /v1/properties/:id/permits/:permitId                 | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| PUT    | /v1/properties/:id/permits/:permitId/document        | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| GET    | /v1/properties/:id/permits/:permitId/document        | AuthGuard, TenantGuard                     | property:read      |            | inventory         |
| DELETE | /v1/properties/:id/permits/:permitId                 | AuthGuard, TenantGuard                     | property:write     |            | inventory         |
| GET    | /v1/projects                                         | AuthGuard, TenantGuard                     | property:read      |            | inventory         |
| POST   | /v1/projects                                         | AuthGuard, TenantGuard                     | property:manage    |            | inventory         |
| GET    | /v1/agency/kyc                                       | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| POST   | /v1/agency/kyc/owners                                | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| PATCH  | /v1/agency/kyc/owners/:id                            | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| DELETE | /v1/agency/kyc/owners/:id                            | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| POST   | /v1/agency/kyc/employees                             | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| PATCH  | /v1/agency/kyc/employees/:id                         | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| DELETE | /v1/agency/kyc/employees/:id                         | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| PUT    | /v1/agency/kyc/documents                             | AuthGuard, TenantGuard                     | agency:write       | 30/min     | kyc               |
| GET    | /v1/agency/kyc/documents/:id/file                    | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| POST   | /v1/agency/kyc/documents/:id/check                   | AuthGuard, TenantGuard                     | agency:write       | 10/min     | kyc               |
| DELETE | /v1/agency/kyc/documents/:id                         | AuthGuard, TenantGuard                     | agency:write       |            | kyc               |
| GET    | /v1/platform/agency-documents                        | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| GET    | /v1/platform/agencies/:id/kyc                        | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| POST   | /v1/platform/agencies/:id/kyc/check                  | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| POST   | /v1/platform/agencies/:id/kyc/approve-clean          | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| POST   | /v1/platform/agencies/:id/kyc/instructions           | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| GET    | /v1/platform/agency-documents/:id/file               | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| POST   | /v1/platform/agency-documents/:id/check              | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| POST   | /v1/platform/agency-documents/:id/decision           | AuthGuard, PlatformAdminGuard              |                    |            | kyc               |
| GET    | /v1/marketing/captions                               | AuthGuard, TenantGuard                     | property:read      |            | marketing         |
| POST   | /v1/marketing/captions                               | AuthGuard, TenantGuard                     | property:write     | 20/min     | marketing         |
| PATCH  | /v1/marketing/captions/:id                           | AuthGuard, TenantGuard                     | property:write     |            | marketing         |
| GET    | /v1/marketing/brochure/:propertyId                   | AuthGuard, TenantGuard                     | property:read      |            | marketing         |
| GET    | /v1/marketing/attribution                            | AuthGuard, TenantGuard                     | crm:manage         |            | marketing         |
| GET    | /v1/leads/:id/matches                                | AuthGuard, TenantGuard                     | crm:read           |            | matching          |
| POST   | /v1/leads/:id/matches/:propertyId/suggested          | AuthGuard, TenantGuard                     | crm:write          |            | matching          |
| GET    | /v1/properties/:id/matches                           | AuthGuard, TenantGuard                     | crm:read           |            | matching          |
| GET    | /v1/properties/:id/photos                            | AuthGuard, TenantGuard                     | property:read      |            | media             |
| POST   | /v1/properties/:id/photos                            | AuthGuard, TenantGuard                     | property:write     | 60/min     | media             |
| PUT    | /v1/properties/:id/photos/order                      | AuthGuard, TenantGuard                     | property:write     |            | media             |
| DELETE | /v1/properties/:id/photos/:photoId                   | AuthGuard, TenantGuard                     | property:write     |            | media             |
| GET    | /v1/properties/:id/photos/:photoId/:variant          | AuthGuard, TenantGuard                     | property:read      |            | media             |
| GET    | /v1/agency/logo                                      | AuthGuard, TenantGuard                     | agency:read        |            | media             |
| PUT    | /v1/agency/logo                                      | AuthGuard, TenantGuard                     | agency:settings    | 20/min     | media             |
| DELETE | /v1/agency/logo                                      | AuthGuard, TenantGuard                     | agency:settings    |            | media             |
| GET    | /v1/public/listing-photos/:photoId/:variant          | Public                                     |                    |            | media             |
| GET    | /v1/payment-plans                                    | AuthGuard, TenantGuard                     | payment:read       |            | payment-reminders |
| POST   | /v1/payment-plans                                    | AuthGuard, TenantGuard                     | payment:write      |            | payment-reminders |
| GET    | /v1/payment-plans/:id                                | AuthGuard, TenantGuard                     | payment:read       |            | payment-reminders |
| PATCH  | /v1/payment-plans/:id                                | AuthGuard, TenantGuard                     | payment:write      |            | payment-reminders |
| DELETE | /v1/payment-plans/:id                                | AuthGuard, TenantGuard                     | payment:settings   |            | payment-reminders |
| POST   | /v1/payment-plans/:id/consent                        | AuthGuard, TenantGuard                     | payment:write      |            | payment-reminders |
| POST   | /v1/payment-plans/:id/installments                   | AuthGuard, TenantGuard                     | payment:write      |            | payment-reminders |
| PATCH  | /v1/payment-plans/:id/installments/:installmentId    | AuthGuard, TenantGuard                     | payment:write      |            | payment-reminders |
| DELETE | /v1/payment-plans/:id/installments/:installmentId    | AuthGuard, TenantGuard                     | payment:write      |            | payment-reminders |
| GET    | /v1/payment-reminders/config                         | AuthGuard, TenantGuard                     | payment:read       |            | payment-reminders |
| PUT    | /v1/payment-reminders/config                         | AuthGuard, TenantGuard                     | payment:settings   |            | payment-reminders |
| GET    | /v1/payment-reminders/templates                      | AuthGuard, TenantGuard                     | payment:read       |            | payment-reminders |
| PUT    | /v1/payment-reminders/templates/:channel/:stage      | AuthGuard, TenantGuard                     | payment:settings   |            | payment-reminders |
| DELETE | /v1/payment-reminders/templates/:channel/:stage      | AuthGuard, TenantGuard                     | payment:settings   |            | payment-reminders |
| POST   | /v1/payment-reminders/preview                        | AuthGuard, TenantGuard                     | payment:read       |            | payment-reminders |
| POST   | /v1/payment-reminders/test-email                     | AuthGuard, TenantGuard                     | payment:settings   | 5/min      | payment-reminders |
| GET    | /v1/payment-reminders/log                            | AuthGuard, TenantGuard                     | payment:read       |            | payment-reminders |
| POST   | /v1/payment-reminders/run                            | AuthGuard, TenantGuard                     | payment:settings   | 3/min      | payment-reminders |
| GET    | /v1/cron/payment-reminders                           | Public                                     |                    |            | payment-reminders |
| GET    | /v1/platform/summary                                 | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/agencies                                | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies                                | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies/:id/invitations                | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| PATCH  | /v1/platform/agencies/:id/details                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies/:id/approve                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies/:id/reject                     | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies/:id/suspend                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies/:id/reactivate                 | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/agencies/:id/delete-preview             | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| DELETE | /v1/platform/agencies/:id                            | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/agencies/:id/restore                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| PATCH  | /v1/platform/agencies/:id                            | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/users                                   | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/users/:id/suspend                       | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/users/:id/reactivate                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/dashboard                               | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/listing-reports                         | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/listings                                | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/direct                                  | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/settings                                | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| PATCH  | /v1/platform/settings/:key                           | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/audit-log                               | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/site                                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| PUT    | /v1/platform/site/settings/:key                      | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/site/banners                            | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| PATCH  | /v1/platform/site/banners/:id                        | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| PUT    | /v1/platform/site/banners/:id/image                  | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/site/banners/:id/image                  | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| DELETE | /v1/platform/site/banners/:id                        | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/public/site                                      | Public                                     |                    |            | platform          |
| GET    | /v1/public/site/banners/:id/image                    | Public                                     |                    |            | platform          |
| POST   | /v1/public/site/banners/:id/click                    | Public                                     |                    |            | platform          |
| GET    | /v1/notice                                           | AuthGuard                                  |                    |            | platform          |
| GET    | /v1/platform/listing-reviews                         | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/listings/:id/review                     | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/listings/:id/permits/:permitId/document | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/broker-verifications                    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/broker-verifications/:id/card           | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/platform/broker-verifications/:id/emirates-id    | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| POST   | /v1/platform/broker-verifications/:id/decision       | AuthGuard, PlatformAdminGuard              |                    |            | platform          |
| GET    | /v1/portal/agents                                    | AuthGuard, TenantGuard                     | property:read      |            | portal            |
| PATCH  | /v1/portal/agents/:id                                | AuthGuard, TenantGuard                     | property:write     |            | portal            |
| GET    | /v1/portal/enquiries                                 | AuthGuard, TenantGuard                     | property:read      |            | portal            |
| POST   | /v1/portal/enquiries/:id/status                      | AuthGuard, TenantGuard                     | property:write     |            | portal            |
| GET    | /v1/portal/reports                                   | AuthGuard, TenantGuard                     | property:read      |            | portal            |
| POST   | /v1/portal/reports/:id/status                        | AuthGuard, TenantGuard                     | property:write     |            | portal            |
| GET    | /v1/portal/agents/:id/photo                          | AuthGuard, TenantGuard                     | property:read      |            | portal            |
| PUT    | /v1/portal/agents/:id/photo                          | AuthGuard, TenantGuard                     | property:write     |            | portal            |
| DELETE | /v1/portal/agents/:id/photo                          | AuthGuard, TenantGuard                     | property:write     |            | portal            |
| GET    | /v1/public/agents/:id/photo                          | Public                                     |                    |            | portal            |
| GET    | /v1/portal/agents/:id/verification                   | AuthGuard, TenantGuard                     | property:read      |            | portal            |
| POST   | /v1/portal/agents/:id/verification                   | AuthGuard, TenantGuard                     | property:write     |            | portal            |
| GET    | /v1/public/listings                                  | Public                                     |                    |            | portal            |
| GET    | /v1/public/listings/:id                              | Public                                     |                    |            | portal            |
| GET    | /v1/public/listings/:id/similar                      | Public                                     |                    |            | portal            |
| GET    | /v1/public/agents/:id                                | Public                                     |                    |            | portal            |
| GET    | /v1/public/facets                                    | Public                                     |                    |            | portal            |
| GET    | /v1/public/insights                                  | Public                                     |                    |            | portal            |
| GET    | /v1/public/sitemap                                   | Public                                     |                    |            | portal            |
| POST   | /v1/public/listings/:id/contact                      | Public                                     |                    |            | portal            |
| POST   | /v1/public/listings/:id/enquiries                    | Public                                     |                    |            | portal            |
| POST   | /v1/public/listings/:id/reports                      | Public                                     |                    |            | portal            |
| GET    | /v1/agency                                           | AuthGuard, TenantGuard                     | agency:read        |            | tenancy           |
| PATCH  | /v1/agency                                           | AuthGuard, TenantGuard                     | agency:write       |            | tenancy           |
| POST   | /v1/agency/onboarding/complete                       | AuthGuard, TenantGuard                     | agency:write       |            | tenancy           |
| GET    | /v1/agency/settings                                  | AuthGuard, TenantGuard                     | agency:settings    |            | tenancy           |
| PATCH  | /v1/agency/settings                                  | AuthGuard, TenantGuard                     | agency:settings    |            | tenancy           |
| GET    | /v1/members                                          | AuthGuard, TenantGuard                     | member:read        |            | tenancy           |
| PATCH  | /v1/members/:id                                      | AuthGuard, TenantGuard                     | member:write       |            | tenancy           |
| POST   | /v1/members/:id/suspend                              | AuthGuard, TenantGuard                     | member:suspend     |            | tenancy           |
| POST   | /v1/members/:id/reactivate                           | AuthGuard, TenantGuard                     | member:suspend     |            | tenancy           |
| GET    | /v1/teams                                            | AuthGuard, TenantGuard                     | team:read          |            | tenancy           |
| POST   | /v1/teams                                            | AuthGuard, TenantGuard                     | team:write         |            | tenancy           |
| PATCH  | /v1/teams/:id                                        | AuthGuard, TenantGuard                     | team:write         |            | tenancy           |
| DELETE | /v1/teams/:id                                        | AuthGuard, TenantGuard                     | team:write         |            | tenancy           |
| GET    | /v1/invitations                                      | AuthGuard, TenantGuard                     | member:invite      |            | tenancy           |
| POST   | /v1/invitations                                      | AuthGuard, TenantGuard                     | member:invite      |            | tenancy           |
| DELETE | /v1/invitations/:id                                  | AuthGuard, TenantGuard                     | member:invite      |            | tenancy           |
| GET    | /v1/audit-logs                                       | AuthGuard, TenantGuard                     | audit:read         |            | tenancy           |
| POST   | /v1/invitations/accept                               | ThrottlerGuard                             |                    | 10/min     | tenancy           |
| GET    | /v1/viewings                                         | AuthGuard, TenantGuard                     | crm:read           |            | viewings          |
| GET    | /v1/viewings/availability                            | AuthGuard, TenantGuard                     | crm:read           |            | viewings          |
| GET    | /v1/viewings/:id                                     | AuthGuard, TenantGuard                     | crm:read           |            | viewings          |
| POST   | /v1/viewings                                         | AuthGuard, TenantGuard                     | crm:write          |            | viewings          |
| PATCH  | /v1/viewings/:id                                     | AuthGuard, TenantGuard                     | crm:write          |            | viewings          |
| POST   | /v1/viewings/:id/status                              | AuthGuard, TenantGuard                     | crm:write          |            | viewings          |
| POST   | /v1/webhooks/voice/vapi                              | Public                                     |                    |            | voice             |
| GET    | /v1/ai-calling/status                                | AuthGuard, TenantGuard                     | crm:read           |            | voice             |
| GET    | /v1/ai-calling/scripts                               | AuthGuard, TenantGuard                     | crm:read           |            | voice             |
| POST   | /v1/ai-calling/scripts                               | AuthGuard, TenantGuard                     | crm:manage         |            | voice             |
| PATCH  | /v1/ai-calling/scripts/:id                           | AuthGuard, TenantGuard                     | crm:manage         |            | voice             |
| POST   | /v1/ai-calling/calls                                 | AuthGuard, TenantGuard                     | crm:write          | 30/min     | voice             |
| POST   | /v1/ai-calling/calls/bulk                            | AuthGuard, TenantGuard                     | crm:write          | 5/min      | voice             |
| GET    | /v1/calls                                            | AuthGuard, TenantGuard                     | crm:read           |            | voice             |
| GET    | /v1/calls/:id                                        | AuthGuard, TenantGuard                     | crm:read           |            | voice             |
| GET    | /v1/voice/lines                                      | AuthGuard, TenantGuard                     | integration:manage |            | voice             |
| POST   | /v1/voice/lines                                      | AuthGuard, TenantGuard                     | integration:manage |            | voice             |
| PATCH  | /v1/voice/lines/:id                                  | AuthGuard, TenantGuard                     | integration:manage |            | voice             |
| GET    | /v1/whatsapp/accounts                                | AuthGuard, TenantGuard                     | integration:manage |            | whatsapp          |
| POST   | /v1/whatsapp/accounts                                | AuthGuard, TenantGuard                     | integration:manage |            | whatsapp          |
| POST   | /v1/whatsapp/accounts/direct                         | AuthGuard, TenantGuard, PlatformAdminGuard | integration:manage |            | whatsapp          |
| POST   | /v1/whatsapp/accounts/:id/disconnect                 | AuthGuard, TenantGuard                     | integration:manage |            | whatsapp          |
| GET    | /v1/conversations                                    | AuthGuard, TenantGuard                     | conversation:read  |            | whatsapp          |
| GET    | /v1/conversations/:id/messages                       | AuthGuard, TenantGuard                     | conversation:read  |            | whatsapp          |
| POST   | /v1/conversations/:id/messages                       | AuthGuard, TenantGuard                     | conversation:reply |            | whatsapp          |
| POST   | /v1/conversations/:id/takeover                       | AuthGuard, TenantGuard                     | conversation:reply |            | whatsapp          |
| POST   | /v1/conversations/:id/release-to-ai                  | AuthGuard, TenantGuard                     | conversation:reply |            | whatsapp          |
| GET    | /v1/webhooks/whatsapp                                | Public                                     |                    |            | whatsapp          |
| POST   | /v1/webhooks/whatsapp                                | Public                                     |                    |            | whatsapp          |
