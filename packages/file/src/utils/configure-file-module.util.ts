import { configureController } from "@nest-boot/common";
import { configureResolver } from "@nest-boot/graphql";
import type { DynamicModule, Provider, Type } from "@nestjs/common";

import { FileRedirectController } from "../controllers/file-redirect.controller.js";
import { FILE_REDIRECT_ROUTE_OPTIONS_TOKEN } from "../file.constants.js";
import type { FileModuleExtras } from "../interfaces/file-module-extras.interface.js";
import type { FileRedirectRouteState } from "../interfaces/file-redirect-route-state.interface.js";
import { TemporaryFileUploadResolver } from "../resolvers/temporary-file-upload.resolver.js";
import { DEFAULT_FILE_PATH } from "./resolve-download-path.util.js";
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
  const redirectState: FileRedirectRouteState = redirectOptions
    ? { enabled: true, path: redirectOptions.path }
    : { enabled: false, path: DEFAULT_FILE_PATH };

  const redirectHostModule: DynamicModule = {
    global: true,
    module: class FileRedirectRouteHostModule {},
    providers: [
      { provide: FILE_REDIRECT_ROUTE_OPTIONS_TOKEN, useValue: redirectState },
    ],
    exports: [FILE_REDIRECT_ROUTE_OPTIONS_TOKEN],
  };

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
    imports: [...(definition.imports ?? []), coreModule, redirectHostModule],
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
