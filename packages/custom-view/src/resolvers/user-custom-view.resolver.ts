import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";

import { UserCustomViewConnection } from "../dtos/user-custom-view.connection.js";
import { UserCustomViewConnectionArgs } from "../dtos/user-custom-view-connection.args.js";
import { UserCustomViewCreateInput } from "../dtos/user-custom-view-create.input.js";
import { UserCustomViewUpdateInput } from "../dtos/user-custom-view-update.input.js";
import { UserCustomView } from "../entities/user-custom-view.entity.js";
import { UserCustomViewResourceType } from "../enums/custom-view-resource-type.enum.js";
import { UserCustomViewService } from "../services/user-custom-view.service.js";

@Resolver(() => UserCustomView)
export class UserCustomViewResolver {
  constructor(private readonly userCustomViewService: UserCustomViewService) {}

  @Query(() => UserCustomViewConnection, {
    description: "List visible user views for a resource.",
  })
  userCustomViews(
    @Args("resourceType", {
      type: () => UserCustomViewResourceType,
      description: "Resource whose views should be returned.",
    })
    key: string,
    @Args() args: UserCustomViewConnectionArgs,
  ) {
    return this.userCustomViewService.list(key, args);
  }

  @Query(() => UserCustomView, {
    nullable: true,
    description: "Look up a visible user view by ID.",
  })
  userCustomView(
    @Args("id", { type: () => ID, description: "View identifier." }) id: string,
  ) {
    return this.userCustomViewService.get(id);
  }

  @Mutation(() => UserCustomView, { description: "Save a new user view." })
  userCustomViewCreate(
    @Args("input", { description: "View name, resource and configuration." })
    input: UserCustomViewCreateInput,
  ) {
    return this.userCustomViewService.create(input);
  }

  @Mutation(() => UserCustomView, { description: "Change an owned user view." })
  userCustomViewUpdate(
    @Args("input", { description: "View identifier and changes." })
    input: UserCustomViewUpdateInput,
  ) {
    return this.userCustomViewService.update(input);
  }

  @Mutation(() => ID, {
    description: "Delete an owned user view and return its ID.",
  })
  userCustomViewDelete(
    @Args("id", { type: () => ID, description: "View identifier." }) id: string,
  ) {
    return this.userCustomViewService.delete(id);
  }
}
