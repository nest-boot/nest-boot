import type { DynamicResolverOptions } from "@nest-boot/graphql";

import type { FileUploadOptions } from "../interfaces/file-upload-options.interface.js";
import { assertClassDecorators } from "./assert-class-decorators.util.js";

/**
 * Resolves and validates {@link FileUploadOptions} with defaults.
 * @param options - Optional user-supplied module options.
 * @returns Validated dynamic resolver options.
 */
export function resolveUploadResolverOptions(
  options: FileUploadOptions = {},
): Required<DynamicResolverOptions> {
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new Error("File upload options must be an object");
  }
  if ("graphql" in options) {
    throw new Error(
      "Use upload.decorators instead of upload.graphql in FileModuleOptions",
    );
  }
  const { decorators = [] } = options;

  assertClassDecorators(decorators, "upload");

  return { decorators };
}
