import { LANGUAGE, RequestContext } from "@nest-boot/request-context";
import type { i18n, TOptions } from "i18next";
import i18next from "i18next";

import { I18N } from "../i18n.constants.js";

/**
 * Translates using the request or application instance resolved by RequestContext, falling back to the i18next default instance.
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
    i18next;

  const language = RequestContext.isActive()
    ? RequestContext.get<string>(LANGUAGE)
    : undefined;
  if (language && !options?.lng && !options?.lngs) {
    return instance.t(key, { ...options, lng: language });
  }
  return options === undefined ? instance.t(key) : instance.t(key, options);
};

/** Alias for {@link translation}. */
export const t = translation;
