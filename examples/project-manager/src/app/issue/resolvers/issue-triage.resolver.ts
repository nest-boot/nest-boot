import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Resolver } from '@nest-boot/graphql';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';

import { TriageIssueInput } from '../dtos/triage-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueTriageService } from '../services/issue-triage.service.js';

@Resolver(() => Issue)
export class IssueTriageResolver {
  constructor(private readonly issueTriageService: IssueTriageService) {}

  @PreAuthorize('update', Issue)
  @Mutation(() => Issue, {
    description:
      'Review an active issue in the workspace triage inbox. Fails if the issue has already left triage.',
  })
  async triageIssue(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'id',
      { type: () => ID, description: 'The UUID of the issue under review.' },
      new UuidIdPipe(),
    )
    id: string,
    @Args('input', { description: 'The triage decision to apply.' })
    input: TriageIssueInput,
  ) {
    return await this.issueTriageService.triage(workspace, id, input);
  }
}
