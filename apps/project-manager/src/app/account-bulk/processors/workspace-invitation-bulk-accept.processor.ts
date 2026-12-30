import { type JobContext, Processor } from '@nest-boot/queue';

import { WorkspaceInvitationBulkAcceptJob } from '../jobs/workspace-invitation-bulk-accept.job.js';
import { WorkspaceInvitationBulkService } from '../services/workspace-invitation-bulk.service.js';

@Processor(WorkspaceInvitationBulkAcceptJob)
export class WorkspaceInvitationBulkAcceptProcessor {
  constructor(
    private readonly workspaceInvitationBulkService: WorkspaceInvitationBulkService,
  ) {}

  async process(job: JobContext<typeof WorkspaceInvitationBulkAcceptJob>) {
    await this.workspaceInvitationBulkService.acceptInvitations(job);
  }
}
