# @nest-boot/storage

`StorageModule` provides a unified `StorageService` for S3-compatible object storage in NestJS applications. Import `StorageModule` in any feature module whose providers inject `StorageService` (and configure root options once in `AppModule` via `StorageModule.forRoot` / `forRootAsync` when needed).

## Fixed directory layout & unified `uploadFileFromUrl`

To keep bucket layouts predictable, all write and upload operations manage keys automatically under two fixed directories beneath optional `rootPath`:

- `tmp/<uuidv7>.<ext>`: temporary uploads (`createTemporaryFileUploadUrl`, `uploadTemporaryFile`)
- `files/YYYY/MM/DD/<uuidv7>.<ext>`: permanent business files (`uploadFileFromUrl`, `uploadFile`)

`createTemporaryFileUploadUrl` returns `{ url, resourceUrl, fields }`. The upload form and temporary read URL both expire one day after signing by default. Set `upload.expiresIn` to override the lifetime in seconds. Once the client uploads to `url` with `fields`, `resourceUrl` can preview the object even on private buckets. Pass either `resourceUrl` or an external HTTP/HTTPS URL to `uploadFileFromUrl(url)`:

- **Staged `tmp/` URLs**: promoted via zero-bandwidth S3 `CopyObject` without deleting the `tmp/` source.
- **External HTTP/HTTPS URLs**: streamed directly into S3 via `@aws-sdk/lib-storage` `Upload` (zero local disk staging) with SSRF private-IP protection (configurable via `ssrf: { enabled?, allowedHosts? }` in `StorageModuleOptions`). All server-side `upload*` methods honor `upload.timeout` (default `30_000` ms, overridable per call via `options.timeout`).

Enable `upload.enabled: true` to mount the built-in REST endpoint (`POST /uploads` by default), or install `@nest-boot/storage-graphql` and import `StorageGraphQLModule` to expose the `createTemporaryFileUploads` GraphQL mutation. When `upload.limits` is omitted, `DEFAULT_STORAGE_UPLOAD_LIMITS` enforces safe presets across both `createTemporaryFileUploadUrl` and `uploadFileFromUrl` (raster images 10 MiB, PDF/Office/text/CSV/JSON 25 MiB, audio 50 MiB, video 100 MiB, archives 100 MiB; blocking HTML/SVG/scripts by default).

Use `await storage.isTemporaryFile(keyOrUrl)` to recognize a storage-relative temporary key or a temporary resource URL from this bucket. Promotion through `uploadFileFromUrl` verifies the resource URL's signature.

## Signed downloads

When `JwtModule` from `@nest-boot/jwt` is registered in the application, `StorageModule` mounts `/downloads/*` unless `download.enabled` is `false` (with `download.decorators` defaulting to `[Public()]`) and signs download links via `createFileDownloadUrl(key, { subject })`. Links are valid for 24 hours from signing by default. Set `download.expiresIn` to override the lifetime in seconds.
