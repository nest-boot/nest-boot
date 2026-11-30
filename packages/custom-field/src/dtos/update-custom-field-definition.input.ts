import { Field, ID, InputType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";

@InputType()
export class UpdateCustomFieldDefinitionInput {
  @Field(() => ID) id!: string;
  @Field(() => String, { nullable: true }) key?: string;
  @Field(() => String, { nullable: true }) name?: string;
  @Field(() => String, { nullable: true }) description?: string | null;
  @Field(() => GraphQLJSONObject, { nullable: true }) validations?: Record<
    string,
    unknown
  > | null;
  @Field(() => String, { nullable: true }) position?: string | null;
}
