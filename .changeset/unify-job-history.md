---
"@nest-boot/job-history": minor
---

Use `job(id: ID!)` for a background job visible to the current user, authorized workspace or administrator session. This replaces `userJob`, `workspaceJob` and `systemJob`. In TypeScript, use `JobService.getJob` for all three lookups.

Migrate `userJobs` to `currentUser.jobs`, `workspaceJobs` to `currentWorkspace.jobs`, and `systemJobs` to the system-only root `jobs`. The former root fields have been removed. Regenerate clients and update response paths before upgrading. No database migration is required.
