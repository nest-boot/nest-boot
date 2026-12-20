---
"@nest-boot/eslint": minor
"@nest-boot/auth": patch
"@nest-boot/custom-field": patch
"@nest-boot/file": patch
"@nest-boot/job-history": patch
"@nest-boot/jwt": patch
---

Align datetime columns with JavaScript `Date` precision so cursor pagination preserves timestamp boundaries. The recommended `nest-boot/database-entity-property-datetime-precision` rule adds missing `length: 3` and reports higher precision without changing it.

Generate and review a migration for existing tables. Reducing timestamp precision rounds sub-millisecond values and can introduce ties.
