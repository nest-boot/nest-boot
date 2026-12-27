import { Field, Float, Int, ObjectType } from '@nest-boot/graphql';

import { IssueEstimationType } from '../enums/issue-estimation-type.enum.js';
import { IssueSuggestionMode } from '../enums/issue-suggestion-mode.enum.js';

@ObjectType('WorkspaceSettings', {
  description: 'Planning and triage settings for a workspace.',
})
export class WorkspaceSettingsView {
  @Field(() => IssueSuggestionMode, {
    description: 'Triage intelligence behavior for assigning an owner.',
  })
  triageIntelligenceAssigneeMode!: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    description: 'Triage intelligence behavior for selecting a project.',
  })
  triageIntelligenceProjectMode!: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    description: 'Triage intelligence behavior for adding labels.',
  })
  triageIntelligenceLabelMode!: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    description: 'Triage intelligence behavior for linking related issues.',
  })
  triageIntelligenceRelatedIssueMode!: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    description: 'Triage intelligence behavior for marking duplicate issues.',
  })
  triageIntelligenceSimilarIssueMode!: IssueSuggestionMode;

  @Field(() => IssueEstimationType, {
    description:
      'Existing estimates remain unchanged until the next issue edit rounds them to the new scale.',
  })
  issueEstimationType!: IssueEstimationType;

  @Field(() => Boolean, { description: 'Allow explicit zero-point estimates.' })
  issueEstimationAllowZero!: boolean;

  @Field(() => Boolean, {
    description: 'Enable two additional levels on the estimation scale.',
  })
  issueEstimationExtended!: boolean;

  @Field(() => Float, {
    description:
      'Weight of unestimated work in point totals, either zero or one.',
  })
  defaultIssueEstimate!: number;

  @Field(() => [Int], {
    description:
      'Available numeric choices in order. Empty when estimates are hidden.',
  })
  issueEstimationScale!: number[];

  @Field(() => Boolean, {
    description:
      'Disabling closes the current cycle and removes future cycles without deleting issues.',
  })
  cyclesEnabled!: boolean;

  @Field(() => Int, {
    description: 'Length of recurring cycles in weeks, from 1 to 8.',
  })
  cycleDuration!: number;

  @Field(() => Int, { description: 'Weeks between cycles, from 0 to 3.' })
  cycleCooldownTime!: number;

  @Field(() => Int, {
    description:
      'First weekday of each cycle, from Sunday (0) to Saturday (6). Enabling by weekday starts strictly after today.',
  })
  cycleStartDay!: number;

  @Field(() => Int, {
    description:
      'Number of upcoming cycles to schedule: 1, 2, 3, 4, 6, 8, 10, 12, or 15.',
  })
  upcomingCycleCount!: number;

  @Field(() => Boolean, {
    description:
      'Assign unscheduled issues entering Started to the current cycle when available.',
  })
  cycleIssueAutoAssignStarted!: boolean;

  @Field(() => Boolean, {
    description:
      'Assign on completion, bringing future work into the current cycle.',
  })
  cycleIssueAutoAssignCompleted!: boolean;

  @Field(() => Boolean, {
    description: 'Require Unstarted and Started issues to belong to a cycle.',
  })
  cycleLockToActive!: boolean;
}
