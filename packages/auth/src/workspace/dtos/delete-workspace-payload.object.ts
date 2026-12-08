import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Deleted workspace identifier without relations to the deleted entity. */
@ObjectType({
  description: "Payload returned after permanently deleting a workspace.",
})
export class DeleteWorkspacePayload {
  /** Identifier of the deleted workspace. */
  @Field(() => ID, {
    description: "UUID of the deleted workspace.",
  })
  id!: string;
}
