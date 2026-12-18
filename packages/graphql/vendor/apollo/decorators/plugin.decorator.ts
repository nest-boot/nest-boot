import { SetMetadata } from "@nestjs/common";
import { PLUGIN_METADATA } from "../constants/index.js";

/**
 * Decorator that marks a class as an Apollo plugin.
 *
 * Application plugins run before plugins marked last, regardless of module order.
 * @publicApi
 */
export function Plugin(options?: { order?: "last" }): ClassDecorator {
  return SetMetadata(PLUGIN_METADATA, options?.order ?? "default");
}
