import { GraphQLList, GraphQLString } from "graphql";

import { validateListSize } from "./validate-list-size.util.js";

it.each([
  [GraphQLString, { assumedSize: 2 }, /listSize.*String/],
  [new GraphQLList(GraphQLString), { sizedFields: [] }, /sizedFields/],
] as const)("rejects invalid list sizing on %s", (type, listSize, error) => {
  expect(() => {
    validateListSize({ type, extensions: { listSize } });
  }).toThrow(error);
});
