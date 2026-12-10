import { Module } from "@nestjs/common";

import { ConfigurableModuleClass } from "./i18n.module-definition.js";
import { I18nCoreModule } from "./i18n-core.module.js";

/**
 * Module that provides i18n (internationalization) support via i18next.
 *
 * Initializes an isolated i18next instance with file-system backend and HTTP
 * language detection, and makes it available through dependency injection and
 * the request context.
 */
@Module({
  imports: [I18nCoreModule],
  exports: [I18nCoreModule],
})
export class I18nModule extends ConfigurableModuleClass {}
