import { SetMetadata } from "@nestjs/common";

import { PLUGIN_METADATA } from "../constants/apollo.constants.js";

/**
 * Decorator that marks a class as an Apollo plugin.
 *
 * Application plugins run before plugins marked last, regardless of module order.
 * @param options Configuration for this declaration.
 * @param options.order Placement relative to application plugins.
 * @returns Class decorator registering the Apollo plugin.
 */
export function Plugin(options?: { order?: "last" }): ClassDecorator {
  return SetMetadata(PLUGIN_METADATA, options?.order ?? "default");
}
