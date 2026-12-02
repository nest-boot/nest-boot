---
"@nest-boot/auth": minor
---

Derive `WorkspaceMember.type` (`USER` | `SERVICE_ACCOUNT`) as a PostgreSQL `GENERATED ALWAYS AS (...) STORED` column from `user_id` and remove the redundant `workspace_member_type_user_check` constraint.
