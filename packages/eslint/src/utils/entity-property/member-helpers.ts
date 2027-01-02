import type { TSESTree } from "@typescript-eslint/utils";

import { resolveColumnTypeSpec } from "./column-type-validators.js";
import { parsePropertyDecorator } from "./decorator-helpers.js";
import {
  type CallDecorator,
  type EntityPropertyContext,
  isCallDecorator,
  PASS_THROUGH_SCALAR_DECORATORS,
  PROPERTY_LIKE_DECORATORS,
  TO_MANY_RELATION_DECORATORS,
  TO_ONE_RELATION_DECORATORS,
} from "./shared.js";

/** Categorized decorators found on a single entity property definition. */
export interface InspectedMemberDecorators {
  hasRelationDecorator: boolean;
  hasToManyRelationDecorator: boolean;
  hasPassThroughScalarDecorator: boolean;
  hasMappingDecorator: boolean;
  toOneDecorator?: CallDecorator;
  toOneDecoratorName: string | null;
  embeddedDecorator?: CallDecorator;
  searchableDecorator?: CallDecorator;
  encryptedDecorator?: CallDecorator;
  enumDecorator?: CallDecorator;
  propertyDecorator?: CallDecorator;
  currentDecoratorName: string | null;
  hasEncryptedType: boolean;
}

/**
 * Classifies ORM decorators attached to a class property declaration.
 * @param ctx - Entity property context.
 * @param member - Class property AST node.
 * @returns Categorized decorators and active `@Property`/`@PrimaryKey` name.
 */
export function inspectMemberDecorators(
  ctx: EntityPropertyContext,
  member: TSESTree.PropertyDefinition,
): InspectedMemberDecorators {
  let hasToManyRelationDecorator = false;
  let hasPassThroughScalarDecorator = false;
  let toOneDecorator: CallDecorator | undefined;
  let toOneDecoratorName: string | null = null;
  let embeddedDecorator: CallDecorator | undefined;
  let searchableDecorator: CallDecorator | undefined;
  let encryptedDecorator: CallDecorator | undefined;
  let enumDecorator: CallDecorator | undefined;
  let propertyDecorator: CallDecorator | undefined;
  let currentDecoratorName: string | null = null;

  for (const decorator of member.decorators) {
    if (!isCallDecorator(decorator)) {
      continue;
    }
    const name = ctx.decoratorName(decorator.expression.callee);
    if (!name) {
      continue;
    }
    if (TO_MANY_RELATION_DECORATORS.has(name)) {
      hasToManyRelationDecorator = true;
      break;
    }
    if (PASS_THROUGH_SCALAR_DECORATORS.has(name)) {
      hasPassThroughScalarDecorator = true;
      break;
    }
    if (!toOneDecorator && TO_ONE_RELATION_DECORATORS.has(name)) {
      toOneDecorator = decorator;
      toOneDecoratorName = name;
    } else if (name === "Embedded") {
      embeddedDecorator ??= decorator;
    } else if (name === "SearchableProperty") {
      searchableDecorator ??= decorator;
    } else if (name === "EncryptedProperty") {
      encryptedDecorator ??= decorator;
    } else if (name === "Enum") {
      enumDecorator ??= decorator;
    } else if (!propertyDecorator && PROPERTY_LIKE_DECORATORS.has(name)) {
      propertyDecorator = decorator;
      currentDecoratorName = name;
    }
  }

  const hasRelationDecorator =
    hasToManyRelationDecorator || Boolean(toOneDecorator);
  const hasMappingDecorator =
    hasRelationDecorator ||
    hasPassThroughScalarDecorator ||
    Boolean(
      embeddedDecorator ??
      searchableDecorator ??
      encryptedDecorator ??
      enumDecorator ??
      propertyDecorator,
    );

  let hasEncryptedType = false;
  if (
    propertyDecorator &&
    !enumDecorator &&
    !embeddedDecorator &&
    !hasRelationDecorator &&
    !hasPassThroughScalarDecorator
  ) {
    const { type, typeNode } = parsePropertyDecorator(ctx, propertyDecorator);
    hasEncryptedType =
      resolveColumnTypeSpec(ctx, type, typeNode).canonical === "EncryptedType";
  }

  return {
    hasEncryptedType,
    hasRelationDecorator,
    hasToManyRelationDecorator,
    hasPassThroughScalarDecorator,
    hasMappingDecorator,
    toOneDecorator,
    toOneDecoratorName,
    embeddedDecorator,
    searchableDecorator,
    encryptedDecorator,
    enumDecorator,
    propertyDecorator,
    currentDecoratorName,
  };
}
