# Scalability roadmap

Assumptions: 1 active user ≈ 200 API requests/day; peak concurrency ≈ 5% of daily actives.

| Stage  | Users    | Main limits                                                       | Steps                                                                                                                                |
| ------ | -------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Pilot  | ≤100     | db.t4g.micro connections, Hobby plan                              | Vercel Pro, 14-day backups, monitoring                                                                                               |
| Early  | 1,000    | Postgres connections from many serverless instances; bytea photos | RDS Proxy or PgBouncer; S3 + CDN for files; db.t4g.medium; index review with real queries                                            |
| Growth | 10,000   | AI and WhatsApp volume inline in requests                         | Queue (BullMQ/SQS) for AI replies, campaigns and reminders; worker deployment; per-tenant quotas (exist for AI tokens and campaigns) |
| Scale  | 100,000+ | Single-region DB                                                  | Read replicas, partitioning of message/audit tables, UAE region decision                                                             |

Single points of failure today: one RDS instance (single AZ), one Vercel region. One heavy tenant is limited by per-agency AI token caps, campaign daily limits and per-account rate limits. No load test was run (no staging database separate from production).
