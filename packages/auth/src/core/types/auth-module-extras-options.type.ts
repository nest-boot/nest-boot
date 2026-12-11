import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/** Synchronous options that determine which auth providers are registered. */
export type AuthModuleExtrasOptions = Pick<AuthModuleOptions, "features">;
