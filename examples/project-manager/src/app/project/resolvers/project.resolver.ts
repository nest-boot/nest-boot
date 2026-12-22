import {
  AuthWorkspace,
  AuthWorkspaceMember,
  can,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
  WorkspaceMemberConnection,
  WorkspaceMemberConnectionArgs,
} from '@nest-boot/auth';
import {
  WorkspaceFile,
  WorkspaceFileConnection,
  WorkspaceFileConnectionArgs,
} from '@nest-boot/file';
import {
  Args,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';
import { Count } from '@nest-boot/graphql-connection';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { mixinArchiveResolver } from '@/app/common/utils/mixin-archive-resolver.util.js';
import { mixinAuditResolver } from '@/app/common/utils/mixin-audit-resolver.util.js';
import { mixinTrashResolver } from '@/app/common/utils/mixin-trash-resolver.util.js';
import { resolveWorkspaceMemberActor } from '@/app/common/utils/resolve-workspace-member-actor.util.js';
import { FileMarkdownService } from '@/app/file-markdown/services/file-markdown.service.js';
import { ProjectStatus } from '@/app/project-status/entities/project-status.entity.js';

import { ProjectConnection } from '../dtos/project.connection.js';
import { ProjectConnectionArgs } from '../dtos/project-connection.args.js';
import { ProjectCountArgs } from '../dtos/project-count.args.js';
import { ProjectCreateInput } from '../dtos/project-create.input.js';
import { ProjectHistoryConnection } from '../dtos/project-history.connection.js';
import { ProjectHistoryConnectionArgs } from '../dtos/project-history-connection.args.js';
import { ProjectUpdateInput } from '../dtos/project-update.input.js';
import { Project } from '../entities/project.entity.js';
import { ProjectService } from '../services/project.service.js';
import { ProjectHistoryService } from '../services/project-history.service.js';
import { ProjectMemberService } from '../services/project-member.service.js';

@Resolver(() => Project)
export class ProjectResolver extends mixinTrashResolver(
  mixinArchiveResolver(mixinAuditResolver()),
) {
  constructor(
    private readonly projectMemberService: ProjectMemberService,
    private readonly projectService: ProjectService,
    private readonly projectHistoryService: ProjectHistoryService,
    private readonly fileMarkdownService: FileMarkdownService,
  ) {
    super();
  }

  @ResolveField(() => String, {
    nullable: true,
    description:
      'The project description in Markdown with embedded workspace file URLs signed on read, or null if no description is stored.',
  })
  async description(
    @Parent() project: Project,
    @AuthWorkspace() workspace: Workspace | null,
  ): Promise<string | null> {
    const { description } = project;
    return description &&
      workspace?.id === project.workspace.id &&
      can('read', Project) &&
      can('read', WorkspaceFile)
      ? await this.fileMarkdownService.sign(description)
      : description;
  }

  @ResolveField(() => WorkspaceFileConnection, {
    description:
      'Workspace files referenced by images in the project description.',
  })
  descriptionFiles(
    @Parent() project: Project,
    @Args() args: WorkspaceFileConnectionArgs,
  ) {
    return this.fileMarkdownService.listFiles(project, args);
  }

  @ResolveField(() => ProjectHistoryConnection, {
    description:
      'Read-only project snapshots in the current workspace, newest first by default.',
  })
  async history(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() project: Project,
    @Args() args: ProjectHistoryConnectionArgs,
  ) {
    return await this.projectHistoryService.list(workspace, project, args);
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description: 'The project leader, or null when unset or not visible.',
  })
  async leader(
    @Parent() project: Project,
    @AuthWorkspace() workspace: Workspace | null,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ) {
    return await resolveWorkspaceMemberActor(project.leader, workspace, member);
  }

  @ResolveField(() => WorkspaceMemberConnection, {
    description:
      'The workspace members collaborating on the project, including its leader.',
  })
  async members(
    @Parent() project: Project,
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: WorkspaceMemberConnectionArgs,
  ) {
    return await this.projectMemberService.list(workspace, project, args);
  }

  @PreAuthorize('read', ProjectStatus)
  @ResolveField(() => ProjectStatus, {
    description: 'The current lifecycle status of the project.',
  })
  async status(@Parent() project: Project): Promise<ProjectStatus> {
    return await project.status.loadOrFail({ dataloader: true });
  }

  @PreAuthorize('read', Project)
  @Query(() => ProjectConnection, {
    description:
      'Lists projects in the current workspace, ordered by `name` ascending by default. Archived and trashed projects are excluded unless `includeArchived` or `includeTrashed` is true.',
  })
  async projects(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectConnectionArgs,
  ) {
    return await this.projectService.list(workspace, args);
  }

  @PreAuthorize('read', Project)
  @Query(() => Count, {
    description:
      'Counts projects in the current workspace matching the supplied filter and lifecycle visibility flags.',
  })
  async projectsCount(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: ProjectCountArgs,
  ) {
    return await this.projectService.count(workspace, args);
  }

  @PreAuthorize('read', Project)
  @Query(() => Project, {
    nullable: true,
    description:
      'Finds a project in the current workspace by UUID, including archived or recoverable trashed projects. Returns null if not found or if its 30-day trash retention period has expired.',
  })
  async project(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the project to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectService.get(workspace, id);
  }

  @PreAuthorize('create', Project)
  @Mutation(() => Project, {
    description: 'Creates a new project in the current workspace.',
  })
  async projectCreate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The project details to create.' })
    input: ProjectCreateInput,
  ) {
    return await this.projectService.create(workspace, input);
  }

  @PreAuthorize('update', Project)
  @Mutation(() => Project, {
    description:
      'Updates an active project by UUID and returns its updated state. Omitted fields keep their current values.',
  })
  async projectUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the project to update.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the project.',
    })
    input: ProjectUpdateInput,
  ) {
    return await this.projectService.update(workspace, id, input);
  }

  @PreAuthorize('update', Project)
  @Mutation(() => Project, {
    description:
      'Archives an active project so it is hidden from default project lists while remaining restorable via `projectUnarchive`. Fails if the project is currently in the trash.',
  })
  async projectArchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the project to archive.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectService.archiveProject(workspace, id);
  }

  @PreAuthorize('delete', Project)
  @Mutation(() => ID, {
    description:
      'Moves a project to the trash for 30-day retention and returns its UUID. You can restore it with `projectUnarchive` during the retention window; once purged, associated issues remain intact with `project` cleared to null.',
  })
  async projectDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the project to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectService.deleteProject(workspace, id);
  }

  @Mutation(() => Project, {
    description:
      'Restores an archived project or a trashed project still within the 30-day retention period back to active project lists.',
  })
  async projectUnarchive(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      {
        type: () => ID,
        description: 'The UUID of the archived or trashed project to restore.',
      },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.projectService.unarchiveProject(workspace, id);
  }
}
