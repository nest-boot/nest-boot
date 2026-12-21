import { ConfigurableModuleBuilder } from "@nest-boot/common";
import type { EntityPrimaryKeyOptions } from "@nest-boot/database";
import { createDynamicResolver } from "@nest-boot/graphql";

import type { JobHistoryModuleExtrasOptions } from "./interfaces/job-history-module-extras-options.interface.js";
import { JOB_HISTORY_OPTIONS } from "./job-history.constants.js";
import { JobResolver } from "./resolvers/job.resolver.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<EntityPrimaryKeyOptions>({
    optionsInjectionToken: JOB_HISTORY_OPTIONS,
  })
    .setClassMethodName("forRoot")
    .setExtras<JobHistoryModuleExtrasOptions>(
      { decorators: undefined },
      (definition, { decorators = [] }) => ({
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          {
            provide: JobResolver,
            useClass: createDynamicResolver(JobResolver, decorators),
          },
        ],
        exports: [...(definition.exports ?? []), JobResolver],
      }),
    )
    .build({});
