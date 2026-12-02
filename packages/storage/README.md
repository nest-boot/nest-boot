# @nest-boot/storage

`StorageModule` provides a unified global `StorageService` for S3-compatible object storage in NestJS applications.

## Fixed directory layout & unified `uploadFileFromUrl`

To keep bucket layouts predictable, all write and upload operations manage keys automatically under two fixed directories beneath optional `rootPath`:

- `tmp/<uuidv7>.<ext>`: temporary uploads (`createTemporaryFileUploadUrl`, `uploadTemporaryFile`)
- `files/YYYY/MM/DD/<uuidv7>.<ext>`: permanent business files (`uploadFileFromUrl`, `uploadFile`)

`createTemporaryFileUploadUrl` returns `{ url, resourceUrl, fields }`. The upload form and temporary read URL both expire one day after signing by default. Set `upload.expiresIn` to override the lifetime in seconds. Once the client uploads to `url` with `fields`, `resourceUrl` can preview the object even on private buckets. Pass either `resourceUrl` or an external HTTP/HTTPS URL to `uploadFileFromUrl(url)`:

- **Staged `tmp/` URLs**: promoted via zero-bandwidth S3 `CopyObject` without deleting the `tmp/` source.
- **External HTTP/HTTPS URLs**: streamed directly into S3 via `@aws-sdk/lib-storage` `Upload` (zero local disk staging) with SSRF private-IP protection (configurable via `ssrf: { enabled?, allowedHosts? }` in `StorageModuleOptions`). All server-side `upload*` methods honor `upload.timeout` (default `30_000` ms, overridable per call via `options.timeout`).

Enable `upload.enabled: true` to mount the built-in REST endpoint (`POST /uploads` by default), or register `GraphQLModule` in the application to expose the built-in `createTemporaryFileUploads` mutation. Storage alone does not mount a GraphQL endpoint. Applications that restrict the schema with `GraphQLModule.forRoot({ include })` must list `StorageModule` there to expose the upload mutation. Use `graphql.decorators` in the storage options to decorate the upload resolver. When `upload.limits` is omitted, `DEFAULT_STORAGE_UPLOAD_LIMITS` enforces safe presets across both `createTemporaryFileUploadUrl` and `uploadFileFromUrl` (raster images 10 MiB, PDF/Office/text/CSV/JSON 25 MiB, audio 50 MiB, video 100 MiB, archives 100 MiB; blocking HTML/SVG/scripts by default).

Use `await storage.isTemporaryFile(keyOrUrl)` to recognize a storage-relative temporary key or a temporary resource URL from this bucket. Promotion through `uploadFileFromUrl` verifies the resource URL's signature.

## Managed files

Storage uses the workspace-scoped `File` and `FileReference` entities by default. Deleting a workspace sets the file’s workspace to null so retention can retry object deletion. Register a `BaseEntity` subclass with a non-null `WithWorkspace` relation, such as an entity extending `mixinWorkspace(BaseEntity)`, through `StorageModule.forFeature([Owner])` to track its file references.

Reference constraints and workspace policies use the table and column names discovered by MikroORM. When configuring MikroORM directly (for example, in migration tests), use both `entities` and `discovery` from `createStorageMapping([Owner])`.

For a database without Auth tables, pass `entities: { File: BaseFile, FileReference: BaseFileReference }`. Extend either base class for a custom mapping. If only one unscoped entity is supplied, storage uses the corresponding base class for the other.

```ts
import { BaseFile, BaseFileReference, StorageModule } from "@nest-boot/storage";
import { Entity } from "@mikro-orm/decorators/legacy";

@Entity()
class File extends BaseFile {}

@Entity()
class FileReference extends BaseFileReference {}

StorageModule.forRoot({ entities: { File, FileReference } });
```

Use `StorageFileService.create` in the owner transaction. Storage generates the permanent key and commits a pending file record before copying the object. The file becomes ready when the owner transaction commits. The retention job retries failed deletes and reaps abandoned pending objects after 24 hours. Use `replaceReferences` in the same transaction as the owner edit. Foreign keys remove references when either endpoint is deleted.

## Workspace files

`@nest-boot/auth` is a required peer dependency. With `AuthModule` registered, the default entities enable `FileService` and the workspace file queries and mutations. Each domain module can import `StorageModule.forFeature([Owner])` to register database references. Owners decorated with `@ObjectType()` also expose a paginated `files` field.

## Signed downloads

When `JwtModule` from `@nest-boot/jwt` is registered, `StorageModule` mounts `/downloads/*` (with `download.decorators` defaulting to `[Public()]`) and signs download links via `createFileDownloadUrl(key, { subject })`. Links are valid for 24 hours from signing by default. Set `download.expiresIn` to override the lifetime in seconds.

Use `storage.missingFileDownloadUrl` for an unavailable file. The unsigned URL follows the configured download route and global prefix (by default, `/downloads/404` without a prefix) and returns HTTP 404 with an empty body.
