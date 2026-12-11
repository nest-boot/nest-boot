import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Injectable()
export class FileRetentionScheduler {
  constructor(private readonly fileLifecycleService: FileLifecycleService) {}

  @Cron("* * * * *", {
    timezone: "UTC",
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async dispatchFileImports(): Promise<void> {
    await this.fileLifecycleService.reconcileImports();
  }

  @Cron("0 * * * *", {
    timezone: "UTC",
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedFiles(): Promise<void> {
    await this.fileLifecycleService.purgeDeletedFiles();
  }
}
