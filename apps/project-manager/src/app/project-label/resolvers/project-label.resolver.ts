import { AuthWorkspaceMember, WorkspaceMember } from '@nest-boot/auth';
import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';

import { ProjectLabelConnection } from '../dtos/project-label.connection.js';
import { ProjectLabelConnectionArgs } from '../dtos/project-label-connection.args.js';
import { ProjectLabelCreateInput } from '../dtos/project-label-create.input.js';
import { ProjectLabelUpdateInput } from '../dtos/project-label-update.input.js';
import { ProjectLabel } from '../entities/project-label.entity.js';
import { ProjectLabelService } from '../services/project-label.service.js';

@Resolver(() => ProjectLabel)
export class ProjectLabelResolver extends mixinAuditResolver() {
  constructor(private readonly projectLabelService: ProjectLabelService) {
    super();
  }

  @PreAuthorize('read', ProjectLabel)
  @Query(() => ProjectLabelConnection, {
    description:
      'Lists project labels in the current workspace, ordered by `name` ascending by default.',
  })
  async projectLabels(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectLabelConnectionArgs,
  ) {
    return await this.projectLabelService.list(workspace, args);
  }

  @PreAuthorize('read', ProjectLabel)
  @Query(() => ProjectLabel, {
    nullable: true,
    description:
      'Finds a project label in the current workspace by UUID, or returns null if it does not exist.',
  })
  async projectLabel(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project label to fetch.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectLabelService.get(workspace, id);
  }

  @PreAuthorize('create', ProjectLabel)
  @Mutation(() => ProjectLabel, {
    description: 'Creates a new project label in the current workspace.',
  })
  async projectLabelCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The label details to create.' })
    input: ProjectLabelCreateInput,
  ) {
    return await this.projectLabelService.create(workspace, input);
  }

  @PreAuthorize('update', ProjectLabel)
  @Mutation(() => ProjectLabel, {
    description:
      'Updates an existing project label by UUID. Omitted fields keep their current values.',
  })
  async projectLabelUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project label to update.',
      },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the project label.',
    })
    input: ProjectLabelUpdateInput,
  ) {
    return await this.projectLabelService.update(workspace, id, input);
  }

  @PreAuthorize('delete', ProjectLabel)
  @Mutation(() => ID, {
    description:
      'Permanently deletes a project label from the workspace, removing it from any assigned projects, and returns the deleted label UUID.',
  })
  async projectLabelDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the project label to delete.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectLabelService.delete(workspace, id);
  }

  @PreAuthorize('read', ProjectLabel)
  @ResolveField(() => ProjectLabel, {
    nullable: true,
    description: 'Containing label group. Null for root labels.',
  })
  async parent(@Parent() label: ProjectLabel) {
    return (await label.parent?.load({ dataloader: true })) ?? null;
  }

  @PreAuthorize('read', ProjectLabel)
  @ResolveField(() => ProjectLabelConnection, {
    description: 'Labels in this group, empty for ordinary labels.',
  })
  async children(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() label: ProjectLabel,
    @Args() args: ProjectLabelConnectionArgs,
  ) {
    return await this.projectLabelService.list(
      workspace,
      args,
      undefined,
      label.id,
    );
  }

  @PreAuthorize('update', ProjectLabel)
  @Mutation(() => ProjectLabel, {
    description: 'Archive a label without removing historical assignments.',
  })
  async projectLabelRetire(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID, description: 'Label ID.' }, new UuidIdPipe())
    id: string,
  ) {
    return await this.projectLabelService.update(workspace, id, {
      retiredAt: new Date(),
    });
  }

  @PreAuthorize('update', ProjectLabel)
  @Mutation(() => ProjectLabel, { description: 'Restore an archived label.' })
  async projectLabelRestore(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID, description: 'Label ID.' }, new UuidIdPipe())
    id: string,
  ) {
    return await this.projectLabelService.update(workspace, id, {
      retiredAt: null,
    });
  }

  @PreAuthorize('update', ProjectLabel)
  @Mutation(() => [ID], {
    description:
      'Move labels together. A null parent moves them to the workspace root.',
  })
  async projectLabelsMove(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('ids', { type: () => [ID], description: 'Label IDs to move.' })
    ids: string[],
    @Args('parentId', {
      type: () => ID,
      nullable: true,
      description: 'Destination group ID, or null to ungroup.',
    })
    parentId?: string | null,
  ) {
    return await this.projectLabelService.move(
      workspace,
      ids,
      parentId ?? null,
    );
  }

  @PreAuthorize('read', ProjectLabel)
  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'Workspace member who retired this label.',
  })
  async retiredBy(
    @Parent() label: ProjectLabel,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(
      label.retiredBy,
      workspace,
      member,
    );
  }

  @PreAuthorize('delete', ProjectLabel)
  @Mutation(() => ID, {
    description:
      'Remove an empty or populated group, keeping all child labels and assignments.',
  })
  async projectLabelDissolve(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID, description: 'Group ID.' }, new UuidIdPipe())
    id: string,
  ) {
    return await this.projectLabelService.delete(workspace, id, true);
  }
}
