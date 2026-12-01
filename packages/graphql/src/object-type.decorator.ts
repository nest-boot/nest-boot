import type { Type } from "@nestjs/common";
import {
  ObjectType as NestObjectType,
  type ObjectTypeOptions,
  TypeMetadataStorage,
} from "@nestjs/graphql";

type AbstractClassConstructor = abstract new (...args: never[]) => unknown;

let bridgeSequence = 0;

const fieldHostClasses = new WeakSet<AbstractClassConstructor>();

/**
 * Records a class constructor that has at least one `@Field()` decorator so
 * `@ObjectType()` can bridge inheritance through intermediate mixins.
 * @param target - Class constructor decorated with `@Field()`.
 */
export function recordFieldHostClass(target: AbstractClassConstructor): void {
  fieldHostClasses.add(target);
}

/**
 * Checks whether a class constructor carries GraphQL object, interface, or
 * field metadata.
 * @param target - Ancestor class constructor to inspect.
 * @returns `true` if `target` contributes GraphQL type or field metadata.
 */
function hasGraphQLTypeOrFieldMetadata(
  target: AbstractClassConstructor,
): boolean {
  return Boolean(
    TypeMetadataStorage.getObjectTypeMetadataByTarget(
      target as Type<unknown>,
    ) ??
    TypeMetadataStorage.getInterfaceMetadataByTarget(target) ??
    fieldHostClasses.has(target),
  );
}

/**
 * Registers unregistered intermediate ancestor classes (such as entity mixins)
 * as abstract GraphQL object types so `@nestjs/graphql` preserves field and
 * interface inheritance across the prototype chain.
 * @param target - Concrete or abstract `@ObjectType()` class constructor.
 */
function bridgeIntermediateAncestors(target: AbstractClassConstructor): void {
  const ancestors: AbstractClassConstructor[] = [];
  let current: unknown = Object.getPrototypeOf(target);

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype
  ) {
    ancestors.push(current as AbstractClassConstructor);
    current = Object.getPrototypeOf(current);
  }

  let highestGraphQLAncestorIndex = -1;
  for (let i = ancestors.length - 1; i >= 0; i--) {
    if (hasGraphQLTypeOrFieldMetadata(ancestors[i])) {
      highestGraphQLAncestorIndex = i;
      break;
    }
  }

  if (highestGraphQLAncestorIndex === -1) {
    return;
  }

  // Register top-down so each abstract bridge sees its parent metadata.
  for (let i = highestGraphQLAncestorIndex; i >= 0; i--) {
    const ancestor = ancestors[i];
    if (
      TypeMetadataStorage.getObjectTypeMetadataByTarget(
        ancestor as Type<unknown>,
      ) ||
      TypeMetadataStorage.getInterfaceMetadataByTarget(ancestor)
    ) {
      continue;
    }
    const bridgeName = `__AbstractObjectTypeBridge_${String(++bridgeSequence)}`;
    NestObjectType(bridgeName, { isAbstract: true })(ancestor);
  }
}

/**
 * Marks a class as a GraphQL object type and bridges inheritance across
 * intermediate classes (such as entity mixins) that are not decorated with
 * `@ObjectType({ isAbstract: true })`.
 * @param options - Optional GraphQL object type options.
 * @returns A class decorator registering the GraphQL object type.
 */
export function ObjectType(options?: ObjectTypeOptions): ClassDecorator;
/**
 * Marks a class as a named GraphQL object type and bridges inheritance across
 * intermediate mixin classes.
 * @param name - Explicit GraphQL schema type name.
 * @param options - Optional GraphQL object type options.
 * @returns A class decorator registering the GraphQL object type.
 */
export function ObjectType(
  name: string,
  options?: ObjectTypeOptions,
): ClassDecorator;
/**
 * Marks a class as a GraphQL object type and bridges inheritance across
 * intermediate mixin classes.
 * @param nameOrOptions - Optional schema type name or options object.
 * @param objectTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL object type.
 */
export function ObjectType(
  nameOrOptions?: string | ObjectTypeOptions,
  objectTypeOptions?: ObjectTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestObjectType(nameOrOptions, objectTypeOptions)
      : nameOrOptions === undefined
        ? NestObjectType()
        : NestObjectType(nameOrOptions);

  return (target) => {
    bridgeIntermediateAncestors(target as unknown as AbstractClassConstructor);
    nestDecorator(target);
  };
}
