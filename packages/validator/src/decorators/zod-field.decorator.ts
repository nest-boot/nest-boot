import { registerZodField } from "../schema/utils/register-zod-field.util.js";
import type { ZodFieldDefinition } from "../types/zod-field-definition.type.js";

/**
 * Associates a Zod schema with a class property.
 * @example
 * ```ts
 * class UserDto {
 *   @ZodField(z.email())
 *   email!: string;
 *
 *   @ZodField((z) => z.string().min(8))
 *   password!: string;
 * }
 * ```
 * @param definition - A schema or lazy factory that receives the Zod namespace
 * @returns A property decorator
 */
export function ZodField(definition: ZodFieldDefinition): PropertyDecorator {
  return (target, propertyKey) => {
    if (typeof propertyKey !== "string") {
      throw new TypeError("ZodField does not support symbol properties");
    }

    if (propertyKey === "__proto__") {
      throw new TypeError("ZodField does not support the __proto__ property");
    }

    registerZodField(target, propertyKey, definition);
  };
}
