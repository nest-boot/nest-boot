import type { Abstract, Type } from "@nestjs/common";

/**
 * Applies class decorators to a fresh subclass before Nest scans its routes.
 * @template T - Controller instance type.
 * @param baseController - Base class providing the route handlers.
 * @param decorators - Class decorators in application order.
 * @param name - Name for the generated subclass.
 * @returns The decorated controller class.
 * @throws {TypeError} When a decorator returns a replacement controller class.
 */
export function createDynamicController<T extends object>(
  baseController: Abstract<T>,
  decorators: readonly ClassDecorator[] = [],
  name = baseController.name,
): Type<T> {
  const Base = baseController as Type<object>;
  const DynamicController = class extends Base {} as Type<T>;
  Object.defineProperty(DynamicController, "name", { value: name });
  for (const decorator of decorators) {
    const result = decorator(DynamicController);
    if (result !== undefined && result !== DynamicController) {
      throw new TypeError("Controller decorators cannot replace the class");
    }
  }

  return DynamicController;
}
