import type { i18n } from "i18next";

import { i18nFallback } from "../constants/translation.constants.js";

/**
 * Gets the current module-initialized fallback i18n instance, if any.
 * @returns Current fallback i18n instance or `undefined`
 * @internal
 */
export function getDefaultI18nInstance(): i18n | undefined {
  return i18nFallback.instance;
}
