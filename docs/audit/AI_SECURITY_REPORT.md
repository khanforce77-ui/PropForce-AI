# AI security report

| Control                            | Evidence                                                                                                                             | Status                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Server-side only                   | OpenAI key only in API env; never `NEXT_PUBLIC_`                                                                                     | Already Secure                 |
| Tool allowlist + strict schemas    | `packages/ai` ToolGateway: allowlist, zod strict, reserved scope fields refused                                                      | Already Secure                 |
| Tenant scope                       | Scope comes from server context, never from the model                                                                                | Already Secure                 |
| Permissions                        | AI permissions ∩ assigned agent's permissions                                                                                        | Already Secure                 |
| Prompt injection                   | Listing text and messages wrapped as untrusted blocks; grounding validator checks prices/beds/sizes                                  | Already Secure                 |
| Output validation                  | Captions refused if numbers don't match listing or promise returns/visas                                                             | Already Secure                 |
| Cost                               | Monthly token cap per agency (`AI_MONTHLY_TOKEN_CAP`), blocking cap hands chat to a human; output token limit per call; 30 s timeout | Already Secure                 |
| Rate limits                        | Added 20/min captions, 10/min KYC AI checks per account                                                                              | Fixed and Verified             |
| Sensitive actions                  | AI cannot change permissions, prices, billing, commissions                                                                           | Already Secure (no such tools) |
| Golden eval set (EN/AR, injection) | Not written                                                                                                                          | Unresolved                     |
| Provider retention                 | OpenAI API data is not used for training by default; retention terms must be in the privacy policy                                   | Requires legal review          |
