import { type Opt, type Ref, t } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Enum,
  Property,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { mixinWorkspace, WorkspaceManyToOne } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';

import { IssueEstimationType } from '../enums/issue-estimation-type.enum.js';
import { IssueSuggestionMode } from '../enums/issue-suggestion-mode.enum.js';
import { estimationScale } from '../utils/estimation-scale.util.js';

@Entity()
@Check({
  name: 'workspace_settings_default_issue_estimate_check',
  expression: 'default_issue_estimate in (0,1)',
})
@Unique({ properties: ['workspace'] })
@Check({
  name: 'workspace_settings_cycle_schedule_check',
  expression:
    'cycle_duration between 1 and 8 and cycle_cooldown_time between 0 and 3 and cycle_start_day between 0 and 6 and upcoming_cycle_count in (1, 2, 3, 4, 6, 8, 10, 12, 15)',
})
export class WorkspaceSettings extends mixinWorkspace(BaseEntity) {
  @WorkspaceManyToOne(() => IssueStatus, {
    foreignKeyName: 'workspace_settings_default_issue_status_foreign',
    nullable: true,
    deleteRule: 'no action',
  })
  defaultIssueStatus: Ref<IssueStatus> | null = null;

  @Enum({
    items: () => IssueSuggestionMode,
    default: IssueSuggestionMode.SUGGEST,
  })
  triageIntelligenceAssigneeMode!: IssueSuggestionMode;

  @Enum({
    items: () => IssueSuggestionMode,
    default: IssueSuggestionMode.SUGGEST,
  })
  triageIntelligenceProjectMode!: IssueSuggestionMode;

  @Enum({
    items: () => IssueSuggestionMode,
    default: IssueSuggestionMode.SUGGEST,
  })
  triageIntelligenceLabelMode!: IssueSuggestionMode;

  @Enum({
    items: () => IssueSuggestionMode,
    default: IssueSuggestionMode.SUGGEST,
  })
  triageIntelligenceRelatedIssueMode!: IssueSuggestionMode;

  @Enum({
    items: () => IssueSuggestionMode,
    default: IssueSuggestionMode.SUGGEST,
  })
  triageIntelligenceSimilarIssueMode!: IssueSuggestionMode;

  @Property({ type: t.boolean, default: false })
  triageEnabled: Opt<boolean> = false;

  @Property({ type: t.boolean, default: false })
  triageRequirePriority: Opt<boolean> = false;

  @Enum({
    items: () => IssueEstimationType,
    default: IssueEstimationType.NOT_USED,
  })
  issueEstimationType!: IssueEstimationType;

  @Property({ type: t.boolean, default: false })
  issueEstimationAllowZero: Opt<boolean> = false;

  @Property({ type: t.boolean, default: false })
  issueEstimationExtended: Opt<boolean> = false;

  @Property({ type: t.integer, default: 1 })
  defaultIssueEstimate: Opt<number> = 1;

  get issueEstimationScale(): Opt<number[]> {
    return estimationScale(
      this.issueEstimationType,
      this.issueEstimationExtended,
      this.issueEstimationAllowZero,
    );
  }

  @Property({ type: t.boolean, default: false })
  cyclesEnabled: Opt<boolean> = false;

  @Property({ type: t.integer, default: 2 })
  cycleDuration: Opt<number> = 2;

  @Property({ type: t.integer, default: 0 })
  cycleCooldownTime: Opt<number> = 0;

  @Property({ type: t.integer, default: 1 })
  cycleStartDay: Opt<number> = 1;

  @Property({ type: t.integer, default: 2 })
  upcomingCycleCount: Opt<number> = 2;

  @Property({ type: t.boolean, default: true })
  cycleIssueAutoAssignStarted: Opt<boolean> = true;

  @Property({ type: t.boolean, default: true })
  cycleIssueAutoAssignCompleted: Opt<boolean> = true;

  @Property({ type: t.boolean, default: false })
  cycleLockToActive: Opt<boolean> = false;
}
