# @nest-boot/file

`FileModule`, `UserFileModule`, and `WorkspaceFileModule` manage user-owned and workspace-owned files in a MikroORM database and an S3-compatible bucket. Configure `FileModule.forRoot(options)` or `forRootAsync(options)` at most once in the root module, and import bare `FileModule` in feature modules that inject `FileService` (bare `FileModule` does not mount `FileRedirectController` or `TemporaryFileUploadResolver`). Import `UserFileModule` and/or `WorkspaceFileModule` to enable each ownership scope and inject `UserFileService` or `WorkspaceFileService`. The module imports `JwtModule` and uses the shared database and Auth configuration. Set the JWT issuer with `APP_URL`, or configure `JwtModule.forRoot({ issuer })` at the application root. Set `DATABASE_URL` and `APP_SECRET` (or configure their modules explicitly), and configure the bucket through `s3.bucket` or `S3_BUCKET`. Each explicit `s3` setting overrides its corresponding `S3_*` environment variable.

When `configService.isTesting` is true (`NODE_ENV=testing`) and no S3 endpoint is configured (through `s3` options, `S3_ENDPOINT_URL`, `S3_INTERNAL_ENDPOINT_URL`, `AWS_ENDPOINT_URL_S3`, `AWS_ENDPOINT_URL`, or an active AWS shared config profile `endpoint_url`), `FileModule` loads the optional `fauxqs` peer dependency (`pnpm add -D fauxqs`), starts an isolated in-memory loopback S3 server (`http://127.0.0.1:<port>`) on module initialization, pre-creates the bucket (defaulting `bucket`, `accessKeyId`, and `secretAccessKey` to `"testing"` with `region: "us-east-1"` and `forcePathStyle: true` when omitted), and closes the server on application shutdown. Explicit or profile-configured endpoint settings still take precedence, so E2E suites can target RustFS, MinIO, or AWS S3 when configured.

Browser uploads, Node.js streams and external URL imports all start in `tmp/`. Configure the bucket lifecycle to expire that prefix. Before copying an object to `files/YYYY/MM/DD/`, the module commits a `PENDING` File with its destination key. The copy uses the staged object's ETag. A failed copy or rolled-back owner edit leaves a record for the retention worker to clean up. A successful transaction publishes the File as `READY`.

```ts
// Root AppModule
FileModule.forRoot({
  fileRedirectController: { path: "files", decorators: [Public()] },
  temporaryFileUploadResolver: { decorators: [] },
  s3: { bucket: "project-files" },
  upload: {
    limits: [{ mimeTypes: ["image/*"], fileSize: "5MB" }],
  },
});
// Opt into ownership scopes in AppModule (or via .forFeature(...) in domain modules):
// imports: [..., UserFileModule, WorkspaceFileModule]

// Domain module owning workspace-scoped file references:
// imports: [FileModule.forFeature([IssueDescriptionFile, IssueAttachment])]
```

`fileRedirectController` and `temporaryFileUploadResolver` are synchronous top-level options on both `FileModule.forRoot` and `FileModule.forRootAsync`. Ownership scopes are opt-in via standalone modules: importing `UserFileModule` enables `UserFileService`, `UserFileResolver`, `UserFilesResolver`, and user-scoped database mappings; importing `WorkspaceFileModule` enables `WorkspaceFileService`, `WorkspaceFileResolver`, `WorkspaceFilesResolver`, and workspace-scoped database mappings. CASL permissions use `UserFile` and `WorkspaceFile` as subject types; the built-in GraphQL lists use `UserFileConnection` and `WorkspaceFileConnection`.

All allowed MIME types default to `"1GB"` (1,073,741,824 bytes), the maximum per file. Set smaller limits in `upload.limits` using integer byte counts or size strings such as `"5MB"`.

`upload.expiresIn` controls the temporary form and preview link lifetime in seconds. `upload.timeout` sets the server-side upload timeout in milliseconds. `upload.ssrf` configures external URL fetches. Set `redirect.expiresIn` independently for signed file links (and `redirect.baseURL` to prefix signed download links). Both lifetimes default to 86,400 seconds. Use top-level `fileRedirectController: { path, decorators }` to change the route or class decorators for signed downloads (defaulting to `{ path: "files", decorators: [Public()] }`).

## Asynchronous GraphQL imports

`userFileCreate(input: { originalSource, filename })` and `workspaceFileCreate(input: { originalSource, filename })` accept a signed temporary URL or an external HTTP(S) URL and return a `UserFile` or `WorkspaceFile` with status `PENDING`. Run the `file` worker with `nb queue start --queue file`. Run the `schedule` worker for recovery and retention. All processes must share a database, bucket and Redis queue prefix. Use `queue.prefix` to isolate file jobs and `queue.connection` to override the Redis connection from `REDIS_URL`.

Poll `currentUser { file(id: $id) { status url } }` or `currentWorkspace { file(id: $id) { status url } }` in the owning scope. The worker marks the file `PROCESSING` while staging and copying. A successful copy publishes `READY` and enables the signed URL. Invalid sources and exhausted retries leave a queryable `FAILED` file. Delete it or submit a new import. Only ready files appear in lists and can be attached to other resources.

The database stores the import source until completion or deletion. Redis jobs contain only the file ID. A scheduled scan redelivers outstanding imports if dispatch was interrupted. Conditional create grants require inspecting source metadata before accepting the request. The worker verifies the staged object again before publishing. The external source is fetched once.

## Temporary downloads

A trusted server or queue processor can upload a buffer or stream without creating a File record.

```ts
const key = await fileService.uploadTemporaryFile({
  filename: "report.pdf",
  contentType: "application/pdf",
  data: pdfBuffer,
});
const url = await fileService.signTemporaryFileUrl(key, {
  expiresIn: 3600,
  mimeType: "application/pdf",
});
```

Authorize access before signing. Only pass keys from trusted server state. Anyone holding the link can use it until expiry. The existing `/files` redirect verifies the token and signs the S3 request for the remaining lifetime. Omit `mimeType` to force an attachment. Set a one-day lifecycle rule on `tmp/` under the configured storage root. Signing again does not extend object retention.

## Server-side uploads

`uploadUserFile` accepts a user ID or `User` entity, and `uploadWorkspaceFile` accepts a workspace ID or `Workspace` entity. Inject `UserFileService` or `WorkspaceFileService` in a trusted server or queue processor to upload a stream or buffer. Each method stages the data, creates the File, copies the object and returns the persisted `READY` file view.

```ts
const saved = await workspaceFileService.uploadWorkspaceFile(workspace, {
  filename: "report.pdf",
  contentType: "application/pdf",
  data: pdfStream,
});
```

To import an external HTTP(S) URL or a signed temporary URL in an authenticated request context, use `userFileService.importUserFile` or `workspaceFileService.importWorkspaceFile`. Each service checks create permission on `UserFile` or `WorkspaceFile` and applies the configured source, size and MIME type rules.

```ts
const input = { originalSource: url, filename: "report.pdf" };
const ready = await workspaceFileService.importWorkspaceFile(input);
const pending = await workspaceFileService.importWorkspaceFile(input, {
  background: true,
});
```

The default call completes the import before returning. The background form persists a `PENDING` file and dispatches it to the file worker.

## Files and references

### Single and multiple attachments

The business module defines the relationship. `mixinWorkspaceFile(BaseEntity)` supplies `workspace` and `file`. For personal files, pair `mixinUserFile(BaseEntity)` with `@UserManyToOne`. Each link has its own ID and timestamps. The business record keeps its native ID type.

```ts
import type { Ref } from "@mikro-orm/core";
import { Entity, Unique } from "@mikro-orm/decorators/legacy";
import { mixinWorkspace, WorkspaceManyToOne } from "@nest-boot/auth";
import { BaseEntity, mixinPosition } from "@nest-boot/database";
import { FileModule, mixinWorkspaceFile } from "@nest-boot/file";

@Entity()
class Post extends mixinWorkspace(BaseEntity) {}

@Entity()
@Unique({ properties: ["post"] })
class PostCover extends mixinWorkspaceFile(BaseEntity) {
  @WorkspaceManyToOne(() => Post, { deleteRule: "cascade" })
  post!: Ref<Post>;
}

@Entity()
@Unique({ properties: ["post", "file"] })
class PostImage extends mixinPosition(mixinWorkspaceFile(BaseEntity)) {
  @WorkspaceManyToOne(() => Post, { deleteRule: "cascade" })
  post!: Ref<Post>;
}

export const postFiles = FileModule.forFeature([PostCover, PostImage]);
```

Import `postFiles` in the domain module. The unique constraint allows one cover per post and one link per distinct image. Supply a position when creating ordered images. The scoped foreign keys enforce a shared workspace. Hard deletion cascades through the declared foreign keys. Soft deletion keeps the links.

Authorize the record and files before writing. In a transaction, lock the record when editing, then use the business repository to load its links, remove obsolete rows and create missing rows. The project manager example uses `FileMarkdownService.sync` for this step. Omitted Markdown leaves the links intact. Clearing the Markdown removes all its links. The domain decides when to update the record’s timestamp.

For standalone MikroORM, register your business entities alongside the `entities` and `discovery` returned by `createFileMapping([PostCover, PostImage])`. Generate a migration whenever registrations change.

Detaching a file or deleting its business record removes the corresponding links. The file stays in the library after the last link is removed. Use `workspaceFileDelete` or `userFileDelete` to delete it explicitly.

### GraphQL fields for linked files

Define fields such as `Issue.descriptionFiles` and `Comment.bodyFiles` on the owning types. In the domain service, authorize the parent and restrict `listWorkspaceFiles` or `listUserFiles` to the file IDs linked to that parent.

Use `WorkspaceFileConnectionArgs` or `UserFileConnectionArgs` for both library and linked file fields. Select `used` on a file to check whether it has any visible links. Filter with `filter: { used: false }` or `query: "used:false"` to find unused files. Both forms return an empty page on a field restricted to linked files.

Use `query: "release used:false"` to find unused files with the word `release` in their names, such as `Project Release notes.txt`. Full-text search uses the standard tokenizer. A name like `release.txt` can form a single token. Quote terms containing punctuation, for example `query: "\"release.txt\""`.

GraphQL resolves `used` on demand at a cost of one point per file. The loader batches concurrent checks under the caller's database session. Ordinary reads skip the usage expression unless a filter requires it. In application code, call `workspaceFileService.isWorkspaceFileUsed(file)` or `userFileService.isUserFileUsed(file)`. Direct MikroORM reads can request the lazy property with `populate: ["used"]`.

## HTTP and GraphQL

Root registration exposes `temporaryFileUploadCreate` for direct uploads, `User.file` / `User.files` with `userFileCreate` / `userFileUpdate` / `userFileDelete` when `UserFileModule` is imported, and `Workspace.file` / `Workspace.files` with `workspaceFileCreate` / `workspaceFileUpdate` / `workspaceFileDelete` when `WorkspaceFileModule` is imported. Temporary forms and signed downloads default to 24 hours. Use top-level `temporaryFileUploadResolver: { decorators }` on `FileModule.forRoot` / `forRootAsync` to attach class decorators to the temporary upload mutation resolver. Downloads use `/files/*` under the global prefix. Signed links carry the recorded file MIME type. The redirect accepts permanent and temporary file keys and applies the same inline preview policy as temporary uploads. Missing MIME types fall back to an `application/octet-stream` attachment. Missing files resolve to an empty HTTP 404 at `/files/404`.

`listUserFiles(args, where?)` and `listWorkspaceFiles(args, where?)` accept MikroORM criteria typed as `ObjectQuery<UserFile>` and `ObjectQuery<WorkspaceFile>`. Both accept common fields such as `filename` and `status`. Use only mapped properties in service queries. MikroORM rejects unmapped fields at runtime. Personal file criteria can also use `user`, and workspace file criteria can use `workspace`, `createdBy`, and `lastModifiedBy`. For example, `workspaceFileService.listWorkspaceFiles({ first: ids.length }, { id: { $in: ids } })` returns a connection for 1–100 file IDs. PostgreSQL RLS and explicit owner scope predicates isolate personal and workspace files even when both session variables are set.

`getUserFile` / `getWorkspaceFile` load the file in the authenticated scope and check read access, returning `null` for missing files, files from another owner or scope and files pending deletion. `signUserFileUrl` / `signWorkspaceFileUrl` batch concurrent reads under RLS and authorize each file using persisted metadata before signing. These reads preserve unsaved edits in the current manager. `userFileUpdate` / `workspaceFileUpdate` accept only `filename` and `alt` for a ready file. `userFileDelete` / `workspaceFileDelete` mark the file for cleanup and return its ID. Inject `FileService` for shared URL helpers (`getFileUrl`, `parseFileUrl`, `missingFileUrl`, `isTemporaryFile`).

When using multiple object-storage modules in one application, allocate separate bucket prefixes and route paths.
