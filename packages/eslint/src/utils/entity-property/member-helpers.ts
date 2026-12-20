import type { TSESTree } from "@typescript-eslint/utils";

import { resolveColumnTypeSpec } from "./column-type-validators.js";
import { parsePropertyDecorator } from "./decorator-helpers.js";
import {
  type CallDecorator,
  type EntityPropertyContext,
  isCallDecorator,
  PROPERTY_LIKE_DECORATORS,
  RELATION_DECORATORS,
} from "./shared.js";

/** Categorized decorators found on a single entity property definition. */
export interface InspectedMemberDecorators {
  hasRelationDecorator: boolean;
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
  let hasRelationDecorator = false;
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
    if (RELATION_DECORATORS.has(name)) {
      hasRelationDecorator = true;
      break;
    }
    if (name === "SearchableProperty") {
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

  let hasEncryptedType = false;
  if (propertyDecorator && !enumDecorator && !hasRelationDecorator) {
    const { type, typeNode } = parsePropertyDecorator(ctx, propertyDecorator);
    hasEncryptedType =
      resolveColumnTypeSpec(ctx, type, typeNode).canonical === "EncryptedType";
  }

  return {
    hasEncryptedType,
    hasRelationDecorator,
    searchableDecorator,
    encryptedDecorator,
    enumDecorator,
    propertyDecorator,
    currentDecoratorName,
  };
}
