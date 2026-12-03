# @nest-boot/file

`FileModule` manages files in a MikroORM database and an S3-compatible bucket. Register the application's `DatabaseModule` and configure the bucket through `s3.bucket` or `S3_BUCKET`. Each explicit `s3` setting overrides its corresponding `S3_*` environment variable.

Browser uploads, Node.js streams and external URL imports all start in `tmp/`. Configure the bucket lifecycle to expire that prefix. Before copying an object to `files/YYYY/MM/DD/`, the module commits a `PENDING` File with its destination key. The copy uses the staged object's ETag. A failed copy or rolled-back owner edit leaves a record for the retention worker to clean up. A successful transaction publishes the File as `READY`.

```ts
FileModule.forRoot({
  s3: { bucket: "project-files" },
  upload: {
    limits: [{ mimeTypes: ["image/*"], fileSize: 5 * 1024 * 1024 }],
  },
});
```

`upload.expiresIn` controls the temporary form and preview link lifetime in seconds. `upload.timeout` sets the server-side upload timeout in milliseconds. `upload.ssrf` configures external URL fetches. Set `redirect.expiresIn` independently for signed file links. Both lifetimes default to 86,400 seconds. Use `redirect.path` to change the route for those links or `redirect.enabled: false` to disable signing and the route.

## Asynchronous GraphQL imports

`createFile(input: { originalSource, filename })` accepts a signed temporary URL or an external HTTP(S) URL and returns a file ID with status `PENDING`. Run the `file` worker with `nb queue start --queue file`. Register ScheduleModule and run the `schedule` worker for recovery and retention. All processes must share a database, bucket and Redis queue prefix. Use `queue.prefix` to isolate file jobs and `queue.connection` to override the Redis connection from `REDIS_URL`.

Poll `file(id: $id) { status url }` in the same workspace. The worker marks the file `PROCESSING` while staging and copying. A successful copy publishes `READY` and enables the signed URL. Invalid sources and exhausted retries leave a queryable `FAILED` file. Delete it or submit a new import. Only ready files appear in lists and can be attached to other resources.

The database stores the import source until completion or deletion. Redis jobs contain only the file ID. A scheduled scan redelivers outstanding imports if dispatch was interrupted. Conditional create grants require inspecting source metadata before accepting the request. The worker verifies the staged object again before publishing. The external source is fetched once.

## Server-side uploads

Inject `FileService` in your server or queue processor. Pass the job’s entity manager and a new File with its workspace set. These upload methods run without an HTTP request or Auth context. Start stream and external URL imports outside business transactions. The slow transfer and source inspection finish before the database write. An already-staged, signed temporary URL can also be promoted inside the transaction that creates its owner.

```ts
import { ref } from "@mikro-orm/core";
import { File } from "@nest-boot/file";

const file = new File();
file.workspace = ref(workspace);
file.filename = "report.pdf";
const saved = await fileService.uploadFile(em, file, pdfStream, {
  contentType: "application/pdf",
});
```

Use `uploadFileFromUrl(em, file, url, options)` for an external HTTP(S) source or a signed temporary `resourceUrl`. External downloads enforce the configured SSRF, MIME type and size rules. Upload methods return a persisted File. The bucket receives new permanent objects through S3 CopyObject.

## Files and references

File and FileReference belong to a workspace. Register owners with `FileModule.forFeature([Issue, Comment])`. Owner deletion cascades through database references. GraphQL object owners also receive a paginated `files` field. When saving an owner, call `replaceFileReferences(em, owner, ids)` in its transaction.

For standalone MikroORM initialization and migrations, include both `entities` and `discovery` from `createFileMapping(owners)`.

## HTTP and GraphQL

GraphQL exposes `createTemporaryFileUploads` for direct uploads and, with workspace Auth configured, queries and mutations for managed files. Temporary forms and signed downloads default to 24 hours. Use `upload.decorators` for the temporary upload mutation. With JwtModule registered, downloads use `/files/*` under the global prefix. Missing files resolve to an empty HTTP 404 at `/files/404`.

Inject `FileService` for file operations. `importFile` submits a workspace import and returns a pending file. `signFileUrl` checks workspace read access before signing for the current identity. `update` accepts only `filename` and `alt`.

When using multiple object-storage modules in one application, allocate separate bucket prefixes and route paths.
