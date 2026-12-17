import type { I18nModuleOptions } from "../types/i18n-module-options.type.js";

/**
 * Resolves i18next initialization and middleware options with defaults.
 * @param options - Explicit i18n module options, if provided.
 * @returns Resolved i18n module options.
 */
export function resolveI18nOptions(
  options?: I18nModuleOptions,
): I18nModuleOptions {
  return {
    fallbackLng: "en",
    keySeparator: false,
    interpolation: { escapeValue: false },
    ...options,
  };
}
