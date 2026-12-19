import {
  type ExecutionArgs,
  getOperationAST,
  getVariableValues,
  type GraphQLSchema,
  isObjectType,
  type VariableValues,
} from "graphql";

import { EXECUTIONS } from "../execution-hooks.js";
import { PREPARED_ARGS_EXTENSION } from "../graphql.constants.js";
import { OperationArguments } from "../operation-arguments.js";
import type { GraphQLContext } from "../types/graphql-context.type.js";
import type { GraphQLPlugin } from "../types/graphql-plugin.type.js";

/**
 * Prepare selected fields after application plugins have accepted the operation.
 * @param schema - Final schema with any application transforms.
 * @returns The last plugin before Yoga executes the operation.
 */
export function argumentPreparationPlugin(
  schema: GraphQLSchema,
): GraphQLPlugin {
  const hasTransforms = Object.values(schema.getTypeMap()).some(
    (type) =>
      isObjectType(type) &&
      Object.values(type.getFields()).some(
        (field) => field.extensions[PREPARED_ARGS_EXTENSION],
      ),
  );

  const plan = (
    { schema, document, operationName, variableValues: input }: ExecutionArgs,
    context: GraphQLContext,
    subscription: boolean,
  ) => {
    const execution = EXECUTIONS.get(context) ?? {};
    const { hooks } = execution;
    if (!hasTransforms && !hooks?.estimateField) {
      return;
    }
    const operation = getOperationAST(document, operationName);
    if (!operation) {
      return;
    }
    const { variableValues, errors } = getVariableValues(
      schema,
      operation.variableDefinitions ?? [],
      input ?? {},
      { maxErrors: 50 },
    );
    // Let Yoga report invalid variables through its usual execution path.
    if (errors) {
      return;
    }
    const fields = new OperationArguments();
    const analyze = (variables: VariableValues) =>
      fields.analyze(
        schema,
        document,
        operation,
        variables,
        hooks?.estimateField,
      );
    const base = analyze(variableValues);
    hooks?.onPlan?.(base);
    if (!fields.required && !hooks?.estimateField) {
      return;
    }
    execution.fields = fields;
    EXECUTIONS.set(context, execution);

    const prepare = async (variables: VariableValues) => {
      const { signal } = context.request;
      signal.throwIfAborted();
      if (fields.required) {
        if (!(await fields.prepare(context, variables))) {
          return;
        }
        signal.throwIfAborted();
      }
      await hooks?.onPrepared?.(fields.required ? analyze(variables) : base);
    };
    if (subscription) {
      execution.prepareEvent = prepare;
    } else {
      return prepare(variableValues);
    }
  };
  return {
    onExecute: ({ args, context }) => plan(args, context, false),
    onSubscribe: ({ args, context }) => plan(args, context, true),
  };
}
