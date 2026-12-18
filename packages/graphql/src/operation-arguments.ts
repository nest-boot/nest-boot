import {
  type FieldNode,
  getArgumentValues,
  type GraphQLField,
  type GraphQLResolveInfo,
} from "graphql";

import { cloneFieldArguments } from "#engine/graphql/schema-builder/helpers/clone-graphql-value.helper.js";
import { SUBSCRIPTION_EXECUTIONS } from "#engine/graphql/subscription-execution-hooks.js";

import {
  PREPARED_ARGS_EXTENSION,
  PREPARED_FIELD_ARGS,
} from "./graphql.constants.js";
import type { FieldArgsTransform } from "./types/field-args-transform.type.js";

type Args = Record<string, unknown>;
type Field = GraphQLField<unknown, unknown>;
type Prepare = (
  args: Args,
  info: Parameters<FieldArgsTransform>[1],
) => Promise<Args>;
interface Selection {
  nodes: readonly FieldNode[];
  field: Field;
  prepare: Prepare;
  args?: Args;
}

/**
 * Tracks transforms by original selection and concrete field for one operation.
 * @internal
 */
export class OperationArguments {
  private readonly selections = new Map<FieldNode, Map<Field, Selection>>();

  /** @returns Whether any selected field needs argument preparation. */
  get required() {
    return this.selections.size > 0;
  }

  /**
   * Registers a transform on the initial estimate and reads its result on later passes.
   * @param field - Concrete field selected for this branch.
   * @param nodes - Selections merged under one response key.
   * @param variables - Coerced variables for this execution.
   * @returns Arguments for pricing the field.
   */
  get(field: Field, nodes: readonly FieldNode[], variables: Args): Args {
    const node = nodes[0];
    const prepare = field.extensions[PREPARED_ARGS_EXTENSION] as
      | Prepare
      | undefined;
    if (prepare) {
      let fields = this.selections.get(node);
      if (!fields) {
        fields = new Map();
        this.selections.set(node, fields);
      }
      const entry = fields.get(field);
      if (!entry) {
        fields.set(field, { nodes, field, prepare });
      } else if (entry.args) {
        return entry.args;
      }
    }
    return getArgumentValues(field, node, variables);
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
    const entries = [...this.selections.values()].flatMap((fields) => [
      ...fields.values(),
    ]);
    const values = await Promise.all(
      entries.map(({ nodes, field, prepare }) => {
        const args = getArgumentValues(field, nodes[0], variableValues);
        return prepare(args, { fieldNodes: nodes, variableValues });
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
   * Binds a private copy for the resolver and keeps the pricing snapshot intact.
   * @param info - Concrete invocation.
   * @param args - Original GraphQL arguments.
   * @returns Effective arguments for cost settlement.
   */
  bind(info: GraphQLResolveInfo, args: Args): Args {
    const field = info.parentType.getFields()[info.fieldName];
    const prepared = this.selections.get(info.fieldNodes[0])?.get(field)?.args;
    if (!prepared) {
      return args;
    }
    PREPARED_FIELD_ARGS.set(info, cloneFieldArguments(prepared, field.args));
    return prepared;
  }
}
