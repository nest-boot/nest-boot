/** HTTP settings shared by the Vite plugin and the generated Node entry. */
export interface StartServerOptions {
  /** Production static root relative to the working directory. Defaults to Vite's client output. Use false for external hosting. */
  clientDirectory?: string | false;
  /** Maximum request body size in bytes for Start requests. Defaults to 1 MiB. */
  maxRequestBodySize?: number;
}
