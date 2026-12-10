import { tmpdir } from "node:os";
import { join, win32 } from "node:path";

import { RequestContext } from "@nest-boot/request-context";
import { Inject, Injectable, Optional } from "@nestjs/common";

import type { TemporaryDirectoryModuleOptions } from "../interfaces/temporary-directory-module-options.interface.js";
import { TEMPORARY_DIRECTORY_ROOT } from "../temporary-directory.constants.js";
import { MODULE_OPTIONS_TOKEN } from "../temporary-directory.module-definition.js";
import type { TemporaryDirectoryRoot } from "../temporary-directory-root.js";

const NAMESPACE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const INVALID_NAMESPACE_MESSAGE =
  "Temporary directory namespace must be 1-64 characters using only letters, numbers, hyphens, and underscores";

/** Allocates temporary directories within the current request context. */
@Injectable()
export class TemporaryDirectoryService {
  private readonly basePath: string;

  /**
   * Uses the configuration of the Nest application that provides this service.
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
  }

  /**
   * Creates an isolated child directory removed when its request context ends.
   * @param namespace - Optional namespace containing only letters, numbers,
   *   hyphens, and underscores, up to 64 characters.
   * @returns Path of the newly created temporary directory.
   */
  async create(namespace?: string): Promise<string> {
    if (!RequestContext.isActive()) {
      throw new Error("Temporary directory requires an active RequestContext");
    }

    const root = RequestContext.get<TemporaryDirectoryRoot>(
      TEMPORARY_DIRECTORY_ROOT,
    );
    if (!root) {
      throw new Error("Temporary directory context is not initialized");
    }

    if (namespace !== undefined && !NAMESPACE_PATTERN.test(namespace)) {
      throw new TypeError(INVALID_NAMESPACE_MESSAGE);
    }

    return await root.create(this.basePath, namespace);
  }
}
