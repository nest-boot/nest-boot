import {
  Session,
  User,
  type WorkspaceInvitationBulkArgs,
  WorkspaceInvitationConnection,
  WorkspaceInvitationService,
} from '@nest-boot/auth';
import type { JobContext } from '@nest-boot/queue';
import { RequestContext } from '@nest-boot/request-context';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  type BulkExecution,
  BulkService,
} from '@/app/common/services/bulk.service.js';

import { WorkspaceInvitationBulkAcceptJob } from '../jobs/workspace-invitation-bulk-accept.job.js';
import { WorkspaceInvitationBulkRejectJob } from '../jobs/workspace-invitation-bulk-reject.job.js';

@Injectable()
export class WorkspaceInvitationBulkService {
  constructor(
    private readonly bulkService: BulkService,
    private readonly workspaceInvitationService: WorkspaceInvitationService,
    private readonly workspaceInvitationBulkAcceptJob: WorkspaceInvitationBulkAcceptJob,
    private readonly workspaceInvitationBulkRejectJob: WorkspaceInvitationBulkRejectJob,
  ) {}

  submit(args: WorkspaceInvitationBulkArgs, action: 'accept' | 'reject') {
    if (!RequestContext.get(Session)) {
      throw new ForbiddenException(
        'Responding to invitations requires a user session',
      );
    }
    const job =
      action === 'accept'
        ? this.workspaceInvitationBulkAcceptJob
        : this.workspaceInvitationBulkRejectJob;
    return this.bulkService.submit(job, args, {
      connection: WorkspaceInvitationConnection,
    });
  }

  acceptInvitations(job: JobContext<typeof WorkspaceInvitationBulkAcceptJob>) {
    return this.respond(job, async (user, id) => {
      const accepted =
        await this.workspaceInvitationService.acceptWorkspaceInvitation(
          user,
          id,
        );
      if (!accepted) {
        throw new NotFoundException('Workspace invitation not found');
      }
    });
  }

  rejectInvitations(job: JobContext<typeof WorkspaceInvitationBulkRejectJob>) {
    return this.respond(job, (user, id) =>
      this.workspaceInvitationService.rejectWorkspaceInvitation(user, id),
    );
  }

  private respond(
    job: BulkExecution,
    apply: (user: User, id: string) => Promise<unknown>,
  ) {
    const user = RequestContext.getOrThrow(User);
    return this.bulkService.execute(
      job,
      WorkspaceInvitationConnection,
      (criteria) => ({
        count: () =>
          this.workspaceInvitationService.getWorkspaceInvitationCountByUser(
            user,
            criteria,
          ),
        page: (page) =>
          this.workspaceInvitationService.getWorkspaceInvitationConnectionByUser(
            user,
            { ...criteria, ...page },
          ),
        apply: (id) => apply(user, id),
      }),
    );
  }
}
