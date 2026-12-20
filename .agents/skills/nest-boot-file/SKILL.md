---
name: nest-boot-file
description: Manage database-backed user and workspace files, staged direct-to-S3 uploads, tracked FileReference ownership, JWT-signed download redirects, and Markdown embedded images with @nest-boot/file in Nest Boot v8. Use when configuring FileModule.forRoot / forRootAsync (fileRedirectController, temporaryFileUploadResolver), enabling UserFileModule / WorkspaceFileModule and their .forFeature([Owner]) registrations, calling createTemporaryFileUploads / createWorkspaceFile / createUserFile, streaming server uploads via uploadWorkspaceFile / importWorkspaceFile, maintaining FileReference rows with replaceFileReferences, rewriting Markdown image URLs, or running file and schedule cleanup workers.
---

# Nest Boot file uploads and references

## Configure ownership

Configure `FileModule` once. Pass `fileRedirectController` and `temporaryFileUploadResolver` at registration time because Nest scans their decorators before `useFactory` runs. Resolve storage, redirect, upload and queue options in the factory.

Register owners in the domain with `WorkspaceFileModule.forFeature([Document])` or `UserFileModule.forFeature([Owner])`. This registers owner triggers and the scoped service. Service-only consumers import the static scope module.

Compose the matching file reference mixin for paginated reads. If a plain base interrupts GraphQL inheritance, explicitly implement `HasWorkspaceFileReferences` or `HasUserFileReferences`. Include the scope's owner resolver when generating SDL directly so pagination arguments appear.

## Upload and promote

- Browser uploads start with `createTemporaryFileUploads`. POST the returned fields and file to S3, then pass `resourceUrl` as `originalSource` to `createWorkspaceFile` or `createUserFile`. Poll for `READY` or `FAILED`. Keep SSRF checks enabled for external sources.
- For server-side streams or buffers call `workspaceFileService.uploadWorkspaceFile(workspace, { filename, contentType, data })` or the user equivalent.
- Expire staged objects under `tmp/` after one day, accounting for the storage root path. Run `nb queue start --queue file --queue schedule` for promotion, stalled work and retention.

## Keep references consistent

Persist unsigned file addresses in Markdown. Strip token query strings and retain the file ID. Inside the owner write transaction, lock and verify the scoped file rows, then call `replaceFileReferences(em, owner, fileIds)` with the complete set. Soft deletion keeps references until hard deletion.

Identify owners by table name (`owner_type`) and canonical UUID, bigint or text ID (`owner_id`). A write trigger checks the scope and locks the owner. An `AFTER DELETE` trigger cleans up its references. Keep IDs stable. Migrate the policies, owner checks and triggers when the set of owners changes.

Use `fileService.missingFileUrl` for deleted images. Sign links in `@ResolveField` after checking read permission. Ensure the public redirect route matches the deployed prefix and proxy. The redirect verifies the token and issues a short-lived S3 URL.

## References

- [Upload Flows, Owners, Markdown Signing & Workers](references/uploads-references-and-markdown.md)
