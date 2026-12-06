# PropForce AI: feature inventory

Audit date: 2026-12-06. "Fully implemented" means built, covered by automated tests in CI, and deployed. "Requires verification" means built and tested with stubs, but never run against the real outside service.

| Feature                                         | Status                         | Evidence / notes                                                                             |
| ----------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| Agency accounts, registration, onboarding       | Fully implemented              | `auth`, `tenancy` modules; API + Playwright e2e                                              |
| Agency KYC documents + admin review             | Fully implemented              | `kyc` module (19 routes), flag `platform.require_agency_documents`                           |
| Broker accounts, roles, teams, invitations      | Fully implemented              | `tenancy`; owner/admin/manager/agent permission catalogue                                    |
| Two-factor authentication                       | Fully implemented              | TOTP + recovery codes, required for owners/admins/platform admins                            |
| Property listings / inventory                   | Fully implemented              | `inventory` (15 routes), photos with watermark, permits with expiry auto-hide                |
| Listing review queue + Verified agent badge     | Fully implemented              | PR #45                                                                                       |
| CRM contacts and leads                          | Fully implemented              | `crm` (16 routes), consent records                                                           |
| Buyer requirements                              | Fully implemented              | Lead requirement fields (intent, budget, communities, beds)                                  |
| Seller requirements                             | Partially implemented          | Owners stored as contacts; no separate seller-requirement flow                               |
| Property matching                               | Partially implemented          | Rule-based score (`matching`); semantic re-ranking not built; no automatic client alerts     |
| Contact and listing import                      | Fully implemented              | CSV import with dry run (`import`)                                                           |
| Automated WhatsApp conversations                | Fully implemented              | Webhook, inbox, AI replies delivered since 27 Nov 2026; templates outside 24 h window partly |
| AI inbound calling                              | Requires verification          | Vapi end-of-call webhook; not tested with a live call                                        |
| AI outbound calling, call scripts               | Requires verification          | Scripts, consent, hours, limits tested with stubs; keys set, `voice.outbound_calls` off      |
| Call campaigns (bulk / scheduled calls)         | Requires verification          | PR #59; same as outbound                                                                     |
| WhatsApp campaigns (Lead Booster)               | Requires verification          | Approval flow tested; live sends need an approved marketing template                         |
| Follow-up automation                            | Partially implemented          | Payment reminders (email/SMS/AI call) for developers; no general lead follow-up sequences    |
| Viewing appointments                            | Fully implemented              | `viewings` + calendar page                                                                   |
| Calendar integration (Google)                   | Not implemented (adapter only) | Needs Google OAuth client                                                                    |
| Deal management, commission tracking            | Fully implemented              | `deals` (12 routes), splits, invoice status                                                  |
| ROI / affordability calculator                  | Fully implemented              | `calculator`                                                                                 |
| Marketing studio (brochure, AI captions, UTM)   | Fully implemented              | `marketing`; AI caption quality not checked with real model in browser                       |
| Reporting and analytics                         | Partially implemented          | Revenue, attribution, platform usage; no MRR history or churn                                |
| Subscription management / billing               | Partially implemented          | Plans, caps, usage, manual subscriptions; no payment provider, no prices, trial not enforced |
| Developer accounts + payment reminders          | Requires verification          | Email path via Resend not live-tested; SMS pending; daily cron needs `CRON_SECRET`           |
| Super admin dashboard                           | Fully implemented              | `platform` (41 routes), banners, site content, settings, agency archive                      |
| Public buyer portal                             | Fully implemented              | `apps/portal`, enquiries, hidden numbers, guides, insights                                   |
| Email delivery                                  | Requires verification          | Resend key set; DNS present; no delivery test yet                                            |
| Arabic / RTL interface                          | Not implemented                | English only                                                                                 |
| Mobile applications                             | Not implemented                | Responsive web only; no PWA manifest                                                         |
| Device and gateway management (SIP/GSM/Android) | Not applicable                 | Not in the codebase; voice goes through Vapi                                                 |
| Portal syndication (Bayut / Property Finder)    | Not implemented                | Planned Step 2/3                                                                             |
| DLD permit verification                         | Not implemented                | Permit numbers stored as entered; cross-agency duplicate check only                          |
| Broken                                          | None found                     | No failing CI, no 5xx in the last hour of production logs (Hobby keeps 1 h)                  |
