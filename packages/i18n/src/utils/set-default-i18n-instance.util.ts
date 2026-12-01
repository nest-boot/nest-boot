import type { i18n } from "i18next";

import { i18nFallback } from "../constants/translation.constants.js";

/**
 * Sets or clears the module-initialized fallback i18n instance used outside a RequestContext.
 * @param instance - Configured i18n instance or `undefined` on shutdown
 * @internal
 */
export function setDefaultI18nInstance(instance: i18n | undefined): void {
  i18nFallback.instance = instance;
}
