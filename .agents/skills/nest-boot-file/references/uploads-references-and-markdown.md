# Upload Flows, Owners, Markdown Signing & Workers

## 1. Root & Feature Module Registration

Grant CASL abilities on `UserFile` and/or `WorkspaceFile` inside `AuthModule`'s `buildAbility`:

```ts
// In buildAbility:
if (workspace && workspacePermissions.includes("workspace-file:read")) {
  builder.can("read", WorkspaceFile);
}
if (workspace && workspacePermissions.includes("workspace-file:write")) {
  builder.can(["read", "write", "create", "update", "delete"], WorkspaceFile);
}
```

Register `FileModule.forRoot()` in the root module. Domain reference registrations also enable their file scopes.

```ts
// src/app/app.module.ts
import { FileModule } from "@nest-boot/file";
import { Module } from "@nestjs/common";

@Module({
  imports: [FileModule.forRoot()],
})
export class AppModule {}
```

Define `IssueCommentBodyFile extends mixinWorkspaceFile(BaseEntity)`. Declare `@WorkspaceManyToOne(() => IssueComment, { deleteRule: "cascade" }) comment!: Ref<IssueComment>` and a unique constraint on `["comment", "workspace", "file"]`. Register the class with `FileModule.forFeature([IssueCommentBodyFile])` to enable `WorkspaceFileService`.

```ts
import { DatabaseModule } from "@nest-boot/database";
import { FileModule } from "@nest-boot/file";
import { Module } from "@nestjs/common";

import { FileMarkdownModule } from "@/app/file-markdown/file-markdown.module.js";

import { IssueCommentBodyFile } from "./entities/issue-comment-body-file.entity.js";
import { IssueCommentRepository } from "./repositories/issue-comment.repository.js";
import { IssueCommentResolver } from "./resolvers/issue-comment.resolver.js";
import { IssueCommentService } from "./services/issue-comment.service.js";

@Module({
  imports: [
    DatabaseModule,
    FileModule.forFeature([IssueCommentBodyFile]),
    FileMarkdownModule,
  ],
  providers: [
    IssueCommentRepository,
    IssueCommentService,
    IssueCommentResolver,
  ],
  exports: [IssueCommentService],
})
export class IssueCommentModule {}
```

Define `IssueComment.bodyFiles(first: 20)` in `IssueCommentResolver` with `@ResolveField(() => WorkspaceFileConnection)` and `@Args() args: WorkspaceFileConnectionArgs`. The project manager’s `FileMarkdownService.listFiles` authorizes the comment and restricts `listWorkspaceFiles` to its linked file IDs. Use `UserFileConnectionArgs` for the equivalent user-owned field.

## 2. Markdown Image Persistence & Dynamic Signing Pattern

When embedding uploaded workspace images in Markdown (`Issue.description`, `Project.description`, `IssueComment.body`, `Document.content`):

1. **Client upload**:
   - Call `temporaryFileUploadCreate(input: [{ name, mimeType, fileSize }])`.
   - `POST` multipart fields + `file` to the returned S3 `url`.
   - Call `workspaceFileCreate(input: { originalSource: resourceUrl, filename })` and poll `currentWorkspace { file(id) { status url } }` until `status === "READY"`.
   - Insert the returned signed `url` (which includes `#file=<file-id>`) into the Markdown editor.

2. **Server write (the example calls `persist` and `sync` in one transaction)**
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
     await this.fileMarkdownService.sync(comment, content.fileIds);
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

Select `used` on the file and use `filter: { used: false }` or `query: "used:false"` to list unused files.

## 3. Deletion & Worker Lifecycle

- `workspaceFileDelete` / `userFileDelete` marks the row `FileStatus.DELETING` (immediately hidden from file lists and attachment connections by their explicit `READY` condition) and returns its ID.
- Deleting a `User` or `Workspace` sets `file.user_id` or `file.workspace_id` to `NULL` (`ON DELETE SET NULL`).
- Run `pnpm exec nb queue start --queue file --queue schedule` alongside the API so `ImportFileProcessor` imports queued files and `FileRetentionScheduler` deletes `DELETING`, orphaned, and >24h abandoned objects from S3 before removing their database rows.
