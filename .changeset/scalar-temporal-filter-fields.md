---
"@nest-boot/graphql-connection": patch
---

Reject `array: true` on `date` and `datetime` filter fields during type checking and schema construction. Keep temporal fields scalar and use `$in`, `$nin` or `$between` for multiple values.
