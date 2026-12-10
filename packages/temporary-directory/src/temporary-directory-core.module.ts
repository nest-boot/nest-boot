import { tmpdir } from "node:os";
import { join, win32 } from "node:path";

import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import { Global, Inject, Module, Optional } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";

import type { TemporaryDirectoryModuleOptions } from "./interfaces/temporary-directory-module-options.interface.js";
import { TEMPORARY_DIRECTORY_ROOT } from "./temporary-directory.constants.js";
import { MODULE_OPTIONS_TOKEN } from "./temporary-directory.module-definition.js";
import { TemporaryDirectoryRoot } from "./temporary-directory-root.js";

/** Registers the shared request-context temporary-directory lifecycle. */
@Global()
@Module({
  imports: [RequestContextModule],
})
export class TemporaryDirectoryCoreModule {
  private readonly basePath: string;

  /**
   * Registers allocation and disposal of each context's temporary root.
   * @param options - Optional application-wide directory settings.
   * @throws {TypeError} If baseDir is not a single directory name.
   */
  constructor(
    @Optional()
    @Inject(MODULE_OPTIONS_TOKEN)
    options?: TemporaryDirectoryModuleOptions,
  ) {
    const baseDir = options?.baseDir ?? "nest-boot";
    if (
      !baseDir ||
      baseDir === "." ||
      baseDir === ".." ||
      baseDir.includes("\0") ||
      win32.basename(baseDir) !== baseDir
    ) {
      throw new TypeError("baseDir must be a single directory name");
    }
    this.basePath = join(tmpdir(), baseDir);

    RequestContext.registerMiddleware(
      "temporary-directory",
      async (context, next) => {
        const core = context.get(TemporaryDirectoryCoreModule);
        if (!core && context.get(ModuleRef)) {
          return await next();
        }
        // Standalone RequestContext.run() calls have no Nest container to resolve.
        const { basePath } = core ?? this;
        await using root = new TemporaryDirectoryRoot(basePath);
        context.set(TEMPORARY_DIRECTORY_ROOT, root);
        return await next();
      },
    );
  }
}
