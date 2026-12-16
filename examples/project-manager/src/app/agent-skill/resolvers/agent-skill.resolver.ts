import {
  AuthWorkspace,
  AuthWorkspaceMember,
  PreAuthorize,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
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

import { AgentSkillConnection } from '../dtos/agent-skill.connection.js';
import { AgentSkillConnectionArgs } from '../dtos/agent-skill-connection.args.js';
import { CreateAgentSkillInput } from '../dtos/create-agent-skill.input.js';
import { UpdateAgentSkillInput } from '../dtos/update-agent-skill.input.js';
import { AgentSkill } from '../entities/agent-skill.entity.js';
import { AgentSkillService } from '../services/agent-skill.service.js';

@Resolver(() => AgentSkill)
export class AgentSkillResolver extends mixinAuditResolver() {
  constructor(private readonly agentSkillService: AgentSkillService) {
    super();
  }

  @PreAuthorize('read', AgentSkill)
  @Query(() => AgentSkillConnection, {
    description:
      'Lists AI assistant skills visible to the current caller in the workspace (both workspace-shared skills and the caller’s personal skills), ordered by `name` ascending by default.',
  })
  async agentSkills(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: AgentSkillConnectionArgs,
  ) {
    return await this.agentSkillService.list(workspace, args);
  }

  @PreAuthorize('read', AgentSkill)
  @Query(() => AgentSkill, {
    nullable: true,
    description:
      'Finds an AI assistant skill visible to the current caller by UUID, or returns null if it does not exist.',
  })
  async agentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the agent skill to fetch.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.agentSkillService.get(workspace, id);
  }

  @ResolveField(() => WorkspaceMember, {
    nullable: true,
    description:
      'The workspace member who owns this personal skill. Null when the skill is shared across the entire workspace.',
  })
  member(
    @Parent() skill: AgentSkill,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ): WorkspaceMember | null {
    return skill.member?.id === member?.id ? member : null;
  }

  @PreAuthorize('create', AgentSkill)
  @Mutation(() => AgentSkill, {
    description:
      'Creates a personal or workspace-shared AI assistant skill in the current workspace.',
  })
  async createAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', { description: 'The agent skill details to create.' })
    input: CreateAgentSkillInput,
  ) {
    return await this.agentSkillService.create(workspace, input);
  }

  @PreAuthorize('update', AgentSkill)
  @Mutation(() => AgentSkill, {
    description:
      'Updates an existing AI assistant skill by UUID. Updating a workspace-shared skill requires workspace update permission.',
  })
  async updateAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the agent skill to update.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', {
      description: 'The partial fields to update on the agent skill.',
    })
    input: UpdateAgentSkillInput,
  ) {
    return await this.agentSkillService.update(workspace, id, input);
  }

  @PreAuthorize('delete', AgentSkill)
  @Mutation(() => ID, {
    description:
      'Permanently deletes an AI assistant skill by UUID and returns its UUID. Deleting a workspace-shared skill requires workspace update permission.',
  })
  async deleteAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the agent skill to delete.' },
      new UuidIdPipe(),
    )
    id: string,
  ) {
    return await this.agentSkillService.delete(workspace, id);
  }
}
