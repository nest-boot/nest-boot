import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Created workspace identifier without workspace-scoped relations. */
@ObjectType({
  description: "Payload returned after creating a new workspace.",
})
export class CreateWorkspacePayload {
  /** Identifier of the created workspace. */
  @Field(() => ID, {
    description: "UUID of the newly created workspace.",
  })
  id!: string;
}
