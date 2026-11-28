import {
  AuthWorkspace,
  AuthWorkspaceMember,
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

import { BigintIdPipe } from '@/app/common/pipes/bigint-id-pipe.js';
import { AuditedEntityResolver } from '@/app/common/resolvers/audited-entity.resolver.js';

import { AgentSkillConnection } from '../dtos/agent-skill.connection.js';
import { AgentSkillConnectionArgs } from '../dtos/agent-skill-connection.args.js';
import { CreateAgentSkillInput } from '../dtos/create-agent-skill.input.js';
import { UpdateAgentSkillInput } from '../dtos/update-agent-skill.input.js';
import { AgentSkill } from '../entities/agent-skill.entity.js';
import { AgentSkillService } from '../services/agent-skill.service.js';

@Resolver(() => AgentSkill)
export class AgentSkillResolver extends AuditedEntityResolver {
  constructor(private readonly agentSkillService: AgentSkillService) {
    super();
  }

  @Query(() => AgentSkillConnection)
  async agentSkills(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: AgentSkillConnectionArgs,
  ) {
    return await this.agentSkillService.list(workspace, args);
  }

  @Query(() => AgentSkill, { nullable: true })
  async agentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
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

  @Mutation(() => AgentSkill)
  async createAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input') input: CreateAgentSkillInput,
  ) {
    return await this.agentSkillService.create(workspace, input);
  }

  @Mutation(() => AgentSkill)
  async updateAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
    @Args('input') input: UpdateAgentSkillInput,
  ) {
    return await this.agentSkillService.update(workspace, id, input);
  }

  @Mutation(() => ID)
  async deleteAgentSkill(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('id', { type: () => ID }, new BigintIdPipe()) id: string,
  ) {
    return await this.agentSkillService.delete(workspace, id);
  }
}
