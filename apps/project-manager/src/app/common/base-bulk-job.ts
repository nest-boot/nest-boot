import { JobAuthService, type JobPermission } from '@nest-boot/auth';
import { BaseAuthJob } from '@nest-boot/queue';
import { Inject } from '@nestjs/common';

export abstract class BaseBulkJob extends BaseAuthJob<JobPermission> {
  @Inject(JobAuthService)
  protected readonly jobAuthService!: JobAuthService;
}
