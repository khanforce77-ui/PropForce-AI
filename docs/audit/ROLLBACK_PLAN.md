# Rollback plan

| Change             | Rollback                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any web/API deploy | Vercel → propforce-ai → Deployments → previous READY deployment → "Promote to Production" (instant). Last known good before this audit: commit e4f3b0d (`dpl_6PMFgY6V5ELjU4BSsS1ziszYvwyk`) |
| Code               | `git revert <merge commit>` on main, push, wait for the production build                                                                                                                    |
| Rate-limit storage | Set `RATE_LIMIT_STORE=memory` in Vercel Production and redeploy                                                                                                                             |
| Trust proxy        | Set `TRUST_PROXY=false` and redeploy                                                                                                                                                        |
| Ignored build step | Vercel project settings → Git → Ignored Build Step → clear                                                                                                                                  |
| Database           | Restore from snapshot `propforce-pre-audit-2026-12-06` to a new instance (BACKUP_AND_RECOVERY.md)                                                                                           |
| Migrations         | None in this audit                                                                                                                                                                          |
