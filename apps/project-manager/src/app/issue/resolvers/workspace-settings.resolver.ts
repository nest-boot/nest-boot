import { AuthWorkspace, PreAuthorize, Workspace } from '@nest-boot/auth';
import {
  Args,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nest-boot/graphql';

import { CycleConnection } from '../dtos/cycle.connection.js';
import { CycleConnectionArgs } from '../dtos/cycle-connection.args.js';
import { WorkspaceSettingsUpdateInput } from '../dtos/workspace-settings-update.input.js';
import { WorkspaceSettingsUpdatePayload } from '../dtos/workspace-settings-update-payload.object.js';
import { WorkspaceSettingsView } from '../dtos/workspace-settings-view.object.js';
import { Cycle } from '../entities/cycle.entity.js';
import { CycleService } from '../services/cycle.service.js';

@Resolver(() => Workspace)
export class WorkspaceSettingsResolver {
  constructor(private readonly cycleService: CycleService) {}

  @ResolveField(() => WorkspaceSettingsView, {
    description:
      'Planning and triage settings of the authenticated workspace. Requires cycle:read.',
  })
  async settings(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
  ) {
    return await this.cycleService.getSettings(workspace, parent.id);
  }

  @ResolveField(() => Cycle, {
    nullable: true,
    description:
      'The cycle containing today in the workspace time zone, or null outside a running cycle.',
  })
  async activeCycle(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
  ) {
    return await this.cycleService.activeCycle(workspace, parent.id);
  }

  @ResolveField(() => CycleConnection, {
    description:
      'Scheduled and past cycles of this workspace, newest first by default.',
  })
  async cycles(
    @AuthWorkspace() workspace: Workspace | null,
    @Parent() parent: Workspace,
    @Args() args: CycleConnectionArgs,
  ) {
    return await this.cycleService.list(workspace, args, parent.id);
  }

  @PreAuthorize('write', Cycle)
  @Mutation(() => WorkspaceSettingsUpdatePayload, {
    description:
      'Update planning and triage settings. Changing the cadence adjusts the schedule. Disabling closes the current cycle and removes future cycles. Requires cycle:write.',
  })
  async workspaceSettingsUpdate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args('input', {
      description: 'Settings to change in the current workspace.',
    })
    input: WorkspaceSettingsUpdateInput,
  ) {
    return {
      settings: await this.cycleService.updateSettings(workspace, input),
    };
  }
}
