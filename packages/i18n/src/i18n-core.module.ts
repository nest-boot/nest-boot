import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { MiddlewareManager, MiddlewareModule } from "@nest-boot/middleware";
import {
  RequestContextMiddleware,
  RequestContextModule,
} from "@nest-boot/request-context";
import {
  Inject,
  Module,
  type OnApplicationShutdown,
  type Provider,
} from "@nestjs/common";
import type { i18n } from "i18next";
import i18next from "i18next";
import { LanguageDetector } from "i18next-http-middleware";
import resourcesToBackend from "i18next-resources-to-backend";

import { I18N, MODULE_OPTIONS_TOKEN } from "./i18n.constants.js";
import { I18nMiddleware } from "./i18n.middleware.js";
import { BASE_MODULE_OPTIONS_TOKEN } from "./i18n.module-definition.js";
import type { I18nModuleOptions } from "./types/i18n-module-options.type.js";
import { getDefaultI18nInstance } from "./utils/get-default-i18n-instance.util.js";
import { resolveI18nOptions } from "./utils/resolve-i18n-options.util.js";
import { setDefaultI18nInstance } from "./utils/set-default-i18n-instance.util.js";

const i18nOptionsProvider: Provider<I18nModuleOptions> = {
  provide: MODULE_OPTIONS_TOKEN,
  inject: [{ token: BASE_MODULE_OPTIONS_TOKEN, optional: true }],
  useFactory: (options?: I18nModuleOptions): I18nModuleOptions =>
    resolveI18nOptions(options),
};

const i18nProvider: Provider<i18n> = {
  provide: I18N,
  inject: [MODULE_OPTIONS_TOKEN],
  useFactory: async ({ plugins = [], ...options }: I18nModuleOptions) => {
    const locales = join(process.cwd(), "locales");
    const backend = resourcesToBackend(
      (language: string, namespace: string) => {
        const file = join(locales, language, `${namespace}.json`);
        return import(pathToFileURL(file).href, { with: { type: "json" } });
      },
    );
    const instance = i18next
      .createInstance()
      .use(LanguageDetector)
      .use(backend);

    for (const plugin of plugins) {
      instance.use(plugin);
    }

    await instance.init(options);

    setDefaultI18nInstance(instance);

    return instance;
  },
};

/** Internal singleton core module owning the i18next instance and request language middleware. */
@Module({
  imports: [RequestContextModule, MiddlewareModule],
  providers: [i18nOptionsProvider, I18nMiddleware, i18nProvider],
  exports: [i18nProvider],
})
export class I18nCoreModule implements OnApplicationShutdown {
  /**
   * Registers i18n middleware after request context initialization.
   * @param middlewareManager - Manager that registers request middleware.
   * @param i18nMiddleware - Middleware that resolves the request language.
   * @param i18nInstance - Module-owned i18next instance.
   */
  constructor(
    middlewareManager: MiddlewareManager,
    i18nMiddleware: I18nMiddleware,
    @Inject(I18N)
    private readonly i18nInstance: i18n,
  ) {
    middlewareManager.use(i18nMiddleware, {
      dependencies: [RequestContextMiddleware],
    });
  }

  /** Clears the module-level fallback reference when the owning application shuts down. */
  onApplicationShutdown(): void {
    if (getDefaultI18nInstance() === this.i18nInstance) {
      setDefaultI18nInstance(undefined);
    }
  }
}
