import { Cron } from '@nest-boot/schedule';
import { Injectable } from '@nestjs/common';

import { CycleService } from '../services/cycle.service.js';

@Injectable()
export class CycleScheduler {
  constructor(private readonly cycleService: CycleService) {}

  @Cron('0 * * * *', {
    timezone: 'UTC',
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async rollOverDueCycles(): Promise<void> {
    await this.cycleService.rollOverDueCycles();
  }
}
