---
name: nest-boot-file
description: Manage database-backed user and workspace files, staged direct-to-S3 uploads, tracked FileReference ownership, JWT-signed download redirects, and Markdown embedded images with @nest-boot/file in Nest Boot v8. Use when configuring FileModule.forRoot / forFeature, calling createTemporaryFileUploads / createWorkspaceFile / createUserFile, streaming server uploads via uploadWorkspaceFile / importWorkspaceFile, maintaining FileReference rows with replaceFileReferences, rewriting Markdown image URLs, or running file and schedule cleanup workers.
---

# Nest Boot v8 Staged S3 Files, References & Signed Links (`@nest-boot/file`)

`@nest-boot/file` (`^8.2.0`) manages `UserFile` and `WorkspaceFile` records across PostgreSQL (with RLS) and an S3-compatible bucket—completely replacing legacy `@nest-boot/staged-upload` and `@nest-boot/staged-upload-graphql`.

## Core Principles

1. **Root `FileModule` configuration + per-domain `FileModule.forFeature([Owner])` + direct `FileModule` imports.**
   - Configure `FileModule` (or `FileModule.forRoot(options)` / `forRootAsync(options)`) once in `AppModule`. It reads `S3_BUCKET`, `S3_*` credentials/endpoint, `DATABASE_URL`, `APP_SECRET`, and `APP_URL` (JWT issuer) by default.
   - Register domain owner entities via `FileModule.forFeature([Issue, Comment])` in their respective domain modules: this wires stored generated FK columns (`ON DELETE CASCADE`) on `file_reference` and automatically attaches a paginated `files(first: ...)` `@ResolveField` (`WorkspaceFileConnection` or `UserFileConnection`) onto non-root GraphQL `@ObjectType()` owners.
   - Import static `FileModule` in any feature module that injects `FileService`, `UserFileService`, or `WorkspaceFileService`.

2. **All uploads stage through `tmp/` before promotion to `files/YYYY/MM/DD/<uuidv7>.<ext>`.**
   - **Browser uploads**: Call GraphQL `createTemporaryFileUploads(input: [{ name, mimeType, fileSize }])` (up to 100 files, validated against `upload.limits`), `POST` multipart form data directly to S3 `url` with `fields` + `file`, then call `createWorkspaceFile(input: { originalSource: resourceUrl, filename })` (or `createUserFile`, or pass an external HTTP(S) URL protected by `upload.ssrf`).
   - **Server streams/buffers**: Call `workspaceFileService.uploadWorkspaceFile(workspace, { filename, contentType, data })` (or `userFileService.uploadUserFile`).
   - Configure a 1-day S3 bucket expiration rule on the `tmp/` prefix (respecting any configured storage `rootPath`).

3. **Keep permanent references synchronized inside write transactions via `replaceFileReferences`.**
   Inside the owner entity's create/update `em.transactional(...)` callback, call `await replaceFileReferences(em, ownerEntity, fileIds)`. Hard-deleting an owner cascades to its `file_reference` rows; soft-deleted/archived/trashed owners retain their references until permanently purged.

4. **Store unsigned `/api/files/<key>#file=<id>` addresses at rest and sign 24-hour JWT links on read.**
   - `FileRedirectController` serves `GET /files/*key` (mounted at `/api/files/*` when Nest's global prefix is `api`, `@Public()`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`). Verifying `?token=<jwt>` (`/.well-known/jwks.json`) issues a `302` redirect to a matching-TTL presigned S3 `GetObject` URL; `/api/files/_missing` (or `/api/files/404`) returns HTTP `404`.
   - Never persist expiring `?token=...` query strings in Markdown columns. Strip query parameters on write (keeping `#file=<id>` or extracting the UUIDv7 from `files/YYYY/MM/DD/<id>.<ext>`), lock and verify referenced `WorkspaceFile` rows, call `replaceFileReferences`, and re-sign image URLs dynamically in `@ResolveField` when the caller has `can("read", WorkspaceFile)`.

5. **Run both `file` and `schedule` queue workers in production.**
   `createUserFile` / `createWorkspaceFile` promote staged files asynchronously on the `file` queue (`PENDING -> PROCESSING -> READY | FAILED`), while `FileRetentionScheduler` (`schedule` queue) reconciles stalled imports every minute and purges `DELETING`, orphaned (`user_id IS NULL AND workspace_id IS NULL`), and abandoned >24h rows from S3 and PostgreSQL hourly:
   ```bash
   pnpm exec nb queue start --queue file --queue schedule
   ```

## References

- [Upload Flows, `FileModule.forFeature`, Markdown Signing & Workers](references/uploads-references-and-markdown.md) — Complete configuration, CASL subjects (`UserFile` / `WorkspaceFile`), `replaceFileReferences`, and the `FileMarkdownService` persist/sign pattern.
