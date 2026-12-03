# @nest-boot/file

`FileModule` manages files in a MikroORM database and an S3-compatible bucket. Import `FileModule` in each module that injects `FileService`. Configure `FileModule.forRoot(options)` or `forRootAsync(options)` at most once in the root module. The module imports JwtModule and uses the shared database and Auth configuration. Set the JWT issuer with `APP_URL`, or configure `JwtModule.forRoot({ issuer })` at the application root. Set `DATABASE_URL` and `APP_SECRET` (or configure their modules explicitly), and configure the bucket through `s3.bucket` or `S3_BUCKET`. Each explicit `s3` setting overrides its corresponding `S3_*` environment variable.

Browser uploads, Node.js streams and external URL imports all start in `tmp/`. Configure the bucket lifecycle to expire that prefix. Before copying an object to `files/YYYY/MM/DD/`, the module commits a `PENDING` File with its destination key. The copy uses the staged object's ETag. A failed copy or rolled-back owner edit leaves a record for the retention worker to clean up. A successful transaction publishes the File as `READY`.

```ts
FileModule.forRoot({
  s3: { bucket: "project-files" },
  upload: {
    limits: [{ mimeTypes: ["image/*"], fileSize: "5MB" }],
  },
});
```

All allowed MIME types default to `"1GB"` (1,073,741,824 bytes), the maximum per file. Set smaller limits in `upload.limits` using integer byte counts or size strings such as `"5MB"`.

`upload.expiresIn` controls the temporary form and preview link lifetime in seconds. `upload.timeout` sets the server-side upload timeout in milliseconds. `upload.ssrf` configures external URL fetches. Set `redirect.expiresIn` independently for signed file links. Both lifetimes default to 86,400 seconds. Use `redirect.path` to change the route for those links or `redirect.enabled: false` to disable signing and the route.

## Asynchronous GraphQL imports

`createFile(input: { originalSource, filename })` accepts a signed temporary URL or an external HTTP(S) URL and returns a file ID with status `PENDING`. Run the `file` worker with `nb queue start --queue file`. Run the `schedule` worker for recovery and retention. All processes must share a database, bucket and Redis queue prefix. Use `queue.prefix` to isolate file jobs and `queue.connection` to override the Redis connection from `REDIS_URL`.

Poll `file(id: $id) { status url }` in the same workspace. The worker marks the file `PROCESSING` while staging and copying. A successful copy publishes `READY` and enables the signed URL. Invalid sources and exhausted retries leave a queryable `FAILED` file. Delete it or submit a new import. Only ready files appear in lists and can be attached to other resources.

The database stores the import source until completion or deletion. Redis jobs contain only the file ID. A scheduled scan redelivers outstanding imports if dispatch was interrupted. Conditional create grants require inspecting source metadata before accepting the request. The worker verifies the staged object again before publishing. The external source is fetched once.

## Server-side uploads

`uploadFile` accepts either a workspace ID or its entity. Inject `FileService` in a trusted server or queue processor to upload a stream or buffer. The method stages the data, creates the File, copies the object and returns the persisted `READY` file.

```ts
const saved = await fileService.uploadFile(workspace, {
  filename: "report.pdf",
  contentType: "application/pdf",
  data: pdfStream,
});
```

To import an external HTTP(S) URL or a signed temporary URL in an authenticated workspace, use `importFile`. The service checks create permission and applies the configured source, size and MIME type rules.

```ts
const input = { originalSource: url, filename: "report.pdf" };
const ready = await fileService.importFile(input);
const pending = await fileService.importFile(input, { background: true });
```

The default call completes the import before returning. The background form persists a `PENDING` file and dispatches it to the file worker.

## Files and references

File and FileReference belong to a workspace. Register owners with `FileModule.forFeature([Issue, Comment])`. Owner deletion cascades through database references. GraphQL object owners also receive a paginated `files` field. When saving an owner, call `replaceFileReferences(em, owner, ids)` in its transaction.

For standalone MikroORM initialization and migrations, include both `entities` and `discovery` from `createFileMapping(owners)`.

## HTTP and GraphQL

GraphQL exposes `createTemporaryFileUploads` for direct uploads and, with workspace Auth configured, queries and mutations for managed files. Temporary forms and signed downloads default to 24 hours. Use `upload.decorators` for the temporary upload mutation. Downloads use `/files/*` under the global prefix. Signed links carry the recorded file MIME type. The redirect accepts permanent file keys and applies the same inline preview policy as temporary uploads. Missing MIME types fall back to an `application/octet-stream` attachment. Missing files resolve to an empty HTTP 404 at `/files/404`.

`listFiles(args, where?)` accepts an additional MikroORM filter. For example, `fileService.listFiles({ first: ids.length }, { id: { $in: ids } })` returns a connection for 1–100 file UUIDs. PostgreSQL RLS scopes the results to the authenticated database session.

`getFile(fileIdOrEntity)` loads the file in the authenticated workspace and checks read access. It returns `null` for missing files, files from another workspace and files pending deletion. `signFileUrl(fileIdOrEntity)` reloads the file under RLS before signing for the current identity. It returns `null` if the file is invisible or unavailable for download. `updateFile(fileIdOrEntity, input)` accepts only `filename` and `alt` for a ready file. `deleteFile(fileIdOrEntity)` marks the file for cleanup and returns its ID. Both lock the database record in the authenticated workspace and check the caller’s permission on that record.

When using multiple object-storage modules in one application, allocate separate bucket prefixes and route paths.
