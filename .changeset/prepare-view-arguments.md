---
"@nest-boot/graphql": patch
"@nest-boot/graphql-rate-limit": patch
"@nest-boot/custom-view": patch
---

Prepare selected arguments before running any query or mutation resolver on the Yoga endpoint, even without rate limiting. Refresh them for each accepted subscription event. Invalid saved view IDs and invalid criteria during expansion now reject the entire operation with HTTP 400 and `BAD_USER_INPUT` before any write or reservation.
