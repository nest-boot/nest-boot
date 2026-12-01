import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { CustomFieldRetentionService } from "../services/custom-field-retention.service.js";

@Injectable()
export class CustomFieldRetentionScheduler {
  constructor(
    private readonly customFieldRetentionService: CustomFieldRetentionService,
  ) {}

  @Cron("0 * * * *", {
    timezone: "UTC",
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedFieldValues(): Promise<void> {
    await this.customFieldRetentionService.purgeDeletedFieldValues();
  }
}
