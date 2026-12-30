import { Permission, User, UserRole, Workspace } from "@nest-boot/auth";
import { Args, GraphQLModule, ID, Query, Resolver } from "@nest-boot/graphql";
import { RequestContext } from "@nest-boot/request-context";
import { Module } from "@nestjs/common";

/** Supplies parent objects without granting the caller access to their jobs. */
@Resolver()
class ParentResolver {
  /**
   * Returns a user even if the caller can only see a public profile.
   * @param id - Optional parent ID to use instead of the request identity.
   * @returns The parent object for the nested jobs field.
   */
  @Query(() => User, { description: "User fixture." })
  user(
    @Args("id", { type: () => ID, nullable: true, description: "Parent ID." })
    id?: string,
  ) {
    return Object.assign(new User(), {
      id: id ?? RequestContext.get(User)?.id,
    });
  }

  /**
   * Returns a workspace regardless of current membership.
   * @param id - Optional parent ID to use instead of the request identity.
   * @returns The parent object for the nested jobs field.
   */
  @Query(() => Workspace, { description: "Workspace fixture." })
  workspace(
    @Args("id", { type: () => ID, nullable: true, description: "Parent ID." })
    id?: string,
  ) {
    return Object.assign(new Workspace(), {
      id: id ?? RequestContext.get(Workspace)?.id,
    });
  }
}

/** Adds parent fields to the test schema independently of the real auth module. */
@Module({
  imports: [
    GraphQLModule.forFeature({
      enums: [
        { type: UserRole, values: { USER: { value: "user" } } },
        { type: Permission, values: { READ: { value: "read" } } },
      ],
    }),
  ],
  providers: [ParentResolver],
})
export class JobParentModule {}
