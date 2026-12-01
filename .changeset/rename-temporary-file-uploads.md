---
"@nest-boot/storage-graphql": minor
---

Rename the batch mutation `createTemporaryFileUploadUrls` to `createTemporaryFileUploads` and its result type `TemporaryFileUploadUrl` to `TemporaryFileUpload`. Update GraphQL operations, fragments, and TypeScript imports to use the new names. The input and upload fields are unchanged.
