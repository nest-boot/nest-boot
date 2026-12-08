import { Field, ID, ObjectType } from "@nest-boot/graphql";

/** Role-updated member identifier without restricted relations. */
@ObjectType({
  description: "Payload returned after replacing workspace roles on a member.",
})
export class SetWorkspaceMemberRolesPayload {
  /** Identifier of the affected resource. */
  @Field(() => ID, {
    description: "UUID of the workspace member whose roles were updated.",
  })
  id!: string;
}
