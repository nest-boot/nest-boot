import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./i18n.module-definition.js";
import { I18nCoreModule } from "./i18n-core.module.js";

/**
 * Module that provides i18n (internationalization) support via i18next.
 *
 * Loads JSON resources from locales/ in the application working directory,
 * initializes an isolated i18next instance with HTTP
 * language detection, and exposes it via DI and the request context.
 */
@Module({
  imports: [I18nCoreModule],
  exports: [I18nCoreModule],
})
export class I18nModule extends ConfigurableModuleClass {}
