import {
  InputType as NestInputType,
  InterfaceType as NestInterfaceType,
  ObjectType as NestObjectType,
} from "@nestjs/graphql";

import { fieldHostClasses } from "../constants/type.constants.js";
import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import type { BridgeKind } from "../types/bridge-kind.type.js";
import { getExplicitClassType } from "./get-explicit-class-type.util.js";
import { hasCompatibleBridge } from "./has-compatible-bridge.util.js";
import { isCompatibleExplicitClassType } from "./is-compatible-explicit-class-type.util.js";
import { markBridged } from "./mark-bridged.util.js";

let bridgeSequence = 0;

/**
 * Registers unannotated intermediate ancestor classes (such as entity or DTO
 * mixins) as abstract GraphQL types so `@nestjs/graphql` preserves field and
 * interface inheritance across the prototype chain without crossing into
 * incompatible GraphQL type categories or re-registering explicit types.
 * @param target - Concrete or abstract GraphQL type class constructor.
 * @param kind - GraphQL type category being bridged.
 */
export function bridgeIntermediateAncestors(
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
