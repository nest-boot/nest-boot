---
"@nest-boot/auth": minor
"@nest-boot/custom-field": minor
"@nest-boot/custom-view": minor
"@nest-boot/file": minor
---

Rename GraphQL mutations and their dedicated input and result types to put the resource first. For example, use `workspaceCreate`, `WorkspaceCreateInput` and `WorkspaceCreatePayload`. This is a breaking change. Update operation documents, response keys and TypeScript imports, then regenerate client types. No aliases are provided.
