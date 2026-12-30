import { type JobContext, Processor } from '@nest-boot/queue';

import { WorkspaceInvitationBulkRejectJob } from '../jobs/workspace-invitation-bulk-reject.job.js';
import { WorkspaceInvitationBulkService } from '../services/workspace-invitation-bulk.service.js';

@Processor(WorkspaceInvitationBulkRejectJob)
export class WorkspaceInvitationBulkRejectProcessor {
  constructor(
    private readonly workspaceInvitationBulkService: WorkspaceInvitationBulkService,
  ) {}

  async process(job: JobContext<typeof WorkspaceInvitationBulkRejectJob>) {
    await this.workspaceInvitationBulkService.rejectInvitations(job);
  }
}
