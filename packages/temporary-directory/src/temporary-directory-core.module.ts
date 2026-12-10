import { lstat, mkdir, mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep, win32 } from "node:path";

import {
  RequestContext,
  RequestContextModule,
} from "@nest-boot/request-context";
import { Global, Inject, Module, Optional } from "@nestjs/common";

import type { TemporaryDirectoryModuleOptions } from "./interfaces/temporary-directory-module-options.interface.js";
import { TemporaryDirectoryService } from "./services/temporary-directory.service.js";
import {
  TEMPORARY_DIRECTORY_ROOT,
  TEMPORARY_DIRECTORY_SERVICE,
} from "./temporary-directory.constants.js";
import { MODULE_OPTIONS_TOKEN } from "./temporary-directory.module-definition.js";

/** Registers the shared request-context temporary-directory lifecycle. */
@Global()
@Module({
  imports: [RequestContextModule],
  providers: [
    {
      provide: TEMPORARY_DIRECTORY_SERVICE,
      useClass: TemporaryDirectoryService,
    },
  ],
  exports: [TEMPORARY_DIRECTORY_SERVICE],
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
        // The middleware registry also serves other Nest application contexts in this process.
        const { basePath } = context.get(TemporaryDirectoryCoreModule) ?? this;
        await mkdir(basePath, { recursive: true, mode: 0o700 });
        // A predictable parent under a shared system temp directory may already exist.
        const stat = await lstat(basePath);
        const uid = process.getuid?.();
        if (
          !stat.isDirectory() ||
          (uid !== undefined && (stat.uid !== uid || (stat.mode & 0o022) !== 0))
        ) {
          throw new Error(
            `Temporary base directory must be owned and controlled by the application user: ${basePath}`,
          );
        }
        await using temporaryDirectory = await mkdtempDisposable(
          `${basePath}${sep}`,
        );
        context.set(TEMPORARY_DIRECTORY_ROOT, temporaryDirectory.path);
        return await next();
      },
    );
  }
}
