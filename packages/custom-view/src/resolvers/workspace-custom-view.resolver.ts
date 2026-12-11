import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";

import { CreateWorkspaceCustomViewInput } from "../dtos/create-workspace-custom-view.input.js";
import { UpdateWorkspaceCustomViewInput } from "../dtos/update-workspace-custom-view.input.js";
import { WorkspaceCustomViewConnection } from "../dtos/workspace-custom-view.connection.js";
import { WorkspaceCustomViewConnectionArgs } from "../dtos/workspace-custom-view-connection.args.js";
import { WorkspaceCustomView } from "../entities/workspace-custom-view.entity.js";
import { WorkspaceCustomViewResourceType } from "../enums/custom-view-resource-type.enum.js";
import { WorkspaceCustomViewService } from "../services/workspace-custom-view.service.js";

@Resolver(() => WorkspaceCustomView)
export class WorkspaceCustomViewResolver {
  constructor(
    private readonly workspaceCustomViewService: WorkspaceCustomViewService,
  ) {}

  @Query(() => WorkspaceCustomViewConnection, {
    description: "List visible workspace views for a resource.",
  })
  workspaceCustomViews(
    @Args("resourceType", {
      type: () => WorkspaceCustomViewResourceType,
      description: "Resource whose views should be returned.",
    })
    key: string,
    @Args() args: WorkspaceCustomViewConnectionArgs,
  ) {
    return this.workspaceCustomViewService.list(key, args);
  }

  @Query(() => WorkspaceCustomView, {
    nullable: true,
    description: "Look up a visible workspace view by ID.",
  })
  workspaceCustomView(
    @Args("id", { type: () => ID, description: "View identifier." }) id: string,
  ) {
    return this.workspaceCustomViewService.get(id);
  }

  @Mutation(() => WorkspaceCustomView, {
    description: "Save a new workspace view.",
  })
  createWorkspaceCustomView(
    @Args("input", { description: "View name, resource and configuration." })
    input: CreateWorkspaceCustomViewInput,
  ) {
    return this.workspaceCustomViewService.create(input);
  }

  @Mutation(() => WorkspaceCustomView, {
    description: "Change an owned workspace view.",
  })
  updateWorkspaceCustomView(
    @Args("input", { description: "View identifier and changes." })
    input: UpdateWorkspaceCustomViewInput,
  ) {
    return this.workspaceCustomViewService.update(input);
  }

  @Mutation(() => ID, {
    description: "Delete an owned workspace view and return its ID.",
  })
  deleteWorkspaceCustomView(
    @Args("id", { type: () => ID, description: "View identifier." }) id: string,
  ) {
    return this.workspaceCustomViewService.delete(id);
  }
}
