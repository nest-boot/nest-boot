---
"@nest-boot/billing": minor
"@nest-boot/billing-stripe": minor
"@nest-boot/billing-waffo-pancake": minor
---

Add workspace-scoped multi-driver subscription billing, raw-body bounded BullMQ webhook fulfillment, resource-first GraphQL catalog/checkout/portal/plan-change/subscription resolvers (including dynamic custom-amount Credits top-ups, direct plan-change confirmation sessions, cancellation, and period-end resumption), atomic `BIGINT` FEFO Credits wallet ledger (`grant`, `consume`, `adjust`, refund reversals, and 1-year default top-up expiration write-offs), and official `StripeBillingDriver` / `WaffoPancakeBillingDriver` adapters with full 8/8 capability parity.
