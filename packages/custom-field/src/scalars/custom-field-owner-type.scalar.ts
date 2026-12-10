import { GraphQLScalarType } from "graphql";

import { requireOwnerEnum } from "../utils/require-owner-enum.util.js";

/** The owner class name passed to custom field services. */
export type CustomFieldOwnerType = string;

/** Code-first type reference replaced with the application's owner enum during schema generation. */
export const CustomFieldOwnerType = new GraphQLScalarType({
  name: "CustomFieldOwnerType",
  serialize: requireOwnerEnum,
  parseValue: requireOwnerEnum,
  parseLiteral: requireOwnerEnum,
  description:
    "Domain resource types in this application that support workspace custom field definitions.",
});
