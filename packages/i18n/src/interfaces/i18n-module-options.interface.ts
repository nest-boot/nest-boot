/** Languages and namespaces loaded from the application's locales directory. */
export interface I18nModuleOptions {
  /** Supported languages to preload. Defaults to ["en"]. */
  languages?: readonly string[];
  /** Namespaces to preload for each language. Defaults to ["common"]. */
  namespaces?: readonly string[];
  /** Namespace for unqualified keys. Defaults to the first namespace. */
  defaultNamespace?: string;
  /** Language used when a translation is unavailable. Defaults to the first language. */
  fallbackLanguage?: string;
}
