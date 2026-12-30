import type { BaseJob } from "@nest-boot/queue";
import { type DynamicModule, Module, type Type } from "@nestjs/common";

import { JOB_HISTORY_FEATURE_JOBS } from "./job-history.constants.js";
import { ConfigurableModuleClass } from "./job-history.module-definition.js";
import { JobHistoryCoreModule } from "./job-history-core.module.js";
import { JobHistoryFeatureModule } from "./job-history-feature.module.js";

/**
 * Authenticated Job APIs using the application's database and auth configuration.
 * Call `JobHistoryModule.forRoot()` (or `forRootAsync()`) in the root module to mount
 * the job history resolvers with optional class decorators.
 */
@Module({
  imports: [JobHistoryCoreModule],
  exports: [JobHistoryCoreModule],
})
export class JobHistoryModule extends ConfigurableModuleClass {
  /**
   * Makes the specified job histories queryable within their authorized scopes.
   * @param jobs - Job tokens provided by business modules.
   * @returns A feature module registering visible jobs and re-exporting JobHistoryModule.
   */
  static forFeature(jobs: readonly Type<BaseJob>[]): DynamicModule {
    return {
      module: JobHistoryFeatureModule,
      imports: [JobHistoryModule],
      providers: [{ provide: JOB_HISTORY_FEATURE_JOBS, useValue: [...jobs] }],
      exports: [JobHistoryModule],
    };
  }
}
