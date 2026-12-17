import type { i18n, InitOptions } from "i18next";

/** Configuration options for the I18nModule, extending i18next InitOptions. */
export type I18nModuleOptions = InitOptions & {
  /** Plugins registered with i18next.use() in order before initialization. */
  plugins?: Parameters<i18n["use"]>[0][];
};
