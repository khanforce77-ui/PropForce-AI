# Owner approval required

| #   | Action                                              | Why approval                        | Cost                 |
| --- | --------------------------------------------------- | ----------------------------------- | -------------------- |
| 1   | Upgrade Vercel to Pro (launch day)                  | Paid; Hobby forbids commercial use  | ~USD 20/member/month |
| 2   | Rotate OpenAI key and Meta system user token        | Credential rotation                 | Free                 |
| 3   | Turnstile keys for portal captcha                   | Account creation                    | Free                 |
| 4   | Database certificate check (verify-full)            | Production config change            | Free                 |
| 5   | Restrict database network (needs Vercel static IPs) | Production network change           | Pro add-on           |
| 6   | Scope AWS IAM user                                  | IAM change                          | Free                 |
| 7   | 14-day backups / point-in-time restore              | Small storage cost                  | Low                  |
| 8   | Set `PORTAL_ALLOW_INDEXING=true`                    | Makes propforce.io public to Google | Free                 |
| 9   | Choose payment provider and prices                  | Billing                             | Provider fees        |
| 10  | Lawyer review of privacy policy and terms           | Legal                               | Fees                 |
| 11  | Merge this branch's PR                              | Production deploy                   | Free                 |
