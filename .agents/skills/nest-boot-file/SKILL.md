---
name: nest-boot-file
description: Manage database-backed user and workspace files, staged direct-to-S3 uploads, business attachment tables, JWT-signed download redirects, and Markdown embedded images with @nest-boot/file in Nest Boot v8. Use when configuring FileModule.forRoot / forRootAsync (fileRedirectController, temporaryFileUploadResolver), enabling UserFileModule / WorkspaceFileModule and registering reference entities with FileModule.forFeature, calling temporaryFileUploadCreate / workspaceFileCreate / userFileCreate, streaming server uploads via uploadWorkspaceFile / importWorkspaceFile, synchronizing attachments with MikroORM, rewriting Markdown image URLs, or running file and schedule cleanup workers.
---

# Nest Boot file uploads and references

## Configure ownership

Configure `FileModule` once. Pass `fileRedirectController` and `temporaryFileUploadResolver` at registration time because Nest scans their decorators before `useFactory` runs. Resolve storage, redirect, upload and queue options in the factory. When `NODE_ENV=testing` (`ConfigService.isTesting`) and no S3 endpoint is configured, `FileModule` automatically starts an isolated loopback `fauxqs` S3 server (`pnpm add -D fauxqs`, defaulting `bucket`, `accessKeyId`, and `secretAccessKey` to `"testing"`) and closes it on shutdown.

Register concrete reference entities in the domain with `FileModule.forFeature([DocumentFile])`. This re-exports the scoped service. Service-only consumers import the static scope module.

Define fields such as `IssueComment.bodyFiles` and `ProjectComment.bodyFiles` on the owning GraphQL type. Use `WorkspaceFileConnectionArgs` or `UserFileConnectionArgs` for both library and linked file fields. Authorize the parent and pass a file ID subquery to the scoped file service.

## Upload and promote

- Browser uploads start with `temporaryFileUploadCreate`. POST the returned fields and file to S3, then pass `resourceUrl` as `originalSource` to `workspaceFileCreate` or `userFileCreate`. Poll for `READY` or `FAILED`. Keep SSRF checks enabled for external sources.
- For server-side streams or buffers call `workspaceFileService.uploadWorkspaceFile(workspace, { filename, contentType, data })` or the user equivalent.
- For temporary downloads without a File record, call `fileService.uploadTemporaryFile(input)`, authorize the recipient, then call `fileService.signTemporaryFileUrl(key, { expiresIn, mimeType })` with the trusted key. The existing redirect handles the signed link.
- Expire staged objects under `tmp/` after one day, accounting for the storage root path. Run `nb queue start --queue file --queue schedule` for promotion, stalled work and retention.

## Keep references consistent

Declare a business attachment entity extending `mixinWorkspaceFile(BaseEntity)` or `mixinUserFile(BaseEntity)`. Add a named relationship such as `@WorkspaceManyToOne(() => Post, { deleteRule: "cascade" }) post!: Ref<Post>`. Use `@Unique({ properties: ["post"] })` for a cover or `@Unique({ properties: ["post", "file"] })` for distinct images. Compose `mixinPosition` for ordered collections. Generate migrations for registration changes.

Save unsigned paths. In the same transaction, authorize and lock the record for editing, verify scoped files, and use the business repositories to add missing links and remove stale ones. The example uses `FileMarkdownService.persist` and `FileMarkdownService.sync`. Omitted fields leave links intact. Soft deletion keeps references until hard deletion.

Domain code controls owner timestamps. Removing the last link keeps the file in the library. Delete files explicitly through the scoped service. Use `isWorkspaceFileUsed(file)` or `isUserFileUsed(file)` on the scoped service for usage checks. GraphQL resolves `used` on demand at a cost of one point per file.

Use `fileService.missingFileUrl` for deleted images. Sign links in `@ResolveField` after checking read permission. Ensure the public redirect route matches the deployed prefix and proxy. The redirect verifies the token and issues a short-lived S3 URL.

## References

- [Upload Flows, Owners, Markdown Signing & Workers](references/uploads-references-and-markdown.md)
