import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import { Global, Module } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";

import { TEMPORARY_DIRECTORY_ROOT } from "./temporary-directory.constants.js";
import { TemporaryDirectoryRoot } from "./temporary-directory-root.js";

/** Registers the shared request-context temporary-directory lifecycle. */
@Global()
@Module({
  imports: [RequestContextModule],
})
export class TemporaryDirectoryCoreModule {
  /** Registers lifecycle ownership for contexts that use the service. */
  constructor() {
    RequestContext.registerMiddleware(
      "temporary-directory",
      async (context, next) => {
        if (
          context.get(ModuleRef) &&
          !context.get(TemporaryDirectoryCoreModule)
        ) {
          return await next();
        }
        await using root = new TemporaryDirectoryRoot();
        context.set(TEMPORARY_DIRECTORY_ROOT, root);
        return await next();
      },
    );
  }
}
