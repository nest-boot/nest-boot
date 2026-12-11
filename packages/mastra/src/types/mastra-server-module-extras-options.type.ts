import type { MastraServerModuleOptions } from "./mastra-server-module-options.type.js";

/** Synchronous options for the Mastra API controller and Studio routes. */
export type MastraServerModuleExtrasOptions = Pick<
  MastraServerModuleOptions,
  "path" | "decorators" | "studio"
>;
