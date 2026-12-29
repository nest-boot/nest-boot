import { GraphQLNonNull, GraphQLScalarType } from "graphql";

import { SCALAR_INPUT_CLONE_EXTENSION } from "../../graphql.constants.js";
import { cloneFieldArguments } from "./clone-field-arguments.util.js";

it("allows a scalar to carry private metadata across isolated argument copies", () => {
  const inputs = new WeakMap<object, string>();
  const filter = { status: { id: ["one"] } };
  const input = "first";
  inputs.set(filter, input);
  const type = new GraphQLNonNull(
    new GraphQLScalarType({
      name: "Filter",
      extensions: {
        [SCALAR_INPUT_CLONE_EXTENSION]: (source: object, copy: object) => {
          inputs.set(copy, inputs.get(source) ?? "missing");
        },
      },
    }),
  );
  const args = { filter };
  const definitions = { filter: { type } };
  const first = cloneFieldArguments(args, definitions).filter as typeof filter;
  const second = cloneFieldArguments(args, definitions).filter as typeof filter;
  first.status.id.push("two");
  inputs.set(first, "changed");
  expect(inputs.get(first)).toBe("changed");
  expect(inputs.get(second)).toBe(input);
  expect(second).toEqual({ status: { id: ["one"] } });
  expect(inputs.get(filter)).toBe(input);
});
