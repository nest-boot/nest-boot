import type { TanStackStartServerEntry } from "./tan-stack-start-server-entry.interface.js";

/** Express hosting options. Relative paths resolve from the application working directory. */
export interface TanStackStartModuleOptions {
  /** Built ESM entry path or an existing Fetch entry. Defaults to dist/server/server.js. */
  serverEntry?: string | TanStackStartServerEntry;
  /** Public build directory (dist/client), or false for external hosting. */
  clientDirectory?: string | false;
  /** Path prefixes reserved for Nest, matched on segment boundaries. Defaults to /api and /.well-known. */
  exclude?: readonly string[];
  /** Enable Vite middleware and its live SSR entry instead of loading the production build. */
  dev?: boolean;
  /** Maximum size in bytes for Start request bodies. Defaults to 1 MiB. */
  maxRequestBodySize?: number;
  /** Create a fresh server-side context, for example with a service injected via forRootAsync. */
  createContext?: (request: Request) => object | Promise<object>;
}
