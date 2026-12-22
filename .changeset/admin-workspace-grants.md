---
"@nest-boot/auth": minor
---

Unify workspace writes as `workspaceUpdate` and `workspaceDelete`, both returning only `{ id }`. Use `workspaces` for platform access and `currentUser.workspaces` for memberships.

Use the shared GraphQL `Permission` enum and `[namespace.]resource:action` grants. Prefix platform administration with `admin.` for users, sessions, workspaces, system accounts and system account keys. Keep `workspace:create`, personal key and member grants unchanged. For example, `admin.workspace:read` maps to `ADMIN__WORKSPACE__READ`. Both workspace scopes use CASL `read`, `update` and `delete`. Update configuration, stored grants and credentials before deployment. No aliases or automatic data migration are provided.
