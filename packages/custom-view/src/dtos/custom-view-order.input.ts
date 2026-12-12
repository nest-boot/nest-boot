import { Field, InputType, ObjectType } from "@nest-boot/graphql";
import { OrderDirection } from "@nest-boot/graphql-connection";

@ObjectType({ description: "Ordering saved with a custom view." })
@InputType("CustomViewOrderInput", {
  description: "Public connection order to save.",
})
export class CustomViewOrder {
  @Field(() => String, {
    description:
      "GraphQL order field of the target connection, such as UPDATED_AT.",
  })
  field!: string;

  @Field(() => OrderDirection, {
    description: "Direction in which to order matching records.",
  })
  direction!: OrderDirection;
}
