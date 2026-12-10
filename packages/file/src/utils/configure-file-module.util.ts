import { configureController } from "@nest-boot/common";
import { configureResolver } from "@nest-boot/graphql";
import type { DynamicModule, Provider, Type } from "@nestjs/common";

import { FileRedirectController } from "../controllers/file-redirect.controller.js";
import { FILE_REDIRECT_PATH } from "../file.constants.js";
import type { FileModuleExtras } from "../interfaces/file-module-extras.interface.js";
import { TemporaryFileUploadResolver } from "../resolvers/temporary-file-upload.resolver.js";
import { resolveRedirectControllerOptions } from "./resolve-redirect-controller-options.util.js";
import { resolveUploadResolverOptions } from "./resolve-upload-resolver-options.util.js";

/**
 * Applies synchronous Pattern 1 structural options (`fileRedirectController`,
 * `temporaryFileUploadResolver`) onto `FileModule`'s dynamic module definition.
 * @param definition - Base dynamic module definition from `ConfigurableModuleBuilder`.
 * @param extras - Synchronous structural options from `forRoot` / `forRootAsync`.
 * @param coreModule - Reference to `FileCoreModule` for core service visibility.
 * @returns Dynamic module definition with native redirect controller and upload resolver attached.
 */
export function configureFileModule(
  definition: DynamicModule,
  extras: FileModuleExtras,
  coreModule: Type,
): DynamicModule {
  const redirectOptions = resolveRedirectControllerOptions(
    extras.fileRedirectController,
  );
  const uploadOptions = resolveUploadResolverOptions(
    extras.temporaryFileUploadResolver,
  );

  const redirectController = redirectOptions
    ? configureController(FileRedirectController, redirectOptions)
    : null;
  const redirectImports: DynamicModule[] = redirectOptions
    ? [
        {
          global: true,
          module: class FileRedirectRouteHostModule {},
          providers: [
            { provide: FILE_REDIRECT_PATH, useValue: redirectOptions.path },
          ],
          exports: [FILE_REDIRECT_PATH],
        },
      ]
    : [];

  const uploadProviders: Provider[] = uploadOptions
    ? [
        {
          provide: TemporaryFileUploadResolver,
          useClass: configureResolver(
            TemporaryFileUploadResolver,
            uploadOptions,
          ),
        },
      ]
    : [];

  return {
    ...definition,
    imports: [...(definition.imports ?? []), coreModule, ...redirectImports],
    controllers: [
      ...(definition.controllers ?? []),
      ...(redirectController ? [redirectController] : []),
    ],
    providers: [...(definition.providers ?? []), ...uploadProviders],
    exports: [
      ...(definition.exports ?? []),
      coreModule,
      ...(uploadOptions ? [TemporaryFileUploadResolver] : []),
    ],
  };
}
