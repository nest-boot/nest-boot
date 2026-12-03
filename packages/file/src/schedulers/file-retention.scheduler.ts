import { EntityManager } from "@mikro-orm/core";
import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Injectable()
export class FileRetentionScheduler {
  constructor(
    private readonly fileLifecycleService: FileLifecycleService,
    private readonly em: EntityManager,
  ) {}

  @Cron("* * * * *", {
    timezone: "UTC",
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async dispatchFileImports(): Promise<void> {
    await this.fileLifecycleService.reconcileImports(this.em);
  }

  @Cron("0 * * * *", {
    timezone: "UTC",
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedFiles(): Promise<void> {
    await this.fileLifecycleService.purgeDeletedFiles(this.em);
  }
}
