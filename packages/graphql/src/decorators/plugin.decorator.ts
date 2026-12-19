import { SetMetadata } from "@nestjs/common";

import { PLUGIN_METADATA } from "../graphql.constants.js";

/**
 * Decorator that marks a class as a Yoga plugin.
 *
 * Application plugins run before plugins marked last, regardless of module order.
 * @param options Configuration for this declaration.
 * @param options.order Placement relative to application plugins.
 * @returns Class decorator registering the Yoga plugin.
 */
export function Plugin(options?: { order?: "last" }): ClassDecorator {
  return SetMetadata(PLUGIN_METADATA, options?.order ?? "default");
}
