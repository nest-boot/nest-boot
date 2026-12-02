---
"@nest-boot/file": minor
---

Add a database-backed FileModule for staged S3 uploads, signed downloads, workspace file queries, cascading owner references and retryable cleanup. Node.js uploads and external URL imports return a File after copying a staged object into permanent storage.

Migrate applications using `@nest-boot/storage` or `@nest-boot/storage-graphql` to `@nest-boot/file`. The file module requires database migrations for managed files and references. Configure S3 with `S3_*` environment variables. Move signed-link and route options from `download` to `redirect`, and temporary upload resolver decorators from `upload.graphql.decorators` to `upload.decorators`. Clients that previously requested upload forms over REST should call the `createTemporaryFileUploads` mutation and POST their multipart data to the returned S3 URL.

GraphQL `createFile` returns a pending file ID. Run the file queue worker and poll `file(id) { status url }` for the signed URL.
