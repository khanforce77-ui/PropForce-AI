# CRM functionality report

All CRM workflows have API e2e tests that pass (2026-12-06, 279/279). Screens are type-checked and built; most are not browser-tested.

| Workflow                               | Tests                  | Notes                                                                                                      |
| -------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| Leads: create, assign, stage, timeline | crm.e2e                | Agents see own leads; managers see all                                                                     |
| Duplicate contacts                     | crm.e2e, import.e2e    | By phone within agency                                                                                     |
| Imports                                | import.e2e             | Dry run; listings as drafts; no consent assumed. Formula injection: no CSV export exists, so not reachable |
| Listings                               | inventory.e2e          | Permit required to publish; expiry auto-hides                                                              |
| Matching                               | matching.e2e           | Rule-based                                                                                                 |
| Viewings                               | viewings.e2e           | UAE working hours; Google sync pending                                                                     |
| Deals and commissions                  | deals.e2e              | Decimal money; splits ≤ 100%; VAT on top; only managers reopen closed deals; audited                       |
| Calculator                             | calculator.e2e         | DLD 4%, fees as configured; formulas not changed in this audit                                             |
| Revenue reports                        | deals.e2e, billing.e2e | Dubai calendar months                                                                                      |

No calculation errors were found. Seller-requirement flow and lead follow-up sequences are not built (see FEATURE_INVENTORY.md).
