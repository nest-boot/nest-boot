import path from "path";

import type { I18nModuleOptions } from "../types/i18n-module-options.type.js";

/**
 * Resolves i18next initialization and middleware options with defaults.
 * @param options - Explicit i18n module options, if provided.
 * @returns Resolved i18n module options.
 */
export function resolveI18nOptions(
  options?: I18nModuleOptions,
): I18nModuleOptions {
  const rawOptions = options ?? {};

  return {
    backend: {
      loadPath: path.join(process.cwd(), "locales/{{lng}}/{{ns}}.json"),
      addPath: path.join(process.cwd(), "locales/{{lng}}/{{ns}}.json"),
    },
    fallbackLng: "en",
    keySeparator: false,
    interpolation: { escapeValue: false },
    ...rawOptions,
  };
}
