import type { InitOptions } from "i18next";

import type { I18nModuleOptions } from "../interfaces/i18n-module-options.interface.js";

/**
 * Maps the application language and namespace lists to i18next settings.
 * @param options - Translation settings registered by the application.
 * @returns Options for the module's i18next instance.
 */
export function resolveI18nOptions(
  options: I18nModuleOptions = {},
): InitOptions {
  const languages = options.languages?.length ? options.languages : ["en"];
  const namespaces = options.namespaces?.length
    ? options.namespaces
    : ["common"];

  return {
    supportedLngs: languages,
    preload: languages,
    fallbackLng: options.fallbackLanguage ?? languages[0],
    ns: namespaces,
    defaultNS: options.defaultNamespace ?? namespaces[0],
    load: "languageOnly",
    keySeparator: ".",
    interpolation: { escapeValue: false },
  };
}
