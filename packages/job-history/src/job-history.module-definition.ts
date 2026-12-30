import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { createDynamicResolver } from "@nest-boot/graphql";

import type { JobHistoryModuleExtrasOptions } from "./interfaces/job-history-module-extras-options.interface.js";
import { JobResolver } from "./resolvers/job.resolver.js";
import { UserJobResolver } from "./resolvers/user-job.resolver.js";
import { WorkspaceJobResolver } from "./resolvers/workspace-job.resolver.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<object>()
    .setClassMethodName("forRoot")
    .setExtras<JobHistoryModuleExtrasOptions>(
      { decorators: undefined },
      (definition, { decorators = [] }) => ({
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          ...[JobResolver, UserJobResolver, WorkspaceJobResolver].map(
            (resolver) => ({
              provide: resolver,
              useClass: createDynamicResolver<object>(resolver, decorators),
            }),
          ),
        ],
        exports: [...(definition.exports ?? []), JobResolver],
      }),
    )
    .build({});
