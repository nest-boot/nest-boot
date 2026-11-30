import type { DynamicResolverOptions } from "@nest-boot/graphql";

import type { QueueApiModuleOptions } from "../interfaces/queue-api-module-options.interface.js";

/**
 * Resolves and validates {@link QueueApiModuleOptions} with defaults.
 * @param options - Optional user-supplied queue API module options.
 * @returns Validated dynamic resolver options.
 */
export function resolveQueueApiOptions(
  options: QueueApiModuleOptions = {},
): Required<DynamicResolverOptions> {
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new Error("Queue API options must be an object");
  }
  const { decorators = [] } = options;

  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Queue API decorators must be an array of class decorators",
    );
  }

  return { decorators };
}
