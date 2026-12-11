import { Field, ID, InterfaceType } from "@nest-boot/graphql";

import { CustomViewDefinition } from "../dtos/custom-view-definition.input.js";
import { CustomViewResourceType } from "../enums/custom-view-resource-type.enum.js";

@InterfaceType("CustomView", {
  description: "A named, saved configuration for a resource list.",
})
export abstract class CustomView {
  @Field(() => CustomViewResourceType, {
    description: "Registered resource whose list accepts this definition.",
  })
  resourceType!: string;

  @Field(() => ID, { description: "Stable view identifier." })
  id!: string;

  @Field(() => String, { description: "Name displayed in the list of views." })
  name!: string;

  @Field(() => CustomViewDefinition, {
    description: "Arguments to replay on the registered list.",
  })
  definition!: CustomViewDefinition;
}
