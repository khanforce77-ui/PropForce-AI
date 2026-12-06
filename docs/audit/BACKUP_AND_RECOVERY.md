# Backup and recovery

| Item                  | State (2026-12-06)                                     |
| --------------------- | ------------------------------------------------------ |
| Automated RDS backups | On, retention 1 day, window 20:29–20:59 UTC, encrypted |
| Manual snapshot       | `propforce-pre-audit-2026-12-06` (available)           |
| Files                 | Inside the database, so covered by the same backups    |
| Config                | Vercel env vars (not exported); code in GitHub         |
| Restore tested        | No                                                     |

Targets proposed: RPO 5 minutes (point-in-time restore), RTO 1 hour.

## Restore procedure (to a new instance, never over production)

1. AWS console → RDS → Snapshots (or Automated backups → Restore to point in time).
2. Restore as `propforce-restore-YYYYMMDD`, same subnet group and security group.
3. Point a test deployment at it and check `/health/ready` and a sign-in.
4. Only if production must be replaced: switch `DATABASE_URL` in Vercel Production and redeploy.
