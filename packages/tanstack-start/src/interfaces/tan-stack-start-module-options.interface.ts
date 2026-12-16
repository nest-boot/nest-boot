/** Express hosting options for TanStack Start. */
export interface TanStackStartModuleOptions {
  /** Override the Vite client directory, or disable asset hosting with false. */
  clientDirectory?: string | false;
  /** Maximum size in bytes for Start request bodies. Defaults to 1 MiB. */
  maxRequestBodySize?: number;
  /** Create a fresh server-side context, for example with a service injected via forRootAsync. */
  createContext?: (request: Request) => object | Promise<object>;
}
