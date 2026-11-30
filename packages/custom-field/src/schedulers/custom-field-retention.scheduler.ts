import { Cron } from "@nest-boot/schedule";
import { Injectable } from "@nestjs/common";

import { CustomFieldService } from "../services/custom-field.service.js";

@Injectable()
export class CustomFieldRetentionScheduler {
  constructor(private readonly customFieldService: CustomFieldService) {}

  @Cron("0 * * * *", {
    timezone: "UTC",
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedFields(): Promise<void> {
    await this.customFieldService.purgeDeletedFields();
  }
}
