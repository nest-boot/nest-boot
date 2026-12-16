import { AuthWorkspace, Workspace } from '@nest-boot/auth';
import { Args, Parent, ResolveField, Resolver } from '@nest-boot/graphql';

import { AgentSkillConnection } from '../dtos/agent-skill.connection.js';
import { AgentSkillConnectionArgs } from '../dtos/agent-skill-connection.args.js';
import { AgentSkillService } from '../services/agent-skill.service.js';

@Resolver(() => Workspace)
export class WorkspaceAgentSkillsResolver {
  constructor(private readonly agentSkillService: AgentSkillService) {}

  @ResolveField(() => AgentSkillConnection, {
    description:
      'Workspace-shared AI assistant skills available to all members of this workspace.',
  })
  async agentSkills(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
    @Args() args: AgentSkillConnectionArgs,
  ) {
    return await this.agentSkillService.list(workspace, args, {
      workspace: parent.id,
      member: null,
    });
  }
}
