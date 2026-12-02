import { EntityManager } from "@mikro-orm/core";
import { Cron } from "@nest-boot/schedule";
import { Injectable, Optional } from "@nestjs/common";

import { FileImportService } from "../services/file-import.service.js";
import { ManagedFileService } from "../services/managed-file.service.js";

@Injectable()
export class FileRetentionScheduler {
  constructor(
    private readonly managedFileService: ManagedFileService,
    private readonly fileImportService: FileImportService,
    @Optional() private readonly em?: EntityManager,
  ) {}

  @Cron("* * * * *", {
    timezone: "UTC",
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async dispatchFileImports(): Promise<void> {
    if (!this.em) {
      throw new Error("File imports require DatabaseModule");
    }
    await this.fileImportService.reconcile(this.em);
  }

  @Cron("0 * * * *", {
    timezone: "UTC",
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedFiles(): Promise<void> {
    if (!this.em) {
      throw new Error("File retention requires DatabaseModule");
    }
    await this.managedFileService.purgeDeletedFiles(this.em);
  }
}
