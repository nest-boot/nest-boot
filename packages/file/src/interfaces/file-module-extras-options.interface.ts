import type { FileRedirectControllerOptions } from "./file-redirect-controller-options.interface.js";

/** Synchronous scan-time structural options for {@link FileModule.forRoot} and {@link FileModule.forRootAsync}. */
export interface FileModuleExtrasOptions {
  /**
   * Configuration for the signed-download redirect controller (`FileRedirectController`).
   * Defaults to `{ path: "files", decorators: [Public()] }`.
   */
  fileRedirectController?: FileRedirectControllerOptions;

  /**
   * Configuration for the temporary-upload GraphQL resolver (`TemporaryFileUploadResolver`).
   * Defaults to `{ decorators: [] }`.
   */
  temporaryFileUploadResolver?: { decorators?: readonly ClassDecorator[] };
}
