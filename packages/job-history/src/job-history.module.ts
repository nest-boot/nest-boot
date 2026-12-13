import type { BaseJob } from "@nest-boot/queue";
import { type DynamicModule, Module, type Type } from "@nestjs/common";

import { JOB_HISTORY_FEATURE_JOBS } from "./job-history.constants.js";
import { ConfigurableModuleClass } from "./job-history.module-definition.js";
import { JobHistoryCoreModule } from "./job-history-core.module.js";

/**
 * Authenticated Job APIs using the application's database and auth configuration.
 * Call `JobHistoryModule.forRoot()` (or `forRootAsync()`) in the root module to mount
 * `JobResolver` with optional class decorators.
 */
@Module({
  imports: [JobHistoryCoreModule],
  exports: [JobHistoryCoreModule],
})
export class JobHistoryModule extends ConfigurableModuleClass {
  /**
   * Makes the specified job histories queryable within their authorized scopes.
   * @param jobs - Job tokens provided by business modules.
   * @returns Feature module declaring visibility for those jobs.
   */
  static forFeature(jobs: readonly Type<BaseJob>[]): DynamicModule {
    return {
      module: JobHistoryModule,
      providers: [{ provide: JOB_HISTORY_FEATURE_JOBS, useValue: [...jobs] }],
    };
  }
}
