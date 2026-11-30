import { Field, ID, InputType } from "@nest-boot/graphql";

import { customFieldJsonScalar } from "../scalars/custom-field-json.scalar.js";
import type { JsonValue } from "../types/json-value.type.js";

@InputType()
export class CustomFieldValueInput {
  @Field(() => ID, { nullable: true }) definitionId?: string | null;
  @Field(() => String, { nullable: true }) key?: string | null;
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- The custom scalar serializes the validated JSON type.
  @Field(() => customFieldJsonScalar, { nullable: true }) value!: JsonValue;
}
