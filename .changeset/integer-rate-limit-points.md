---
"@nest-boot/graphql-rate-limit": patch
---

Require non-negative safe integers for GraphQL costs, reservations and refunds. Validate numeric rate limit settings at startup. The Redis driver rounds existing fractional balances down on their next adjustment to match the whole points previously reported.
