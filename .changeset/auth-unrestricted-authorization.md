---
"@nest-boot/auth": minor
---

Add `AuthAbility.canUnrestricted(action, subjectType)` to check for an explicit grant covering all records and fields of a resource type. Use `authorizeUnrestricted(action, subjectType)` to throw when the check fails.
