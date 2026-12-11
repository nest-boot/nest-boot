import { createDynamicController, Public } from "@nest-boot/common";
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
import { resolveDownloadPath } from "./resolve-download-path.util.js";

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
  const {
    fileRedirectController: redirect = {},
    temporaryFileUploadResolver: upload = {},
  } = extras;
  const imports = [...(definition.imports ?? [])];
  const providers = [...(definition.providers ?? [])];

  if (redirect !== false) {
    if (!redirect || typeof redirect !== "object" || Array.isArray(redirect)) {
      throw new Error("File redirect options must be an object");
    }
    const { decorators = [Public()] } = redirect;
    const path = resolveDownloadPath(redirect.path);
    imports.push({
      global: true,
      module: class FileRedirectRouteHostModule {},
      imports: [FileCoreModule, ...imports],
      controllers: [
        createDynamicController(FileRedirectController, [
          ...decorators,
          Controller({ path, version: VERSION_NEUTRAL }),
        ]),
      ],
      providers: [{ provide: FILE_REDIRECT_PATH, useValue: path }],
      exports: [FILE_REDIRECT_PATH],
    });
  }

  if (upload !== false) {
    if (!upload || typeof upload !== "object" || Array.isArray(upload)) {
      throw new Error("File upload resolver options must be an object");
    }
    providers.push(configureResolver(TemporaryFileUploadResolver, upload));
  }

  return { ...definition, imports, providers };
}
