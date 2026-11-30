import { Field, ID, InputType } from "@nest-boot/graphql";

@InputType()
export class CustomFieldValueInput {
  @Field(() => ID, { nullable: true }) definitionId?: string | null;
  @Field(() => String, { nullable: true }) key?: string | null;
  @Field(() => String, { nullable: true }) value!: string | null;
}
