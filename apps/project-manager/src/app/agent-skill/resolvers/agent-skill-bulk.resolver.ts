import { AuthWorkspace, type Workspace } from '@nest-boot/auth';
import { Args, Mutation, Resolver } from '@nest-boot/graphql';

import { BulkMutationPayload } from '@/app/common/dtos/bulk-mutation-payload.object.js';

import { AgentSkillBulkArgs } from '../dtos/agent-skill-bulk.args.js';
import { AgentSkillBulkService } from '../services/agent-skill-bulk.service.js';

@Resolver()
export class AgentSkillBulkResolver {
  constructor(private readonly agentSkillBulkService: AgentSkillBulkService) {}

  @Mutation(() => BulkMutationPayload, {
    description: 'Delete matching agent skills in the current workspace.',
  })
  agentSkillBulkDelete(
    @AuthWorkspace() workspace: Workspace | null,
    @Args() args: AgentSkillBulkArgs,
  ) {
    return this.agentSkillBulkService.submit(workspace, args);
  }
}
