---
"@nest-boot/eslint": minor
"@nest-boot/auth": patch
---

Apply `database-prefer-repository` to entity access in resolvers, ordinary functions and other production code even when the entity has no repository. The rule no longer scans the TypeScript program for repository declarations. Existing repository, subscriber and test exemptions remain in effect.

Move the workspace write-lock helper into `WorkspaceRepository`. Membership, invitation and workspace mutations keep the lock on their active transaction. Encapsulate the invitation email lookup and its temporary database role in `UserRepository`.
