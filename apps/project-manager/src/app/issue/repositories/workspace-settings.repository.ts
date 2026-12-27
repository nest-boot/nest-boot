import { EntityRepository, Repository } from '@nest-boot/database';

import { WorkspaceSettings } from '../entities/workspace-settings.entity.js';
import { IssueEstimationType } from '../enums/issue-estimation-type.enum.js';
import { IssueSuggestionMode } from '../enums/issue-suggestion-mode.enum.js';

@Repository(WorkspaceSettings)
export class WorkspaceSettingsRepository extends EntityRepository<WorkspaceSettings> {
  createDefault(workspace: string) {
    return this.create(
      {
        workspace,
        issueEstimationType: IssueEstimationType.NOT_USED,
        triageIntelligenceAssigneeMode: IssueSuggestionMode.SUGGEST,
        triageIntelligenceProjectMode: IssueSuggestionMode.SUGGEST,
        triageIntelligenceLabelMode: IssueSuggestionMode.SUGGEST,
        triageIntelligenceRelatedIssueMode: IssueSuggestionMode.SUGGEST,
        triageIntelligenceSimilarIssueMode: IssueSuggestionMode.SUGGEST,
      },
      { persist: false },
    );
  }

  async defaultWeight(workspace: string): Promise<number | null> {
    const settings = await this.findOne({ workspace });
    return !settings ||
      settings.issueEstimationType === IssueEstimationType.NOT_USED
      ? null
      : settings.defaultIssueEstimate;
  }
}
