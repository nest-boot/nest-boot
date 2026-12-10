import type { MastraModuleExtras } from "../interfaces/mastra-module-extras.interface.js";
import type { MastraStudioOptions } from "../interfaces/mastra-studio-options.interface.js";
import { isPlainObject } from "./is-plain-object.util.js";

/**
 * Normalizes the `studio` option into concrete boolean flags.
 * @param studio - Raw `studio` module option.
 * @param serverEnabled - Whether Mastra HTTP server routes are enabled (default: `false`).
 * @returns Normalized Studio options.
 * @throws {Error} When `studio` or its boolean flags are invalid.
 */
export function normalizeMastraStudioOptions(
  studio?: MastraModuleExtras["studio"],
  serverEnabled = false,
): {
  enabled: boolean;
  hideCloudCta: boolean;
  telemetryDisabled: boolean;
} {
  if (
    studio !== undefined &&
    typeof studio !== "boolean" &&
    !isPlainObject(studio)
  ) {
    throw new Error(
      "Mastra studio option must be a boolean or an options object",
    );
  }

  if (studio === false) {
    return {
      enabled: false,
      hideCloudCta: true,
      telemetryDisabled: true,
    };
  }

  if (studio === undefined) {
    return {
      enabled: serverEnabled,
      hideCloudCta: true,
      telemetryDisabled: true,
    };
  }

  if (studio === true) {
    return {
      enabled: true,
      hideCloudCta: true,
      telemetryDisabled: true,
    };
  }

  const config: MastraStudioOptions = studio;
  if (
    config.hideCloudCta !== undefined &&
    typeof config.hideCloudCta !== "boolean"
  ) {
    throw new Error("Mastra studio.hideCloudCta must be a boolean");
  }
  if (
    config.telemetryDisabled !== undefined &&
    typeof config.telemetryDisabled !== "boolean"
  ) {
    throw new Error("Mastra studio.telemetryDisabled must be a boolean");
  }

  return {
    enabled: true,
    hideCloudCta: config.hideCloudCta ?? true,
    telemetryDisabled: config.telemetryDisabled ?? true,
  };
}
