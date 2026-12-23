---
"@nest-boot/graphql-connection": patch
---

Reject invalid UUID and bigint cursor IDs, year zero and timestamp offsets outside ±15:59 with `BAD_USER_INPUT` before querying PostgreSQL. UUID cursor IDs must pass `z.uuid()`, including when the ID breaks a sort tie.
