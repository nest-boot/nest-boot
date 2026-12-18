import {
  type FieldNode,
  getArgumentValues,
  type GraphQLCompositeType,
  type GraphQLField,
  type GraphQLResolveInfo,
  type GraphQLSchema,
  isInterfaceType,
  type NameNode,
} from "graphql";

import { SUBSCRIPTION_EXECUTIONS } from "#engine/graphql/subscription-execution-hooks.js";

import {
  PREPARED_ARGS_EXTENSION,
  PREPARED_FIELD_ARGS,
} from "./graphql.constants.js";
import type { FieldArgsTransform } from "./types/field-args-transform.type.js";

type Args = Record<string, unknown>;
type Field = GraphQLField<unknown, unknown>;
interface Selection {
  args: Args;
  node: FieldNode;
  field: Field;
  type: GraphQLCompositeType;
}
type Prepare = (
  args: Args,
  info: Parameters<FieldArgsTransform>[1],
) => Promise<Args>;
interface Variant {
  node: FieldNode;
  field: Field;
  prepare?: Prepare;
  args?: Args;
}

/**
 * Collects transforms during the initial operation traversal. A merged mutation
 * preserves the original name node, shared fragments reuse it, and aliases differ.
 * @internal
 */
export class OperationArguments {
  private readonly selections = new Map<NameNode, Variant[]>();

  constructor(private readonly schema: GraphQLSchema) {}

  /** @returns Whether any selected field needs argument preparation. */
  get required() {
    return this.selections.size > 0;
  }

  /**
   * Records selected fields on the first pass. Subsequent passes see the prepared
   * arguments for each possible concrete implementation of an interface.
   * @param selection - Field visited after evaluating directives and variables.
   * @returns The applicable variants, or the original selection if unchanged.
   */
  variants<T extends Selection>(selection: T): T[] {
    const { node, type, field } = selection;
    const entries = this.selections.get(node.name);
    if (entries) {
      // During the initial traversal a reused fragment has no results yet.
      if (!entries[0].args) {
        return [selection];
      }
      return entries.map(({ field, args }) => ({ ...selection, field, args }));
    }
    if (isInterfaceType(type) || field.extensions[PREPARED_ARGS_EXTENSION]) {
      const fields = isInterfaceType(type)
        ? this.schema
            .getPossibleTypes(type)
            .map((object) => object.getFields()[node.name.value])
            .filter(Boolean)
        : [field];
      const variants = fields.map((concrete) => ({
        node,
        field: concrete,
        prepare: concrete.extensions[PREPARED_ARGS_EXTENSION] as
          | Prepare
          | undefined,
      }));
      if (variants.some((variant) => variant.prepare)) {
        this.selections.set(node.name, variants);
      }
    }
    return [selection];
  }

  /**
   * Prepares a fresh snapshot for the request or event. A failed transform must
   * never publish a partial result or overwrite a later event's arguments.
   * @param context - Apollo context for cancellation.
   * @param variableValues - Coerced variables including defaults.
   * @returns False if the stream closed during preparation.
   */
  async prepare(
    context: object,
    variableValues: GraphQLResolveInfo["variableValues"],
  ) {
    const entries = [...this.selections.values()].flat();
    const values = await Promise.all(
      entries.map(async ({ node, field, prepare }) => {
        const args = getArgumentValues(field, node, variableValues);
        return prepare
          ? await prepare(args, { fieldNodes: [node], variableValues })
          : args;
      }),
    );
    if (SUBSCRIPTION_EXECUTIONS.get(context)?.cancelled) {
      return false;
    }
    entries.forEach((entry, index) => {
      entry.args = values[index];
    });
    return true;
  }

  /**
   * Shares the same values between field hooks and the resolver.
   * @param info - Concrete invocation.
   * @param args - Original GraphQL arguments.
   * @returns Effective arguments for this invocation.
   */
  bind(info: GraphQLResolveInfo, args: Args): Args {
    const prepared = this.selections
      .get(info.fieldNodes[0].name)
      ?.find(
        ({ field }) => field === info.parentType.getFields()[info.fieldName],
      )?.args;
    if (!prepared) {
      return args;
    }
    PREPARED_FIELD_ARGS.set(info, prepared);
    return prepared;
  }
}
