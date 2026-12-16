import { Cron } from '@nest-boot/schedule';
import { Injectable } from '@nestjs/common';

import { ProjectService } from '../services/project.service.js';

@Injectable()
export class ProjectRetentionScheduler {
  constructor(private readonly projectService: ProjectService) {}

  @Cron('0 * * * *', {
    timezone: 'UTC',
    attempts: 3,
    removeOnComplete: true,
    removeOnFail: 100,
  })
  async purgeDeletedProjects(): Promise<void> {
    await this.projectService.purgeDeletedProjects();
  }
}
