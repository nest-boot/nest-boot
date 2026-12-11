import { type Abstract, applyDecorators, type Type } from "@nestjs/common";

/**
 * Applies class decorators to a fresh subclass before Nest scans its routes.
 * @template T - Controller instance type.
 * @param baseController - Base class providing the route handlers.
 * @param decorators - Class decorators in application order.
 * @param name - Name for the generated subclass.
 * @returns The decorated controller class.
 * @throws {TypeError} When a replacement does not inherit from the generated controller.
 */
export function createDynamicController<T extends object>(
  baseController: Abstract<T>,
  decorators: readonly ClassDecorator[] = [],
  name = baseController.name,
): Type<T> {
  const Base = baseController as Type<object>;
  const DynamicController = class extends Base {} as Type<T>;
  Object.defineProperty(DynamicController, "name", { value: name });
  const decorated =
    applyDecorators(...decorators)(DynamicController) ?? DynamicController;
  if (
    decorated !== DynamicController &&
    !(decorated.prototype instanceof DynamicController)
  ) {
    throw new TypeError(
      "A replacement controller must extend the decorated controller",
    );
  }
  return decorated;
}
