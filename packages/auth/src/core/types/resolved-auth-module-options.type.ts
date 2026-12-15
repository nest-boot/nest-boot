import type { AuthModuleOptions } from "../interfaces/auth-module-options.interface.js";

/** The HTTP handler and Better Auth share this normalized absolute mount. */
export type ResolvedAuthModuleOptions = AuthModuleOptions & {
  basePath: string;
};
