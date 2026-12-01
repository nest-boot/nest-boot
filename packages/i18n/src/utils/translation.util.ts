import { RequestContext } from "@nest-boot/request-context";
import type { i18n, TOptions } from "i18next";
import i18next from "i18next";

import { i18nFallback } from "../constants/translation.constants.js";
import { I18N } from "../i18n.constants.js";

/**
 * Translates the given key using the request-scoped i18n instance, or the global i18next fallback.
 * @param key - Translation key or array of keys
 * @param options - Optional i18next translation options
 * @returns The translated string
 */
export const translation = (
  key: string | string[],
  options?: TOptions,
): string => {
  const instance =
    (RequestContext.isActive() ? RequestContext.get<i18n>(I18N) : undefined) ??
    i18nFallback.instance ??
    i18next;

  if (typeof options !== "undefined") {
    return instance.t(key, options);
  }

  return instance.t(key);
};

/** Alias for {@link translation}. */
export const t = translation;
