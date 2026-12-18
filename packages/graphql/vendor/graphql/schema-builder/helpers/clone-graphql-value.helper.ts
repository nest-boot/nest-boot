import {
  GraphQLArgument,
  GraphQLFieldConfigArgumentMap,
  GraphQLInputField,
  GraphQLSchema,
  GraphQLType,
  isEnumType,
  isListType,
  isNonNullType,
  isInputObjectType,
  isInterfaceType,
  isObjectType,
} from "graphql";
import "reflect-metadata";
import { CLASS_TYPE_METADATA } from "../../graphql.constants.js";

/**
 * Copies mutable GraphQL values for a single resolver invocation.
 * Plain arrays, plain objects, instances
 * of the classes of the schema (e.g., of an `@InputType()` class, they keep
 * their prototype; their constructor is not run) and `Date`s are copied,
 * together with the ones they hold. Other class instances (e.g., the internal
 * value of a custom scalar) and primitives are returned as they are.
 */
export function cloneGraphQLValue<T>(value: T, type: GraphQLType): T {
  return cloneValue(value, type, new Map());
}

/** Give each resolver its own arguments while preserving object-valued enum identities. */
export function cloneFieldArguments(
  args: Record<string, unknown>,
  definitions: GraphQLFieldConfigArgumentMap,
) {
  const result = { ...args };
  const copies = new Map<unknown, unknown>();
  for (const name of Object.keys(args)) {
    const type = definitions[name]?.type;
    result[name] = cloneValue(args[name], type, copies);
  }
  return result;
}

function cloneValue<T>(
  value: T,
  type: GraphQLType | undefined,
  copies: Map<unknown, unknown>,
): T {
  const nullable = isNonNullType(type) ? type.ofType : type;
  // GraphQL serializes object-valued enum members by reference.
  if (isEnumType(nullable) || !isCopiedValue(value)) {
    return value;
  }
  if (copies.has(value)) {
    return copies.get(value) as T;
  }
  if (value instanceof Date) {
    const copy = new Date(value.getTime());
    copies.set(value, copy);
    return copy as T;
  }
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    copies.set(value, copy);
    const itemType = isListType(nullable) ? nullable.ofType : undefined;
    value.forEach((item) => copy.push(cloneValue(item, itemType, copies)));
    return copy as T;
  }
  const copy = Object.create(Object.getPrototypeOf(value));
  copies.set(value, copy);
  const fields = isInputObjectType(nullable) ? nullable.getFields() : undefined;
  for (const key of Object.keys(value)) {
    copy[key] = cloneValue(value[key], fields?.[key]?.type, copies);
  }
  return copy;
}

/**
 * graphql-js hands the default value of an argument or input field to every
 * operation that omits it by reference, so a resolver that changes such an
 * array or object in place (e.g., `input.tags.push(...)`) would change the
 * default of all later requests. Makes every default of the schema that
 * `cloneGraphQLValue()` copies a getter that returns a copy of it.
 */
export function isolateDefaultValues(schema: GraphQLSchema): GraphQLSchema {
  for (const directive of schema.getDirectives()) {
    directive.args.forEach(isolateDefaultValue);
  }
  for (const type of Object.values(schema.getTypeMap())) {
    if (isObjectType(type) || isInterfaceType(type)) {
      for (const field of Object.values(type.getFields())) {
        field.args.forEach(isolateDefaultValue);
      }
    } else if (isInputObjectType(type)) {
      Object.values(type.getFields()).forEach(isolateDefaultValue);
    }
  }
  return schema;
}

function isolateDefaultValue(element: GraphQLArgument | GraphQLInputField) {
  let defaultValue = element.defaultValue;
  if (isCopiedValue(defaultValue)) {
    Object.defineProperty(element, "defaultValue", {
      configurable: true,
      enumerable: true,
      get: () => cloneGraphQLValue(defaultValue, element.type),
      set: (value: unknown) => {
        defaultValue = value;
      },
    });
  }
}

function isCopiedValue(
  value: unknown,
): value is unknown[] | Record<string, unknown> | Date {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return (
    prototype === Array.prototype ||
    prototype === Object.prototype ||
    prototype === null ||
    prototype === Date.prototype ||
    isGraphQLTypeClass(prototype.constructor)
  );
}

/**
 * Whether the class (or a class it extends) is decorated with `@InputType()`,
 * `@ObjectType()`, `@InterfaceType()` or `@ArgsType()`.
 */
function isGraphQLTypeClass(classRef: unknown): boolean {
  return (
    typeof classRef === "function" &&
    Reflect.getMetadata(CLASS_TYPE_METADATA, classRef) !== undefined
  );
}
