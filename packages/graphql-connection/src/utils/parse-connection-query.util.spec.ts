import { GraphQLBadUserInputError } from "@nest-boot/graphql";
import { z } from "zod";

import type { ConnectionFieldOptions } from "../interfaces/index.js";
import { parseConnectionQuery } from "./parse-connection-query.util.js";

const fields = new Map<string, ConnectionFieldOptions<{ quantity: number }>>([
  ["quantity", { field: "quantity", type: "number", filterable: true }],
]);

it("distinguishes unsupported search values from failures in a configured filter transform", () => {
  const failure = new Error("Filter transform failed");
  const metadata = {
    fieldOptionsMap: fields,
    filterQuerySchema: z.unknown().transform(() => {
      throw failure;
    }),
  };
  expect(() => parseConnectionQuery("quantity:nope", metadata)).toThrow(
    GraphQLBadUserInputError,
  );
  expect(() => parseConnectionQuery("quantity:2", metadata)).toThrow(failure);
});
