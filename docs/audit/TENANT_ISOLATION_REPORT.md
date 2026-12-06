# Tenant isolation report

Isolation is enforced twice: in the API (TenantGuard + permission per route, agent-only scopes use the caller's own membership) and in Postgres (forced RLS keyed on a transaction-local tenant id). A wrong id in a URL, body or header returns 404/403 or no rows.

| Data                                       | API isolation test                                                           | Database policy                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Members, teams, invitations, audit log     | tenancy.e2e (cross-agency)                                                   | Forced RLS                                                             |
| Contacts, leads, consent                   | crm.e2e                                                                      | Forced RLS                                                             |
| Listings, permits, photos                  | inventory.e2e, media.e2e                                                     | Forced RLS; portal policy shows only live listings with a valid permit |
| WhatsApp accounts, conversations, messages | whatsapp.e2e                                                                 | Forced RLS; webhook reads one routing row only                         |
| Calls, scripts, voice lines                | voice.e2e, ai-calling.e2e                                                    | Forced RLS                                                             |
| Campaigns                                  | campaigns.e2e                                                                | Forced RLS                                                             |
| Deals, splits, commissions                 | deals.e2e (cross-agency)                                                     | Forced RLS                                                             |
| Billing subscriptions, caps                | billing.e2e                                                                  | Forced RLS; plan catalogue platform-writable only                      |
| Viewings                                   | viewings.e2e                                                                 | Forced RLS                                                             |
| Payment plans, reminders                   | payment-reminders.e2e (cross-developer)                                      | Forced RLS; cron reads developer list through a narrow policy          |
| KYC documents                              | kyc.e2e                                                                      | Forced RLS                                                             |
| Marketing captions                         | marketing.e2e                                                                | Forced RLS                                                             |
| Schema guard                               | packages/db tests: every `tenant_id` table must have forced RLS and a policy | —                                                                      |

Layers that do not exist: WebSocket, cache, search index, exports, AI retrieval store (AI tools query through the same tenant context). Status: Already Secure, verified by the CI suite (279 API tests passing on 2026-12-06).
