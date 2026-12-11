import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { createDynamicResolver } from "@nest-boot/graphql";

import type { QueueApiModuleExtrasOptions } from "./interfaces/queue-api-module-extras-options.interface.js";
import { JobResolver } from "./resolvers/job.resolver.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<object>()
    .setClassMethodName("forRoot")
    .setExtras<QueueApiModuleExtrasOptions>(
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
