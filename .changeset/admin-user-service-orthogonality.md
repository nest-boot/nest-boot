---
"@nest-boot/auth": minor
---

Separate administrative user management and impersonation from core identity services into a public feature-gated `AdminUserService`, and replace procedural domain `utils/` with internal `@Injectable()` collaborators:

- Extract `AdminUserService` (exported from `@nest-boot/auth` and registered only when `admin.enabled` is `true`, returning `null` otherwise) to own `createUser`, `updateUser`, `deleteUser`, `setUserPassword`, `setUserRoles`, `setUserPermissions`, `listRoles`, `listPermissions`, `banUser`, `unbanUser`, `impersonateUser`, `stopImpersonating`, `impersonateUserSession`, and `stopImpersonatingSession`.
- Slim `UserService` (`constructor(em, options)`) down to core RLS-scoped user reads (`getUser`, `getUserByEmail`, `getUserConnection`, `getUserCount`), `getPasswordPolicy`, and permission/role inspection (`getEffectiveUserPermissions`, `hasPermissions`, `isAdmin`), and remove administrative `impersonateUser` / `stopImpersonating` from `AuthService`.
- Replace transactional procedural `core/utils/*.util.ts` and `workspace/utils/*.util.ts` commands with internal `@Injectable()` collaborators (`AdminUserCredentialService`, `AdminUserModerationService`, `WorkspaceMemberMutationService`, and `WorkspaceInvitationLifecycleService`).
