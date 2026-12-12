import { GraphQLString } from "graphql";

import { withFieldArgsTransform } from "../index.js";

it("allows returning the original arguments or a copy and rejects in-place writes", () => {
  withFieldArgsTransform({ type: GraphQLString }, (args) => {
    if (args.first == null) {
      return args;
    }
    // @ts-expect-error A changed argument must be returned in a new object.
    args.first = 10;
    return { ...args, first: 10 };
  });
});
