import type { AuthFeaturesOptions } from "./auth-features-options.interface.js";

/** Synchronous module extras for {@link AuthModule}. */
export interface AuthModuleExtras {
  /** Optional identity and credential features registered at scan time. */
  features?: AuthFeaturesOptions;
}
