---
name: nest-boot-file
description: Manage database-backed user and workspace files, staged direct-to-S3 uploads, tracked FileReference ownership, JWT-signed download redirects, and Markdown embedded images with @nest-boot/file in Nest Boot v8. Use when configuring FileModule.forRoot / forRootAsync (fileRedirectController, temporaryFileUploadResolver), enabling UserFileModule / WorkspaceFileModule and their .forFeature([Owner]) registrations, calling createTemporaryFileUploads / createWorkspaceFile / createUserFile, streaming server uploads via uploadWorkspaceFile / importWorkspaceFile, maintaining FileReference rows with replaceFileReferences, rewriting Markdown image URLs, or running file and schedule cleanup workers.
---

# Nest Boot v8 Staged S3 Files, References & Signed Links (`@nest-boot/file`)

`@nest-boot/file` (`^8.2.0`) manages `UserFile` and `WorkspaceFile` records across PostgreSQL (with RLS) and an S3-compatible bucket—completely replacing legacy `@nest-boot/staged-upload` and `@nest-boot/staged-upload-graphql`.

The scoped services return managed `UserFile` and `WorkspaceFile` entities. They use MikroORM single-table inheritance on `File`, which the lifecycle service queries across both kinds.

## Core Principles

1. **Configure `FileModule.forRoot` / `forRootAsync` at root and register scoped owners via `UserFileModule` / `WorkspaceFileModule`.**
   - Call `FileModule.forRoot(options)` (or `FileModule.forRootAsync(options)`) once in `AppModule`. Pass structural options synchronously at the top level of `forRoot` / `forRootAsync` (not inside `useFactory`):
     - `fileRedirectController?: { path?: string; decorators?: readonly ClassDecorator[] }` — mounts `FileRedirectController` (defaults to `{ path: "files", decorators: [Public()] }`).
     - `temporaryFileUploadResolver?: { decorators?: readonly ClassDecorator[] }` — mounts `TemporaryFileUploadResolver` and configures its class decorators (defaults to `{ decorators: [] }`).
   - Runtime options (`s3`, `queue`, `redirect: { baseURL?, expiresIn? }`, `upload: { ssrf?, expiresIn?, timeout?, limits? }`) stay in `FileModuleOptions` (or `useFactory` return value); by default it reads `S3_BUCKET`, `S3_*` credentials/endpoint, `DATABASE_URL`, `APP_SECRET`, and `APP_URL` (JWT issuer). (`FileModule.forFeature`, `owners`, and `scopes` do not exist.)
   - Enable user- and/or workspace-scoped files in each domain module whose entity owns file references via `UserFileModule.forFeature([UserOwner])` or `WorkspaceFileModule.forFeature([WorkspaceOwner])` to wire the generated foreign keys on `file_reference` and inject the scope service. Compose `mixinUserFileReferences` or `mixinWorkspaceFileReferences` on GraphQL owners that expose paginated `files(first: ...)`.
   - Keep GraphQL-decorated bases adjacent. If a plain superclass separates the concrete `@ObjectType` from the mixin, declare `HasUserFileReferences` or `HasWorkspaceFileReferences` explicitly in `implements`.
   - For direct SDL generation with `GraphQLSchemaFactory.create()`, include the enabled scopes' `UserFileReferenceOwnerResolver` or `WorkspaceFileReferenceOwnerResolver` to capture pagination arguments.
   - Import static `FileModule` (for `FileService`), `UserFileModule` (for `UserFileService`), or `WorkspaceFileModule` (for `WorkspaceFileService`) in service-only feature modules—never call `FileModule.forRoot()` / `forRootAsync()` in feature modules. Because `UserFileModule` and `WorkspaceFileModule` are non-configurable modules (no `.forRoot()`), they may also be imported directly in `AppModule` if you want a scope enabled without any domain `.forFeature(...)` registration.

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

- [Upload Flows, Owners, Markdown Signing & Workers](references/uploads-references-and-markdown.md) — Complete configuration, CASL subjects (`UserFile` / `WorkspaceFile`), `replaceFileReferences`, and the `FileMarkdownService` persist/sign pattern.
