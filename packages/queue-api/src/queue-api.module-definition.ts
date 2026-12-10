import { ConfigurableModuleBuilder } from "@nest-boot/common";
import { configureResolver } from "@nest-boot/graphql";

import type { QueueApiModuleOptions } from "./interfaces/queue-api-module-options.interface.js";
import { JobResolver } from "./resolvers/job.resolver.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<object>()
  .setClassMethodName("forRoot")
  .setExtras<QueueApiModuleOptions>(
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
