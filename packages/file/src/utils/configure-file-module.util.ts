import { createDynamicController } from "@nest-boot/common";
import { configureResolver } from "@nest-boot/graphql";
import {
  Controller,
  type DynamicModule,
  VERSION_NEUTRAL,
} from "@nestjs/common";

import { FileRedirectController } from "../controllers/file-redirect.controller.js";
import { FILE_REDIRECT_PATH } from "../file.constants.js";
import { FileCoreModule } from "../file-core.module.js";
import type { FileModuleExtras } from "../interfaces/file-module-extras.interface.js";
import { TemporaryFileUploadResolver } from "../resolvers/temporary-file-upload.resolver.js";
import { resolveRedirectControllerOptions } from "./resolve-redirect-controller-options.util.js";

/**
 * Applies synchronous endpoint options (`fileRedirectController`,
 * `temporaryFileUploadResolver`) onto `FileModule`'s dynamic module definition.
 * @param definition - Base dynamic module definition from `ConfigurableModuleBuilder`.
 * @param extras - Synchronous structural options from `forRoot` / `forRootAsync`.
 * @returns Dynamic module definition with native redirect controller and upload resolver attached.
 */
export function configureFileModule(
  definition: DynamicModule,
  extras: FileModuleExtras,
): DynamicModule {
  const redirectOptions = resolveRedirectControllerOptions(
    extras.fileRedirectController,
  );
  const uploadOptions = extras.temporaryFileUploadResolver;
  if (
    uploadOptions !== false &&
    uploadOptions !== undefined &&
    (uploadOptions === null ||
      typeof uploadOptions !== "object" ||
      Array.isArray(uploadOptions))
  ) {
    throw new Error("File upload resolver options must be an object");
  }

  const imports = definition.imports ?? [];
  const redirectImports: DynamicModule[] = redirectOptions
    ? [
        {
          global: true,
          module: class FileRedirectRouteHostModule {},
          imports: [FileCoreModule, ...imports],
          controllers: [
            createDynamicController(FileRedirectController, [
              ...redirectOptions.decorators,
              Controller({
                path: redirectOptions.path,
                version: VERSION_NEUTRAL,
              }),
            ]),
          ],
          providers: [
            { provide: FILE_REDIRECT_PATH, useValue: redirectOptions.path },
          ],
          exports: [FILE_REDIRECT_PATH],
        },
      ]
    : [];

  const uploadResolvers =
    uploadOptions === false
      ? []
      : [configureResolver(TemporaryFileUploadResolver, uploadOptions)];

  return {
    ...definition,
    imports: [...imports, ...redirectImports],
    providers: [...(definition.providers ?? []), ...uploadResolvers],
  };
}
