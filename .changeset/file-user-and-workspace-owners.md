---
"@nest-boot/file": minor
---

Support both user-owned (`UserFile`) and workspace-owned (`WorkspaceFile`) managed files and polymorphic file references (`FileModule.forFeature`) backed by shared `file` and `file_reference` tables with scope-aware Row-Level Security, owner-immutability triggers, and `FileModuleOptions.user` / `FileModuleOptions.workspace` toggles:

- Split scoped file views, CASL subjects, GraphQL inputs/connections/resolvers, and services into `UserFile` / `UserFileService` (`uploadUserFile`, `importUserFile`, `listUserFiles`, `getUserFile`, `signUserFileUrl`, `updateUserFile`, `deleteUserFile`) and `WorkspaceFile` / `WorkspaceFileService` (`uploadWorkspaceFile`, `importWorkspaceFile`, `listWorkspaceFiles`, `getWorkspaceFile`, `signWorkspaceFileUrl`, `updateWorkspaceFile`, `deleteWorkspaceFile`), while `FileService` retains shared URL and staging helpers (`getFileUrl`, `parseFileUrl`, `missingFileUrl`, `isTemporaryFile`).
- Expose `User.file(id)` / `User.files(..., used)`, `Workspace.file(id)` / `Workspace.files(..., used)`, `createUserFile` / `updateUserFile` / `deleteUserFile`, `createWorkspaceFile` / `updateWorkspaceFile` / `deleteWorkspaceFile`, and scoped `files` fields on GraphQL object owners registered via `FileModule.forFeature`.
- Make the `File` persistence entity internal-only (omitted from the GraphQL schema) and keep `createdBy` / `lastModifiedBy` workspace member audit fields scoped exclusively to `WorkspaceFile`.
