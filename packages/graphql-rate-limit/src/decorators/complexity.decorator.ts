import { Directive } from "@nest-boot/graphql";

import type { ComplexityOptions } from "../interfaces/complexity-options.interface.js";

/**
 * Decorator that applies a `@complexity` directive to a GraphQL field or type.
 * @param options - Complexity configuration options
 * @returns A combined method, property, and class decorator
 */
export function Complexity(
  options: ComplexityOptions,
): MethodDecorator & PropertyDecorator & ClassDecorator {
  return Directive(
    `@complexity(value: ${String(options.value ?? 1)}, multipliers: ${JSON.stringify(
      options.multipliers ?? [],
    )})`,
  );
}
