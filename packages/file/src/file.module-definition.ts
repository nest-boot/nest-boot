import {
  ConfigurableModuleBuilder,
  createDynamicController,
  Public,
} from "@nest-boot/common";
import { configureResolver } from "@nest-boot/graphql";
import {
  Controller,
  type DynamicModule,
  VERSION_NEUTRAL,
} from "@nestjs/common";

import { FileRedirectController } from "./controllers/file-redirect.controller.js";
import {
  BASE_MODULE_OPTIONS_TOKEN as FILE_BASE_OPTIONS_TOKEN,
  FILE_REDIRECT_PATH,
} from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import type { FileModuleExtrasOptions } from "./interfaces/file-module-extras-options.interface.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";
import { resolveDownloadPath } from "./utils/resolve-download-path.util.js";

export const {
  ConfigurableModuleClass,
  MODULE_OPTIONS_TOKEN: BASE_MODULE_OPTIONS_TOKEN,
  OPTIONS_TYPE,
  ASYNC_OPTIONS_TYPE,
} = new ConfigurableModuleBuilder<FileModuleOptions>({
  optionsInjectionToken: FILE_BASE_OPTIONS_TOKEN,
})
  .setClassMethodName("forRoot")
  .setExtras<Required<FileModuleExtrasOptions>>(
    {
      fileRedirectController: {},
      temporaryFileUploadResolver: {},
    },
    (
      definition,
      { fileRedirectController: redirect, temporaryFileUploadResolver: upload },
    ): DynamicModule => {
      const imports = [...(definition.imports ?? [])];
      const providers = [...(definition.providers ?? [])];

      if (redirect !== false) {
        if (
          !redirect ||
          typeof redirect !== "object" ||
          Array.isArray(redirect)
        ) {
          throw new Error("File redirect options must be an object");
        }
        const { path: configuredPath, decorators = [Public()] } = redirect;
        const path = resolveDownloadPath(configuredPath);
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
    },
  )
  .build({});
