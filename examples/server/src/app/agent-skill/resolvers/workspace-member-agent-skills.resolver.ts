import {
  AuthWorkspace,
  type Workspace,
  WorkspaceMember,
} from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { AgentSkillConnection } from '../dtos/agent-skill.connection.js';
import { AgentSkillConnectionArgs } from '../dtos/agent-skill-connection.args.js';
import { AgentSkillService } from '../services/agent-skill.service.js';

@Resolver(() => WorkspaceMember)
export class WorkspaceMemberAgentSkillsResolver {
  constructor(private readonly agentSkillService: AgentSkillService) {}

  @ResolveField(() => AgentSkillConnection, {
    description:
      'Personal AI assistant skills owned by this workspace member and visible to the current caller.',
  })
  async agentSkills(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() member: WorkspaceMember,
    @Args() args: AgentSkillConnectionArgs,
  ) {
    return await this.agentSkillService.list(workspace, args, {
      workspace: member.workspace.id,
      member: member.id,
    });
  }
}
