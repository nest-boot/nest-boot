import {
  type DocumentNode,
  type FieldNode,
  getArgumentValues,
  getNamedType,
  type GraphQLCompositeType,
  GraphQLError,
  type GraphQLField,
  type GraphQLResolveInfo,
  type GraphQLSchema,
  isAbstractType,
  isCompositeType,
  Kind,
  type OperationDefinitionNode,
  OperationTypeNode,
  type VariableValues,
} from "graphql";
import {
  collectFields,
  collectSubfields,
  type FieldDetailsList,
} from "graphql/execution/collectFields.js";

import { EXECUTIONS } from "./execution-hooks.js";
import { PREPARED_ARGS_EXTENSION } from "./graphql.constants.js";
import type { ExecutionHooks } from "./interfaces/execution-hooks.interface.js";
import type { FieldArgsTransform } from "./types/field-args-transform.type.js";

const MAX_ANALYSIS_FIELDS = 10_000;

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
   * Collects transforms and optionally estimates a validated operation using the same response keys as GraphQL execution.
   * @param schema - Executable schema.
   * @param document - Document containing the operation and its named fragments.
   * @param operation - Operation selected by Yoga.
   * @param variables - Coerced variables including defaults.
   * @param estimateField - Optional cost estimator supplied by the rate limiter.
   * @returns Maximum cost across compatible concrete selections.
   * @throws {GraphQLError} If the traversal exceeds the work limit.
   */
  analyze(
    schema: GraphQLSchema,
    document: DocumentNode,
    operation: OperationDefinitionNode,
    variables: VariableValues,
    estimateField?: ExecutionHooks["estimateField"],
  ): number {
    const root = schema.getRootType(operation.operation);
    if (!root) {
      return 0;
    }
    const fragments = Object.fromEntries(
      document.definitions.flatMap((definition) =>
        definition.kind === Kind.FRAGMENT_DEFINITION
          ? [[definition.name.value, { definition }] as const]
          : [],
      ),
    );
    // Scope memoization to this pass. Prepared arguments and subscription events
    // can change costs even when the document and field nodes are identical.
    const costs = new Map<string, number>();
    let remaining = MAX_ANALYSIS_FIELDS;

    /**
     * Sums fields that execute together, including all fragments for this type.
     * @param type - Parent type at this selection.
     * @param nodes - Merged parent fields, empty at the operation root.
     * @param parent - Enclosing field and its effective arguments.
     * @param selection - Concrete parent field and merged selection identity.
     * @returns Cost of this selection set.
     */
    const price = (
      type: GraphQLCompositeType,
      nodes: FieldDetailsList,
      parent: { field: Field; args: Args } | undefined,
      selection: string,
    ): number => {
      const key = type.name + ":" + selection;
      const cached = costs.get(key);
      if (cached !== undefined) {
        return cached;
      }
      let total = 0;
      if (isAbstractType(type)) {
        // A single object cannot combine expensive fields from different implementations.
        for (const concrete of schema.getPossibleTypes(type)) {
          total = Math.max(total, price(concrete, nodes, parent, selection));
        }
      } else {
        const { groupedFieldSet } = nodes.length
          ? collectSubfields(schema, fragments, variables, type, nodes, false)
          : collectFields(
              schema,
              fragments,
              variables,
              type,
              operation.selectionSet,
              false,
            );
        const rootMutation =
          !nodes.length && operation.operation === OperationTypeNode.MUTATION;
        for (const group of groupedFieldSet.values()) {
          remaining -= group.length;
          if (remaining < 0) {
            throw new GraphQLError(
              "Operation exceeds the field analysis limit.",
              {
                extensions: {
                  code: "TOO_MANY_REQUESTS",
                  http: { status: 429 },
                },
              },
            );
          }
          const field = schema.getField(type, group[0].node.name.value);
          if (!field) {
            continue;
          }
          const target = getNamedType(field.type);
          const composite = isCompositeType(target);
          if (
            !estimateField &&
            !composite &&
            !field.extensions[PREPARED_ARGS_EXTENSION]
          ) {
            continue;
          }
          const fieldNodes = group.map(({ node }) => node);
          let args: Args;
          try {
            args = this.get(field, fieldNodes, variables);
          } catch (error) {
            // Yoga reports argument coercion errors at the field's actual response path.
            if (error instanceof GraphQLError) {
              continue;
            }
            throw error;
          }
          const childCost = composite
            ? price(
                target,
                group,
                { field, args },
                this.selectionKey(field, fieldNodes),
              )
            : 0;
          total +=
            estimateField?.({ field, args, parent, childCost }, rootMutation) ??
            0;
        }
      }
      costs.set(key, total);
      return total;
    };
    return price(root, [], undefined, "");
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
    const prepare = field.extensions[PREPARED_ARGS_EXTENSION] as
      | Prepare
      | undefined;
    if (!prepare) {
      return getArgumentValues(field, nodes[0], variables);
    }
    const key = this.selectionKey(field, nodes);
    const entry = this.selections.get(key);
    if (entry?.args) {
      return entry.args;
    }
    const args = getArgumentValues(field, nodes[0], variables);
    if (!entry) {
      this.selections.set(key, { nodes, field, prepare });
    }
    return args;
  }

  /**
   * Prepares a fresh snapshot for the request or event. A failed transform must
   * never publish a partial result or overwrite a later event's arguments.
   * @param context - Yoga context for cancellation.
   * @param variableValues - Coerced variables including defaults.
   * @returns False if the stream closed during preparation.
   */
  async prepare(context: object, variableValues: VariableValues) {
    const entries = [...this.selections.values()];
    const pending = entries.map(async ({ nodes, field, prepare }) => {
      const args = getArgumentValues(field, nodes[0], variableValues);
      return await prepare(args, { fieldNodes: nodes, variableValues });
    });
    const values = await Promise.all(pending).catch(async (error: unknown) => {
      // Keep the first failure, but finish this batch before pulling another event.
      await Promise.allSettled(pending);
      throw error;
    });
    if (EXECUTIONS.get(context)?.closed) {
      return false;
    }
    entries.forEach((entry, index) => {
      entry.args = values[index];
    });
    return true;
  }

  /**
   * @param info Concrete field invocation.
   * @returns The prepared snapshot for this field, if one was registered.
   */
  getPrepared(info: GraphQLResolveInfo): Args | undefined {
    if (!this.required) {
      return;
    }
    const field = info.parentType.getFields()[info.fieldName];
    if (field?.extensions[PREPARED_ARGS_EXTENSION]) {
      return this.selections.get(this.selectionKey(field, info.fieldNodes))
        ?.args;
    }
  }
}
