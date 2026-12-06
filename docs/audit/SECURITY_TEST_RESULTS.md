# Security test results (2026-12-06, local Postgres 16, all migrations)

| Test                                                                                                                           | Result                                                  |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Login limit per client (memory)                                                                                                | Pass: 401, 401, 401, 429                                |
| Limit shared across two app instances (database store)                                                                         | Pass: 401, 401, 401, 429; Retry-After set; no IP stored |
| Visitors behind trusted proxy limited separately                                                                               | Pass                                                    |
| Sixth test email in a minute refused                                                                                           | Pass (429, `Cache-Control: private, no-store`)          |
| Config defaults (database store when deployed, trust proxy on Vercel)                                                          | Pass                                                    |
| Existing suites: cross-agency isolation, invalid/forged tokens, refresh reuse, MFA replay, webhook signatures, upload sniffing | Pass (part of 279)                                      |
| Intrusive tests against production                                                                                             | Not run (by rule)                                       |
