---
"@nest-boot/auth": major
"@nest-boot/jwt": minor
"@nest-boot/queue-api": major
---

Adopt the database BaseEntity for Auth, signing keys and job records. Auth identifiers and their foreign keys now use UUIDs. Migrate existing data, referencing tables and persisted resource identifiers together. Integer-based custom scope policies must set their cast explicitly. Native inserts must supply an ID.
