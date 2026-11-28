import { Cron } from '@nest-boot/schedule';
import { Injectable } from '@nestjs/common';

import { FileService } from '../services/file.service.js';

@Injectable()
export class FileRetentionScheduler {
  constructor(private readonly fileService: FileService) {}

  @Cron('0 * * * *', {
    timezone: 'UTC',
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedFiles(): Promise<void> {
    await this.fileService.purgeDeletedFiles();
  }
}
