# @nest-boot/file

`FileModule` manages files in a MikroORM database and an S3-compatible bucket. Register the application's `DatabaseModule` and configure the bucket through `FileModule.forRoot` or the supported `STORAGE_*` environment variables.

Browser uploads, Node.js streams and external URL imports all start in `tmp/`. Configure the bucket lifecycle to expire that prefix. Before copying an object to `files/YYYY/MM/DD/`, the module commits a `PENDING` File with its destination key. The copy uses the staged object's ETag. A failed copy or rolled-back owner edit leaves a record for the retention worker to clean up. A successful transaction publishes the File as `READY`.

## Server-side uploads

`ManagedFileService` accepts the registered File entity with its workspace and other application fields set. Start stream and external URL imports outside business transactions. The slow transfer and source inspection finish before the database write. An already-staged, signed temporary URL can also be promoted inside the transaction that creates its owner.

```ts
import { ref } from "@mikro-orm/core";
import { File } from "@nest-boot/file";

const file = new File();
file.workspace = ref(workspace);
file.filename = "report.pdf";
const saved = await managedFileService.uploadFile(em, file, pdfStream, {
  contentType: "application/pdf",
});
```

Use `uploadFileFromUrl(em, file, url, options)` for an external HTTP(S) source or a signed temporary `resourceUrl`. External downloads enforce the configured SSRF, MIME type and size rules. Upload methods return a persisted File. The bucket receives new permanent objects through S3 CopyObject.

## Files and references

The default File and FileReference belong to a workspace. Register owners with `FileModule.forFeature([Issue, Comment])`. Owner deletion cascades through database references. GraphQL object owners also receive a paginated `files` field. When saving an owner, call `ManagedFileService.replaceReferences(em, owner, ids)` in its transaction.

For a database without workspace tables, configure `FileModule.forRoot({ entities: { File: BaseFile, FileReference: BaseFileReference } })`. Applications can extend either base class. A workspace file or reference subclass defaults its counterpart to the corresponding workspace entity. The built-in file queries and mutations use the default workspace File class. For standalone MikroORM initialization and migrations, include both `entities` and `discovery` from `createFileMapping(owners, entities)`.

## HTTP and GraphQL

GraphQL exposes `createTemporaryFileUploads` for direct uploads and, with workspace Auth configured, queries and mutations for managed files. Temporary forms and signed downloads default to 24 hours. Enable `upload.enabled` for the REST upload endpoint. With JwtModule registered, downloads use `/downloads/*` under the global prefix. Missing files resolve to an empty HTTP 404 at `/downloads/404`.

When using multiple object-storage modules in one application, allocate separate bucket prefixes and route paths.
