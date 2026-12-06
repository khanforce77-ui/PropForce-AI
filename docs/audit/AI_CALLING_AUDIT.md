# AI calling audit

Verified architecture: PropForce never streams audio. Vapi runs the call (telephony, speech-to-text, LLM, text-to-speech). PropForce sends a call request and receives end-of-call webhooks.

```mermaid
sequenceDiagram
  participant U as Agent (web)
  participant API as PropForce API
  participant DB as Postgres
  participant V as Vapi
  U->>API: POST /v1/ai-calling/calls (script, contact)
  API->>DB: consent (mayContact), do-not-contact, flag voice.outbound_calls, hours 09-18 Dubai, limits
  API->>V: POST /call (15 s timeout, assistant overrides, white-label)
  V-->>API: webhook status / end-of-call-report (Bearer secret)
  API->>DB: idempotent upsert by call id, outcome, transcript only if policy allows
```

| Area                                   | Finding                                                                                      | Status                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------- |
| Consent and opt-out                    | Every call checks `mayContact` (fail closed); STOP/opt-out recorded                          | Already Secure                         |
| Calling hours                          | `VOICE_CALLING_HOURS`, default 09:00–18:00 Dubai                                             | Already Secure                         |
| Duplicate calls                        | Webhook idempotent by call id; per-day call limits (CALL_LIMIT)                              | Already Secure                         |
| Rate limits                            | Added per-account 30/min single, 5/min bulk                                                  | Fixed and Verified                     |
| Scripts                                | Per-agency, must disclose AI, platform rules appended after agency text                      | Already Secure                         |
| Script versions / rollback             | No version history                                                                           | Unresolved (feature gap)               |
| Transcripts                            | Stored only under full-transcript policy; erasing a contact erases calls                     | Already Secure                         |
| Recordings                             | Not stored by PropForce                                                                      | Not Applicable                         |
| Live calls                             | Never placed during this audit; outbound flag off                                            | Not Tested                             |
| Latency, audio quality, greeting delay | Inside Vapi; not measurable from here                                                        | Not Tested                             |
| UAE rules                              | TDRA telemarketing hours and DNCR registry checks are not automated (DNCR has no public API) | Requires Owner Approval / legal review |
