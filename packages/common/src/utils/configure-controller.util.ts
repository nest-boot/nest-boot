import type { Type } from "@nestjs/common";
import {
  CONTROLLER_WATERMARK,
  PATH_METADATA,
  VERSION_METADATA,
} from "@nestjs/common/constants.js";

import type { ConfigureControllerOptions } from "../interfaces/configure-controller-options.interface.js";

/**
 * Creates an isolated controller subclass with optional route `path` and class
 * `decorators` applied synchronously before Nest scans module metadata.
 * @template TController - Base controller class type.
 * @param baseController - Base controller class defining the route handlers.
 * @param options - Optional route path and class decorators.
 * @returns An isolated subclass of `baseController`, or `baseController` unchanged when no overrides are given.
 * @throws {Error} When `path` or `decorators` is invalid, or when a decorator returns a replacement constructor.
 */
export function configureController<TController extends object>(
  baseController: Type<TController>,
  options: ConfigureControllerOptions = {},
): Type<TController> {
  const { path, decorators = [] } = options;

  if (
    path !== undefined &&
    typeof path !== "string" &&
    (!Array.isArray(path) ||
      path.some((segment) => typeof segment !== "string"))
  ) {
    throw new Error("Controller path must be a string or an array of strings");
  }

  if (
    !Array.isArray(decorators) ||
    decorators.some((decorator) => typeof decorator !== "function")
  ) {
    throw new Error(
      "Controller decorators must be an array of class decorators",
    );
  }

  if (path === undefined && decorators.length === 0) {
    return baseController;
  }

  const Base = baseController as new (...args: unknown[]) => object;
  const ConfiguredController = class extends Base {} as Type<TController>;
  Object.defineProperty(ConfiguredController, "name", {
    value: baseController.name,
  });

  for (const decorator of decorators) {
    const result = decorator(ConfiguredController);
    if (result !== undefined && result !== ConfiguredController) {
      throw new Error(
        "Controller decorators cannot replace the controller class",
      );
    }
  }

  if (
    Reflect.hasOwnMetadata(VERSION_METADATA, ConfiguredController) &&
    Reflect.getOwnMetadata(VERSION_METADATA, ConfiguredController) === undefined
  ) {
    Reflect.deleteMetadata(VERSION_METADATA, ConfiguredController);
  }

  if (path !== undefined) {
    Reflect.defineMetadata(CONTROLLER_WATERMARK, true, ConfiguredController);
    Reflect.defineMetadata(PATH_METADATA, path, ConfiguredController);
  }

  return ConfiguredController;
}
