import {
  type ComplexityEstimator,
  Field,
  Int,
  ObjectType,
} from "@nest-boot/graphql";

import { CountPrecision } from "../enums/count-precision.enum.js";
import { COUNT_COMPLEXITY_EXTENSION } from "../graphql-connection.constants.js";
import { createCountComplexity } from "../utils/create-count-complexity.util.js";

const countComplexity = createCountComplexity();

/** A bounded count of the records matching a query. */
@ObjectType({
  description:
    "A bounded count of records matching a query, along with whether the count is exact or a lower bound.",
})
export class Count {
  /**
   * Prices a count from the filter scalar declared on the resolver.
   * @param context - The GraphQL field and its coerced count arguments.
   * @returns The base count cost and its filter cost.
   */
  static readonly complexity: ComplexityEstimator = (context) => {
    let filterType = context.field.args.find(
      ({ name }) => name === "filter",
    )?.type;
    while (filterType && "ofType" in filterType) {
      filterType = filterType.ofType;
    }
    const estimator = filterType?.extensions[COUNT_COMPLEXITY_EXTENSION];
    return typeof estimator === "function"
      ? (estimator as ComplexityEstimator)(context)
      : countComplexity(context);
  };

  @Field(() => Int, {
    complexity: 0,
    description: "Number of matching records counted up to the query bound.",
  })
  count!: number;

  @Field(() => CountPrecision, {
    complexity: 0,
    description:
      "Whether `count` is the exact total (`EXACT`) or a bounded lower limit (`AT_LEAST`).",
  })
  precision!: CountPrecision;
}
