import { EntityManager } from "@mikro-orm/core";
import { Cron } from "@nest-boot/schedule";
import { Injectable, Optional } from "@nestjs/common";

import { FileLifecycleService } from "../services/file-lifecycle.service.js";

@Injectable()
export class FileRetentionScheduler {
  constructor(
    private readonly fileLifecycleService: FileLifecycleService,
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
    await this.fileLifecycleService.reconcileImports(this.em);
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
    await this.fileLifecycleService.purgeDeletedFiles(this.em);
  }
}
