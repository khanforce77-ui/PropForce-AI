# Performance audit

## Measured

| Item                    | Value                                                                                         | How                        |
| ----------------------- | --------------------------------------------------------------------------------------------- | -------------------------- |
| Web app JS (all chunks) | 2,024 KB raw, 56 files; largest 480 KB (contains zod)                                         | `next build` on 2026-12-06 |
| Portal JS (all chunks)  | 712 KB raw, 12 files; largest 222 KB                                                          | `next build`               |
| Portal rendering        | Home, guides, legal pages static (revalidate 1 min); listing and search pages server-rendered | build output               |
| API cold start          | Nest app boots per instance (logs show ~1.5 s from start to ready)                            | Vercel logs                |

## Not measured

Lighthouse scores, LCP/CLS/INP/TBT and API latency percentiles were not measured. This environment cannot load propforce.io over HTTPS, and a local portal needs the live API. No numbers are given rather than invented. To measure: run PageSpeed Insights on https://propforce.io and a listing page, or Lighthouse in Chrome DevTools (mobile, simulated throttling), and record them in PERFORMANCE_COMPARISON.md.

## Opportunities (not changed)

- Web app: zod in the shared client chunk (480 KB raw). Move client-side schemas to `zod/mini` or validate on the server only.
- API cold starts: Nest boots every module on each cold instance; Vercel Pro's fluid compute keeps instances warm.
- Photos from Postgres: move to S3 + CDN; the portal already proxies with cache headers.
