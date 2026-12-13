import { BaseJob } from "@nest-boot/queue";
import { Injectable, type OnModuleInit, type Type } from "@nestjs/common";
import { DiscoveryService, ModuleRef } from "@nestjs/core";

import { JOB_HISTORY_FEATURE_JOBS } from "../job-history.constants.js";

/** Resolves feature registrations to the persisted identities of singleton jobs. */
@Injectable()
export class JobVisibilityService implements OnModuleInit {
  pairs: { queue: string; name: string }[] = [];

  constructor(
    private readonly discoveryService: DiscoveryService,
    private readonly moduleRef: ModuleRef,
  ) {}

  onModuleInit(): void {
    const jobs = new Set<BaseJob>();
    for (const provider of this.discoveryService.getProviders()) {
      if (provider.token !== JOB_HISTORY_FEATURE_JOBS) {
        continue;
      }
      for (const token of provider.instance as readonly Type<BaseJob>[]) {
        const job = this.moduleRef.get(token, { strict: false });
        if (!(job instanceof BaseJob)) {
          throw new Error(
            `JobHistoryModule.forFeature requires a BaseJob provider for ${token.name}.`,
          );
        }
        jobs.add(job);
      }
    }
    this.pairs = [...jobs].map((job) => ({
      queue: job.queue.name,
      name: job.name,
    }));
  }
}
