# Module Wiring, Streaming Integration & Cleanup Testing

## 1. Module Registration

```ts
// src/app/app.module.ts
import { TemporaryDirectoryModule } from "@nest-boot/temporary-directory";
import { Module } from "@nestjs/common";

import { ArchiveImportModule } from "./archive-import/archive-import.module.js";

@Module({
  imports: [TemporaryDirectoryModule.forRoot(), ArchiveImportModule],
})
export class AppModule {}
```

```ts
// src/app/archive-import/archive-import.module.ts
import { FileModule } from "@nest-boot/file";
import { TemporaryDirectoryModule } from "@nest-boot/temporary-directory";
import { Module } from "@nestjs/common";

import { ArchiveImportService } from "./services/archive-import.service.js";

@Module({
  imports: [TemporaryDirectoryModule, FileModule],
  providers: [ArchiveImportService],
  exports: [ArchiveImportService],
})
export class ArchiveImportModule {}
```

## 2. Bounded Stream Staging & Promotion to `@nest-boot/file`

Allocate the directory at the start of the operation, write and consume inside awaited `pipeline()` calls, promote durable outputs to S3 (`WorkspaceFileService` / `UserFileService`), and let `RequestContext` dispose the scratch tree automatically:

```ts
import { createReadStream, createWriteStream } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import type { Workspace } from "@nest-boot/auth";
import { WorkspaceFileService } from "@nest-boot/file";
import { TemporaryDirectoryService } from "@nest-boot/temporary-directory";
import { Injectable } from "@nestjs/common";

@Injectable()
export class ArchiveImportService {
  constructor(
    private readonly temporaryDirectoryService: TemporaryDirectoryService,
    private readonly workspaceFileService: WorkspaceFileService,
  ) {}

  async stageAndUploadReport(
    workspace: Workspace,
    source: Readable,
    signal?: AbortSignal,
  ) {
    // Static ASCII namespace matching /^[A-Za-z0-9_-]{1,64}$/
    const scratchDir = await this.temporaryDirectoryService.create("reports");
    const stagedPath = join(scratchDir, "report.csv");

    await pipeline(source, createWriteStream(stagedPath), { signal });

    // Promote to permanent S3 storage before RequestContext exits
    return await this.workspaceFileService.uploadWorkspaceFile(workspace, {
      filename: "report.csv",
      contentType: "text/csv",
      data: createReadStream(stagedPath),
    });
  }
}
```

## 3. Custom Standalone Entrypoints

If invoking `TemporaryDirectoryService` outside HTTP, GraphQL, `@nest-boot/queue`, `@nest-boot/schedule`, or `@nest-boot/command`, create a root `RequestContext` (`parent: null` ensures root middlewares including `"temporary-directory"` execute even if an outer context exists):

```ts
import { RequestContext } from "@nest-boot/request-context";

await RequestContext.run(
  async () => {
    await archiveImportService.stageAndUploadReport(workspace, stream);
  },
  { type: "import-worker", parent: null },
);
```

## 4. Testing Cleanup Guarantees

In E2E tests (`test/e2e/*.spec.ts`), capture the allocated directory path during an HTTP request or queue job, assert the file existed while the handler ran, and verify `existsSync(capturedDir) === false` after both `200 OK` responses and thrown `500`/`400` exceptions.
