---
"@nest-boot/file": minor
---

Add a database-backed FileModule for staged S3 uploads, signed downloads, workspace file queries, cascading owner references and retryable cleanup. Node.js uploads accept a workspace ID or entity. URL imports use the authenticated workspace. Both return a ready File by default. Pass `{ background: true }` to `importFile` to queue the import and return a pending File.

`@nest-boot/file` installs its AWS SDK and `@nest-boot/jwt` dependencies. FileModule imports JwtModule for signed downloads. Configure the issuer through `APP_URL` or the application's JwtModule options. Its GraphQL and Nest peers declare their own server and HTTP adapter dependencies.

Migrate applications using `@nest-boot/storage` or `@nest-boot/storage-graphql` to `@nest-boot/file`. The file module requires database migrations for managed files and references. Configure S3 with `S3_*` environment variables. Configure signed links under `redirect` and temporary upload resolver decorators under `upload.decorators`. Clients that previously requested upload forms over REST should call the `createTemporaryFileUploads` mutation and POST their multipart data to the returned S3 URL.

GraphQL `createFile` returns a pending file ID. Run the file queue worker and poll `file(id) { status url }` for the signed URL.

All allowed MIME types default to `"1GB"` (1,073,741,824 bytes), the maximum per file. Set smaller limits in `upload.limits` using integer byte counts or size strings such as `"5MB"`.
