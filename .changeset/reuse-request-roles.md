---
"@nest-boot/database": patch
---

Reuse existing PostgreSQL request roles and grants in newly generated initialization migrations so a schema owner with both roles can migrate without CREATEROLE or ADMIN OPTION.
