# Accessibility report

## Automated checks (axe, WCAG 2.0/2.1/2.2 A and AA rules)

`apps/web/e2e/accessibility.spec.ts` runs axe in the Playwright job on the CRM's public pages.

| Page                     | Before                                                            | After                |
| ------------------------ | ----------------------------------------------------------------- | -------------------- |
| /login                   | 0 violations                                                      | 0                    |
| /register                | 1 serious: `link-in-text-block` (links told apart by colour only) | 0 (links underlined) |
| /register?type=developer | 1 serious: same rule                                              | 0                    |
| /forgot-password         | 0                                                                 | 0                    |

Run locally 2026-12-06: 4/4 pass after the fix.

## Not yet covered

- Signed-in CRM screens and the public portal (the portal needs the live API to render).
- Manual keyboard, focus-order and screen-reader testing.
- Viewport checks at 360–1920 px.

Passing axe is not full WCAG 2.2 AA compliance; automated rules catch only part of the issues.
