---
"@nest-boot/eslint": minor
---

Enable `nest-boot/database-no-entity-construction` in the recommended preset. Use `repository.create()` to run the ID generator of the current connection. The rule checks the constructed instance type, so mapped DTOs remain constructible. Test files are exempt by default.
