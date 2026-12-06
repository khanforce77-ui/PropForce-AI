# WhatsApp security report

| Check             | Evidence                                                                       | Status                |
| ----------------- | ------------------------------------------------------------------------------ | --------------------- |
| Webhook signature | HMAC-SHA256 over raw body, timing-safe (`packages/whatsapp/src/webhook.ts`)    | Already Secure        |
| Verify handshake  | Timing-safe token compare                                                      | Already Secure        |
| Duplicates        | Unique `wamid` per agency; Meta retries are no-ops                             | Already Secure        |
| Status order      | Delivery statuses only move forward                                            | Already Secure        |
| Token storage     | AES-256-GCM, bound to account id; expiry tracked, reconnect flow               | Already Secure        |
| Tenant isolation  | Forced RLS; webhook reads one routing row                                      | Already Secure        |
| Opt-out           | STOP / إلغاء withdraws consent, switches to human, audited                     | Already Secure        |
| Campaigns         | Marketing consent only, re-checked per send, owner/admin approval, daily limit | Already Secure        |
| AI replies        | Grounded on agency data; hands over to an agent when unsure                    | Already Secure        |
| Live sending      | Not tested in this audit (no real messages sent)                               | Not Tested            |
| Meta App Review   | Pending; agencies must verify their own business for Embedded Signup           | Requires Owner Action |
