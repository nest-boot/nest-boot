import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { configureResolver } from "@nest-boot/graphql";

import type { QueueApiModuleExtrasOptions } from "./interfaces/queue-api-module-extras-options.interface.js";
import { JobResolver } from "./resolvers/job.resolver.js";

export const { ConfigurableModuleClass } =
  new ConfigurableModuleBuilder<object>()
    .setClassMethodName("forRoot")
    .setExtras<QueueApiModuleExtrasOptions>(
      { decorators: undefined },
      (definition, extras) => ({
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          {
            provide: JobResolver,
            useClass: configureResolver(JobResolver, extras),
          },
        ],
        exports: [...(definition.exports ?? []), JobResolver],
      }),
    )
    .build({});
