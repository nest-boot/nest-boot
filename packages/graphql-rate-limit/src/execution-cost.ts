import type { ActualCostEstimatorArgs } from "@nest-boot/graphql";
import {
  getNamedType,
  type GraphQLResolveInfo,
  isCompositeType,
  OperationTypeNode,
} from "graphql";

import { estimateFieldCost } from "./utils/estimate-field-cost.util.js";

type Path = GraphQLResolveInfo["path"];

interface PendingField {
  input: ActualCostEstimatorArgs;
  parent?: ActualCostEstimatorArgs;
  rootMutation: boolean;
}

/** Tracks one operation or event. Only composite fields need to wait for children. */
export class ExecutionCost {
  private readonly parents = new WeakMap<Path, ActualCostEstimatorArgs>();
  private readonly pending: PendingField[] = [];
  private total = 0;

  constructor(private readonly defaultComplexity: number) {}

  /**
   * @param info - Resolver invocation with its unique response path.
   * @param result - Resolver output before GraphQL projection.
   * @param args - Effective arguments before resolver-local changes.
   */
  complete(
    info: GraphQLResolveInfo,
    result: unknown,
    args: Record<string, unknown>,
  ) {
    const { path, parentType: type, fieldName } = info;
    // List indices identify items, but only fields have estimators.
    let previous = path.prev;
    while (typeof previous?.key === "number") {
      previous = previous.prev;
    }
    const parent = previous && this.parents.get(previous);
    const field = type.getFields()[fieldName];
    const input = {
      type,
      field,
      args,
      parentArgs: parent?.args ?? {},
      // Only an explicit actual estimator needs the resolver output at settlement.
      result:
        typeof field.extensions.complexity === "object" ? result : undefined,
      childComplexity: 0,
    };
    const rootMutation =
      !path.prev && info.operation.operation === OperationTypeNode.MUTATION;
    if (isCompositeType(getNamedType(info.returnType))) {
      this.parents.set(path, input);
      this.pending.push({ input, parent, rootMutation });
    } else {
      this.add(input, parent, rootMutation);
    }
  }

  /** @returns The cost of all roots, folding children into their parents exactly once. */
  finish(): number {
    // GraphQL resolves each parent before it starts any of its children.
    for (const { input, parent, rootMutation } of this.pending.reverse()) {
      this.add(input, parent, rootMutation);
    }
    return this.total;
  }

  private add(
    input: ActualCostEstimatorArgs,
    parent: ActualCostEstimatorArgs | undefined,
    rootMutation: boolean,
  ) {
    const cost = estimateFieldCost(input, rootMutation, this.defaultComplexity);
    if (parent) {
      parent.childComplexity += cost;
    } else {
      this.total += cost;
    }
  }
}
