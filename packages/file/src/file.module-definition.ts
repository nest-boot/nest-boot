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
  DEFAULT_FILE_PATH,
  FILE_REDIRECT_PATH,
} from "./file.constants.js";
import { FileCoreModule } from "./file-core.module.js";
import type { FileModuleExtrasOptions } from "./interfaces/file-module-extras-options.interface.js";
import type { FileModuleOptions } from "./interfaces/file-module-options.interface.js";
import { TemporaryFileUploadResolver } from "./resolvers/temporary-file-upload.resolver.js";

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
      optionsHost,
    ): DynamicModule => {
      if (redirect !== false) {
        const { path = DEFAULT_FILE_PATH, decorators = [Public()] } = redirect;
        optionsHost.imports = [FileCoreModule, ...(optionsHost.imports ?? [])];
        optionsHost.controllers = [
          ...(optionsHost.controllers ?? []),
          createDynamicController(FileRedirectController, [
            ...decorators,
            Controller({ path, version: VERSION_NEUTRAL }),
          ]),
        ];
        optionsHost.providers = [
          ...(optionsHost.providers ?? []),
          { provide: FILE_REDIRECT_PATH, useValue: path },
        ];
        optionsHost.exports = [
          ...(optionsHost.exports ?? []),
          FILE_REDIRECT_PATH,
        ];
      }

      if (upload === false) {
        return definition;
      }

      return {
        ...definition,
        providers: [
          ...(definition.providers ?? []),
          configureResolver(TemporaryFileUploadResolver, upload),
        ],
      };
    },
  )
  .build({});
