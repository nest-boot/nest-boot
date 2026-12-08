import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Removed member identifier without relations to the deleted entity. */
@ObjectType({
  description: "Payload returned after removing a member from a workspace.",
})
export class RemoveWorkspaceMemberPayload {
  /** Identifier of the removed member. */
  @Field(() => ID, {
    description: "UUID of the removed workspace member.",
  })
  id!: string;
}
