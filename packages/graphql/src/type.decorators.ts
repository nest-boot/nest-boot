import type { Type } from "@nestjs/common";
import {
  ArgsType as NestArgsType,
  type ArgsTypeOptions,
  InputType as NestInputType,
  type InputTypeOptions,
  InterfaceType as NestInterfaceType,
  type InterfaceTypeOptions,
  ObjectType as NestObjectType,
  type ObjectTypeOptions,
  TypeMetadataStorage,
} from "@nestjs/graphql";

type AbstractClassConstructor = abstract new (...args: never[]) => unknown;
type BridgeKind = "object" | "input" | "interface" | "args";

const CLASS_TYPE_METADATA_KEY = "graphql:class_type";
const CLASS_TYPE_OBJECT = "objectType";
const CLASS_TYPE_INPUT = "inputType";
const CLASS_TYPE_INTERFACE = "interface";
const CLASS_TYPE_ARGS = "args";

let bridgeSequence = 0;

const fieldHostClasses = new WeakSet<AbstractClassConstructor>();
const bridgedKinds = new WeakMap<AbstractClassConstructor, Set<BridgeKind>>();

/**
 * Records a class constructor that has at least one `@Field()` decorator so
 * `@ObjectType()`, `@InputType()`, `@InterfaceType()`, and `@ArgsType()` can
 * bridge inheritance through unannotated intermediate mixins.
 * @param target - Class constructor decorated with `@Field()`.
 */
export function recordFieldHostClass(target: AbstractClassConstructor): void {
  fieldHostClasses.add(target);
}

/**
 * Returns the explicit GraphQL class type declared directly on `target`
 * (ignoring classes that were only registered synthetically as mixin bridges).
 * @param target - Class constructor to inspect.
 * @returns Explicit Nest GraphQL class type string, or `undefined` if unannotated.
 */
function getExplicitClassType(
  target: AbstractClassConstructor,
): string | undefined {
  if (bridgedKinds.has(target)) {
    return undefined;
  }
  const metadata: unknown = Reflect.getOwnMetadata(
    CLASS_TYPE_METADATA_KEY,
    target,
  );
  return typeof metadata === "string" ? metadata : undefined;
}

/**
 * Checks whether an explicit GraphQL class type is compatible with the
 * decorator kind being bridged.
 * @param explicitType - Explicit class type metadata on an ancestor.
 * @param kind - Target GraphQL type category.
 * @returns `true` if `kind` may inherit from `explicitType`.
 */
function isCompatibleExplicitClassType(
  explicitType: string,
  kind: Exclude<BridgeKind, "args">,
): boolean {
  if (kind === "input") {
    return explicitType === CLASS_TYPE_INPUT;
  }
  if (kind === "interface") {
    return explicitType === CLASS_TYPE_INTERFACE;
  }
  return (
    explicitType === CLASS_TYPE_OBJECT || explicitType === CLASS_TYPE_INTERFACE
  );
}

/**
 * Checks whether an unannotated ancestor has already been synthetically bridged
 * in a way that satisfies `kind`.
 * @param target - Unannotated ancestor class constructor.
 * @param kind - Target GraphQL type category.
 * @returns `true` if `target` already has a compatible synthetic bridge.
 */
function hasCompatibleBridge(
  target: AbstractClassConstructor,
  kind: Exclude<BridgeKind, "args">,
): boolean {
  const kinds = bridgedKinds.get(target);
  if (!kinds) {
    return false;
  }
  if (kind === "object") {
    return kinds.has("object") || kinds.has("interface");
  }
  return kinds.has(kind);
}

/**
 * Records that `target` was synthetically bridged for `kind`.
 * @param target - Unannotated ancestor class constructor.
 * @param kind - GraphQL type category registered on `target`.
 */
function markBridged(target: AbstractClassConstructor, kind: BridgeKind): void {
  let kinds = bridgedKinds.get(target);
  if (!kinds) {
    kinds = new Set();
    bridgedKinds.set(target, kinds);
  }
  kinds.add(kind);
}

/**
 * Registers unannotated intermediate ancestor classes (such as entity or DTO
 * mixins) as abstract GraphQL types so `@nestjs/graphql` preserves field and
 * interface inheritance across the prototype chain without crossing into
 * incompatible GraphQL type categories or re-registering explicit types.
 * @param target - Concrete or abstract GraphQL type class constructor.
 * @param kind - GraphQL type category being bridged.
 */
function bridgeIntermediateAncestors(
  target: AbstractClassConstructor,
  kind: Exclude<BridgeKind, "args">,
): void {
  const ancestors: AbstractClassConstructor[] = [];
  let current: unknown = Object.getPrototypeOf(target);

  while (
    typeof current === "function" &&
    current !== Function.prototype &&
    current !== Object.prototype
  ) {
    const ancestor = current as AbstractClassConstructor;
    const explicitType = getExplicitClassType(ancestor);
    if (explicitType && !isCompatibleExplicitClassType(explicitType, kind)) {
      break;
    }
    ancestors.push(ancestor);
    current = Object.getPrototypeOf(current);
  }

  let highestGraphQLAncestorIndex = -1;
  for (let i = ancestors.length - 1; i >= 0; i--) {
    const ancestor = ancestors[i];
    const explicitType = getExplicitClassType(ancestor);
    if (
      explicitType ||
      fieldHostClasses.has(ancestor) ||
      hasCompatibleBridge(ancestor, kind)
    ) {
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
    if (getExplicitClassType(ancestor) || hasCompatibleBridge(ancestor, kind)) {
      continue;
    }
    const bridgeName = `__AbstractTypeBridge_${String(++bridgeSequence)}`;
    markBridged(ancestor, kind);
    if (kind === "input") {
      NestInputType(bridgeName, { isAbstract: true })(ancestor);
    } else if (kind === "interface") {
      NestInterfaceType(bridgeName, { isAbstract: true })(ancestor);
    } else {
      NestObjectType(bridgeName, { isAbstract: true })(ancestor);
    }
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
    bridgeIntermediateAncestors(
      target as unknown as AbstractClassConstructor,
      "object",
    );
    nestDecorator(target);
  };
}

/**
 * Marks a class as a GraphQL input type and bridges inheritance across
 * intermediate classes (such as DTO mixins) that are not decorated with
 * `@InputType({ isAbstract: true })`.
 * @param options - Optional GraphQL input type options.
 * @returns A class decorator registering the GraphQL input type.
 */
export function InputType(options?: InputTypeOptions): ClassDecorator;
/**
 * Marks a class as a named GraphQL input type and bridges inheritance across
 * intermediate mixin classes.
 * @param name - Explicit GraphQL schema type name.
 * @param options - Optional GraphQL input type options.
 * @returns A class decorator registering the GraphQL input type.
 */
export function InputType(
  name: string,
  options?: InputTypeOptions,
): ClassDecorator;
/**
 * Marks a class as a GraphQL input type and bridges inheritance across
 * intermediate mixin classes.
 * @param nameOrOptions - Optional schema type name or options object.
 * @param inputTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL input type.
 */
export function InputType(
  nameOrOptions?: string | InputTypeOptions,
  inputTypeOptions?: InputTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestInputType(nameOrOptions, inputTypeOptions)
      : nameOrOptions === undefined
        ? NestInputType()
        : NestInputType(nameOrOptions);

  return (target) => {
    bridgeIntermediateAncestors(
      target as unknown as AbstractClassConstructor,
      "input",
    );
    nestDecorator(target);
  };
}

/**
 * Marks a class as a GraphQL interface type and bridges inheritance across
 * intermediate classes (such as mixins) that are not decorated with
 * `@InterfaceType({ isAbstract: true })`.
 * @param options - Optional GraphQL interface type options.
 * @returns A class decorator registering the GraphQL interface type.
 */
export function InterfaceType(options?: InterfaceTypeOptions): ClassDecorator;
/**
 * Marks a class as a named GraphQL interface type and bridges inheritance
 * across intermediate mixin classes.
 * @param name - Explicit GraphQL schema type name.
 * @param options - Optional GraphQL interface type options.
 * @returns A class decorator registering the GraphQL interface type.
 */
export function InterfaceType(
  name: string,
  options?: InterfaceTypeOptions,
): ClassDecorator;
/**
 * Marks a class as a GraphQL interface type and bridges inheritance across
 * intermediate mixin classes.
 * @param nameOrOptions - Optional schema type name or options object.
 * @param interfaceTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL interface type.
 */
export function InterfaceType(
  nameOrOptions?: string | InterfaceTypeOptions,
  interfaceTypeOptions?: InterfaceTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestInterfaceType(nameOrOptions, interfaceTypeOptions)
      : nameOrOptions === undefined
        ? NestInterfaceType()
        : NestInterfaceType(nameOrOptions);

  return (target) => {
    bridgeIntermediateAncestors(
      target as unknown as AbstractClassConstructor,
      "interface",
    );
    nestDecorator(target);
  };
}

/**
 * Marks a class as a GraphQL args type and registers any unannotated ancestor
 * classes carrying `@Field()` metadata (such as field-only mixins) as
 * `@ArgsType()` so `@nestjs/graphql` collects their fields.
 * @param options - Optional GraphQL args type options.
 * @returns A class decorator registering the GraphQL args type.
 */
export function ArgsType(options?: ArgsTypeOptions): ClassDecorator;
/**
 * Marks a class as a named GraphQL args type and registers any unannotated
 * ancestor classes carrying `@Field()` metadata as `@ArgsType()`.
 * @param name - Explicit metadata type name.
 * @param options - Optional GraphQL args type options.
 * @returns A class decorator registering the GraphQL args type.
 */
export function ArgsType(
  name: string,
  options?: ArgsTypeOptions,
): ClassDecorator;
/**
 * Marks a class as a GraphQL args type and registers any unannotated ancestor
 * classes carrying `@Field()` metadata as `@ArgsType()`.
 * @param nameOrOptions - Optional metadata type name or options object.
 * @param argsTypeOptions - Optional options object when `name` is provided.
 * @returns A class decorator registering the GraphQL args type.
 */
export function ArgsType(
  nameOrOptions?: string | ArgsTypeOptions,
  argsTypeOptions?: ArgsTypeOptions,
): ClassDecorator {
  const nestDecorator: ClassDecorator =
    typeof nameOrOptions === "string"
      ? NestArgsType(nameOrOptions, argsTypeOptions)
      : nameOrOptions === undefined
        ? NestArgsType()
        : NestArgsType(nameOrOptions);

  return (target) => {
    let current: unknown = Object.getPrototypeOf(target);
    while (
      typeof current === "function" &&
      current !== Function.prototype &&
      current !== Object.prototype
    ) {
      const ancestor = current as AbstractClassConstructor;
      const explicitType = getExplicitClassType(ancestor);
      if (explicitType && explicitType !== CLASS_TYPE_ARGS) {
        break;
      }
      if (
        !explicitType &&
        fieldHostClasses.has(ancestor) &&
        !bridgedKinds.get(ancestor)?.has("args") &&
        !TypeMetadataStorage.getArgumentsMetadataByTarget(
          ancestor as Type<unknown>,
        )
      ) {
        markBridged(ancestor, "args");
        NestArgsType()(ancestor);
      }
      current = Object.getPrototypeOf(current);
    }

    nestDecorator(target);
  };
}
