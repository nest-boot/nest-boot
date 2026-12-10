import type { MastraModuleExtras } from "../interfaces/mastra-module-extras.interface.js";
import type { MastraModuleOptions } from "./mastra-module-options.type.js";

/** Combined Mastra runtime and server/Studio module options. */
export type ResolvedMastraModuleOptions = MastraModuleOptions &
  MastraModuleExtras;
