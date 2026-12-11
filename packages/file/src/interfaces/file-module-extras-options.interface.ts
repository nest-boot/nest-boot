import type { ConfigureResolverOptions } from "@nest-boot/graphql";

import type { FileRedirectControllerOptions } from "./file-redirect-controller-options.interface.js";

/** Synchronous scan-time structural options for {@link FileModule.forRoot} and {@link FileModule.forRootAsync}. */
export interface FileModuleExtrasOptions {
  /**
   * Configuration for the signed-download redirect controller (`FileRedirectController`).
   * Pass `false` to disable the redirect route and signed download links.
   * Defaults to `{ path: "files", decorators: [Public()] }`.
   */
  fileRedirectController?: false | FileRedirectControllerOptions;

  /**
   * Configuration for the temporary-upload GraphQL resolver (`TemporaryFileUploadResolver`).
   * Pass `false` to omit the `createTemporaryFileUploads` GraphQL mutation.
   * Defaults to `{ decorators: [] }`.
   */
  temporaryFileUploadResolver?: false | ConfigureResolverOptions;
}
