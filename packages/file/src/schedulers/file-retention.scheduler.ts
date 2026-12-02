import { EntityManager } from "@mikro-orm/core";
import { Cron } from "@nest-boot/schedule";
import { Injectable, Optional } from "@nestjs/common";

import { ManagedFileService } from "../services/managed-file.service.js";

@Injectable()
export class FileRetentionScheduler {
  constructor(
    private readonly managedFileService: ManagedFileService,
    @Optional() private readonly em?: EntityManager,
  ) {}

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
