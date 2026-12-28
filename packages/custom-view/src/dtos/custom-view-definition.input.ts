import { Field, InputType, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

import { CustomViewOrder } from "./custom-view-order.input.js";

@ObjectType({
  description:
    "Reusable list arguments in their public GraphQL variable format.",
})
@InputType("CustomViewDefinitionInput", {
  description:
    "Search, filters, ordering and display columns to save together.",
})
export class CustomViewDefinition {
  @Field(() => [String], {
    nullable: true,
    description:
      "Visible column IDs in display order. Null uses the client defaults. Does not select fields or grant access.",
  })
  columns?: string[] | null;

  @Field(() => String, {
    nullable: true,
    description: "Search expression accepted by the target connection.",
  })
  query?: string | null;

  @Field(() => GraphQLJSONObject, {
    nullable: true,
    description: "Structured filter accepted by the target connection.",
  })
  filter?: Record<string, unknown> | null;

  @Field(() => CustomViewOrder, {
    nullable: true,
    description: "Public sort field and direction.",
  })
  orderBy?: CustomViewOrder | null;
}
