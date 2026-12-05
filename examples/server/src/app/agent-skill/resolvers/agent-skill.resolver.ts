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
  @Query(() => AgentSkillConnection)
  async agentSkills(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: AgentSkillConnectionArgs,
  ) {
    return await this.agentSkillService.list(workspace, args);
  }

  @PreAuthorize('read', AgentSkill)
  @Query(() => AgentSkill, { nullable: true })
  async agentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.agentSkillService.get(workspace, id);
  }

  @ResolveField(() => WorkspaceMember, { nullable: true })
  member(
    @Parent() skill: AgentSkill,
    @AuthWorkspaceMember() member: WorkspaceMember | null,
  ): WorkspaceMember | null {
    return skill.member?.id === member?.id ? member : null;
  }

  @PreAuthorize('create', AgentSkill)
  @Mutation(() => AgentSkill)
  async createAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateAgentSkillInput,
  ) {
    return await this.agentSkillService.create(workspace, input);
  }

  @PreAuthorize('update', AgentSkill)
  @Mutation(() => AgentSkill)
  async updateAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
    @Args('input') input: UpdateAgentSkillInput,
  ) {
    return await this.agentSkillService.update(workspace, id, input);
  }

  @PreAuthorize('delete', AgentSkill)
  @Mutation(() => ID)
  async deleteAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new UuidIdPipe()) id: string,
  ) {
    return await this.agentSkillService.delete(workspace, id);
  }
}
