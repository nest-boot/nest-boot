import type { AuthModuleChangeEmailOptions } from "./auth-module-change-email-options.interface.js";
import type { AuthModuleDeleteUserOptions } from "./auth-module-delete-user-options.interface.js";

/** User lifecycle callbacks. */
export interface AuthModuleUserOptions {
  /** Email-change lifecycle configuration. */
  changeEmail?: AuthModuleChangeEmailOptions;
  /** User-deletion lifecycle configuration. */
  deleteUser?: AuthModuleDeleteUserOptions;
}
