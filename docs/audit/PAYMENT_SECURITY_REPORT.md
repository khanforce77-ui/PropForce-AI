# Payment security report

No payment provider is connected. Checkout answers "not set up yet"; there are no card fields, no payment webhooks and no stored card data, so PCI DSS scope is currently nil. Plans and subscriptions exist; prices are unset; only platform admins (2FA) set subscriptions, audited. Server enforces plan limits (seats, listings) and spending caps.

When a provider is chosen (Stripe, Telr, PayTabs or Checkout.com): use hosted checkout, verify webhook signatures, store provider event ids for idempotency, never trust the browser's success page, and keep prices server-side. Status: Not Applicable until a provider is chosen (owner decision).
