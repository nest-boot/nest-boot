import type { MastraServerOptions } from "./mastra-server-options.interface.js";
import type { MastraStudioOptions } from "./mastra-studio-options.interface.js";

/** Synchronous module extras for mounting Mastra HTTP server and Studio routes. */
export interface MastraModuleExtras {
  /**
   * Configure the Mastra HTTP routes and `@mastra/nestjs` server options.
   * - `false` / omitted: headless mode (disables Mastra HTTP routes and Studio by default)
   * - `true`: enables Mastra HTTP routes under `/api/mastra` (and Studio at `/api/mastra/studio`)
   * - object: enables and customizes `prefix`, `decorators`, and `@mastra/nestjs` server options
   */
  server?: boolean | MastraServerOptions;
  /**
   * Configure embedded Mastra Studio hosting at `${prefix}/studio`.
   * - omitted: enabled whenever `server` is enabled, disabled in headless mode
   * - `true`: enables Mastra Studio
   * - `false`: disables Mastra Studio
   * - object: enables Studio and customizes `hideCloudCta` and `telemetryDisabled`
   */
  studio?: boolean | MastraStudioOptions;
}
