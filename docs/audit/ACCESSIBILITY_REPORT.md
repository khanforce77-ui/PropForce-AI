# Accessibility report

Not tested in this round. No browser-based accessibility run (Lighthouse/axe) or manual keyboard and screen-reader check has been done yet, so no score or WCAG claim is made. The Playwright suite covers sign-in, 2FA, onboarding and invitations, which shows these flows work by keyboard-driven automation but is not an accessibility audit.

Next step: run axe in the existing Playwright e2e job for the auth pages and the portal home/listing pages, and fix contrast, labels and focus issues it finds.
