import type {
  FieldNode,
  GraphQLField,
  GraphQLResolveInfo,
  VariableValues,
} from "graphql";
import { getArgumentValues } from "graphql";

import {
  PREPARED_ARGS_EXTENSION,
  PREPARED_FIELD_ARGS,
} from "./graphql.constants.js";
import { SUBSCRIPTION_EXECUTIONS } from "./subscription-execution-hooks.js";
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
  private readonly selections = new Map<string, Selection>();
  private readonly ids = new Map<Field | FieldNode, number>();

  // Two aliases can share their first node through a fragment but merge
  // different additional fields. Transforms see the entire ordered group.
  private selectionKey(field: Field, nodes: readonly FieldNode[]) {
    return [field, ...nodes]
      .map((item) => {
        const id = this.ids.get(item);
        if (id !== undefined) {
          return id;
        }
        const next = this.ids.size;
        this.ids.set(item, next);
        return next;
      })
      .join(",");
  }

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
  get(
    field: Field,
    nodes: readonly FieldNode[],
    variables: VariableValues,
  ): Args {
    const node = nodes[0];
    const prepare = field.extensions[PREPARED_ARGS_EXTENSION] as
      | Prepare
      | undefined;
    if (prepare) {
      const key = this.selectionKey(field, nodes);
      const entry = this.selections.get(key);
      if (!entry) {
        this.selections.set(key, { nodes, field, prepare });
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
  async prepare(context: object, variableValues: VariableValues) {
    const entries = [...this.selections.values()];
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
   * Shares the prepared snapshot with the resolver wrapper before it copies inputs.
   * @param info - Concrete invocation.
   * @param args - Original GraphQL arguments.
   * @returns Effective arguments for cost settlement.
   */
  bind(info: GraphQLResolveInfo, args: Args): Args {
    if (!this.required) {
      return args;
    }
    const field = info.parentType.getFields()[info.fieldName];
    if (!field?.extensions[PREPARED_ARGS_EXTENSION]) {
      return args;
    }
    const prepared = this.selections.get(
      this.selectionKey(field, info.fieldNodes),
    )?.args;
    if (!prepared) {
      return args;
    }
    PREPARED_FIELD_ARGS.set(info, prepared);
    return prepared;
  }
}
