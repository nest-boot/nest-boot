# Upload Flows, Owners, Markdown Signing & Workers

## 1. Root & Feature Module Registration

Grant CASL abilities on `UserFile` and/or `WorkspaceFile` inside `AuthModule`'s `buildAbility`:

```ts
// In buildAbility:
if (workspace && permissions.includes("project-management:read")) {
  builder.can("read", WorkspaceFile);
}
if (workspace && permissions.includes("project-management:write")) {
  builder.can(["create", "update", "delete"], WorkspaceFile);
}
```

Configure `FileModule.forRoot` (or `FileModule.forRootAsync`, keeping `fileRedirectController` and `temporaryFileUploadResolver` synchronously at the top level while `s3`, `queue`, `redirect`, and `upload` stay in `useFactory`) once in `AppModule` (you do not need to import `WorkspaceFileModule` or `UserFileModule` in `AppModule` when domain modules register owners via `.forFeature(...)`):

```ts
// src/app/app.module.ts
import { FileModule } from "@nest-boot/file";
import { Module } from "@nestjs/common";

@Module({
  imports: [FileModule.forRoot()],
})
export class AppModule {}
```

Register each domain's file reference owners in its own module via `WorkspaceFileModule.forFeature([Owner])` (or `UserFileModule.forFeature([UserOwner])`), which also re-exports `WorkspaceFileModule` (or `UserFileModule`) so the module can inject `WorkspaceFileService` (or `UserFileService`) directly. Service-only feature modules import static `FileModule` (for `FileService`, never `.forRoot()`), `UserFileModule` (for `UserFileService`), or `WorkspaceFileModule` (for `WorkspaceFileService`); `UserFileModule` and `WorkspaceFileModule` are non-configurable modules (no `.forRoot()`):

```ts
import { DatabaseModule } from "@nest-boot/database";
import { WorkspaceFileModule } from "@nest-boot/file";
import { Module } from "@nestjs/common";

import { FileMarkdownModule } from "@/app/file-markdown/file-markdown.module.js";

import { Comment } from "./entities/comment.entity.js";
import { CommentRepository } from "./repositories/comment.repository.js";
import { CommentResolver } from "./resolvers/comment.resolver.js";
import { CommentService } from "./services/comment.service.js";

@Module({
  imports: [
    DatabaseModule.forFeature({ repositories: [CommentRepository] }),
    WorkspaceFileModule.forFeature([Comment]),
    FileMarkdownModule,
  ],
  providers: [CommentService, CommentResolver],
  exports: [CommentService],
})
export class CommentModule {}
```

Because `Comment` is registered via `WorkspaceFileModule.forFeature([Comment])`, GraphQL automatically exposes `Comment.files(first: 20): WorkspaceFileConnection!` and `WorkspaceFile.isUsed` / `files(used: false)` accurately reflects active references.

## 2. Markdown Image Persistence & Dynamic Signing Pattern

When embedding uploaded workspace images in Markdown (`Issue.description`, `Comment.body`, `Document.content`):

1. **Client upload**:
   - Call `createTemporaryFileUploads(input: [{ name, mimeType, fileSize }])`.
   - `POST` multipart fields + `file` to the returned S3 `url`.
   - Call `createWorkspaceFile(input: { originalSource: resourceUrl, filename })` and poll `currentWorkspace { file(id) { status url } }` until `status === "READY"`.
   - Insert the returned signed `url` (which includes `#file=<uuidv7>`) into the Markdown editor.

2. **Server write (`persist` + `replaceFileReferences` in one transaction)**:
   - Parse GFM Markdown (`remark` + `remark-gfm`), reject unpromoted `tmp/` URLs (`fileService.isTemporaryFile(url)`), and extract managed file IDs.
   - Lock matching `WorkspaceFile` rows in sorted ID order (`LockMode.PESSIMISTIC_READ`), verify image MIME type and `storageKey`, and rewrite valid image URLs to canonical **unsigned** `fileService.getFileUrl(file.storageKey)` (rewriting deleted/missing files in the workspace to `fileService.missingFileUrl` so edits while another user deletes an image do not fail).
   - Persist the entity and synchronize references atomically:
     ```ts
     const content = await this.fileMarkdownService.persist(input.body);
     const comment = this.commentRepository.create({
       workspace: workspace.id,
       issue,
       body: content.markdown,
     });
     em.persist(comment);
     await replaceFileReferences(em, comment, content.fileIds);
     ```

3. **Server read (`@ResolveField` signing)**:

   ```ts
   import { AuthWorkspace, can, type Workspace } from "@nest-boot/auth";
   import { WorkspaceFile } from "@nest-boot/file";
   import { Parent, ResolveField, Resolver } from "@nest-boot/graphql";

   import { FileMarkdownService } from "@/app/file-markdown/services/file-markdown.service.js";

   import { Issue } from "../entities/issue.entity.js";

   @Resolver(() => Issue)
   export class IssueResolver {
     constructor(private readonly fileMarkdownService: FileMarkdownService) {}

     @ResolveField(() => String, {
       nullable: true,
       description: "Issue Markdown description with signed file URLs.",
     })
     async description(
       @Parent() issue: Issue,
       @AuthWorkspace() workspace: Workspace | null,
     ): Promise<string | null> {
       const { description } = issue;
       return description &&
         workspace?.id === issue.workspace.id &&
         can("read", Issue) &&
         can("read", WorkspaceFile)
         ? await this.fileMarkdownService.sign(description)
         : description;
     }
   }
   ```

## 3. Deletion & Worker Lifecycle

- `deleteWorkspaceFile` / `deleteUserFile` marks the row `FileStatus.DELETING` (immediately hidden from file lists and `isUsed` / attachment connections by the default `activeFile` filter) and returns its ID.
- Deleting a `User` or `Workspace` sets `file.user_id` or `file.workspace_id` to `NULL` (`ON DELETE SET NULL`).
- Run `pnpm exec nb queue start --queue file --queue schedule` alongside the API so `FileProcessor` imports queued files and `FileRetentionScheduler` deletes `DELETING`, orphaned, and >24h abandoned objects from S3 before removing their database rows.
