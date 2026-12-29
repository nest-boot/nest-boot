import {
  calendarDateSchema,
  Field,
  Float,
  GraphQLDate,
  ID,
  InputType,
  Int,
} from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueEstimationType } from '../enums/issue-estimation-type.enum.js';
import { IssueSuggestionMode } from '../enums/issue-suggestion-mode.enum.js';

@InputType({
  description:
    'Changes to workspace planning and triage settings. Omit a field to keep its value.',
})
export class WorkspaceSettingsUpdateInput {
  @Field(() => ID, {
    nullable: true,
    description:
      'Active Backlog or Unstarted status for new member issues. Pass null to use the first active Backlog status.',
  })
  @ZodField(uuidIdSchema.nullish())
  defaultIssueStatusId?: string | null;

  @Field(() => Boolean, {
    nullable: true,
    description:
      'Route integration reports without a status or cycle to triage.',
  })
  @ZodField((z) => z.boolean().optional())
  triageEnabled?: boolean;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Require a priority when accepting an issue from triage.',
  })
  @ZodField((z) => z.boolean().optional())
  triageRequirePriority?: boolean;

  @Field(() => IssueSuggestionMode, {
    nullable: true,
    description: 'Triage intelligence behavior for assigning an owner.',
  })
  @ZodField((z) => z.enum(IssueSuggestionMode).optional())
  triageIntelligenceAssigneeMode?: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    nullable: true,
    description: 'Triage intelligence behavior for selecting a project.',
  })
  @ZodField((z) => z.enum(IssueSuggestionMode).optional())
  triageIntelligenceProjectMode?: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    nullable: true,
    description: 'Triage intelligence behavior for adding labels.',
  })
  @ZodField((z) => z.enum(IssueSuggestionMode).optional())
  triageIntelligenceLabelMode?: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    nullable: true,
    description: 'Triage intelligence behavior for linking related issues.',
  })
  @ZodField((z) => z.enum(IssueSuggestionMode).optional())
  triageIntelligenceRelatedIssueMode?: IssueSuggestionMode;

  @Field(() => IssueSuggestionMode, {
    nullable: true,
    description: 'Triage intelligence behavior for marking duplicate issues.',
  })
  @ZodField((z) => z.enum(IssueSuggestionMode).optional())
  triageIntelligenceSimilarIssueMode?: IssueSuggestionMode;

  @Field(() => IssueEstimationType, {
    nullable: true,
    description:
      'Existing estimates remain unchanged until the next issue edit rounds them to the new scale.',
  })
  @ZodField((z) => z.enum(IssueEstimationType).optional())
  issueEstimationType?: IssueEstimationType;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Allow explicit zero-point estimates.',
  })
  @ZodField((z) => z.boolean().optional())
  issueEstimationAllowZero?: boolean;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Enable two additional levels on the estimation scale.',
  })
  @ZodField((z) => z.boolean().optional())
  issueEstimationExtended?: boolean;

  @Field(() => Float, {
    nullable: true,
    description:
      'Weight of unestimated work in point totals, either zero or one.',
  })
  @ZodField((z) => z.literal([0, 1]).optional())
  defaultIssueEstimate?: number;

  @Field(() => Boolean, {
    nullable: true,
    description:
      'Disabling closes the current cycle and removes future cycles without deleting issues.',
  })
  @ZodField((z) => z.boolean().optional())
  cyclesEnabled?: boolean;

  @Field(() => GraphQLDate, {
    nullable: true,
    description:
      'First date when enabling cycles, from today through 365 days ahead in the workspace time zone. Sets the weekday and cannot be combined with cycleStartDay.',
  })
  @ZodField(calendarDateSchema.optional())
  firstCycleStartDate?: string;

  @Field(() => Int, {
    nullable: true,
    description: 'Length of recurring cycles in weeks, from 1 to 8.',
  })
  @ZodField((z) => z.number().int().min(1).max(8).optional())
  cycleDuration?: number;

  @Field(() => Int, {
    nullable: true,
    description: 'Weeks between cycles, from 0 to 3.',
  })
  @ZodField((z) => z.number().int().min(0).max(3).optional())
  cycleCooldownTime?: number;

  @Field(() => Int, {
    nullable: true,
    description:
      'First weekday of each cycle, from Sunday (0) to Saturday (6). Enabling by weekday starts strictly after today.',
  })
  @ZodField((z) => z.number().int().min(0).max(6).optional())
  cycleStartDay?: number;

  @Field(() => Int, {
    nullable: true,
    description:
      'Number of upcoming cycles to schedule: 1, 2, 3, 4, 6, 8, 10, 12, or 15.',
  })
  @ZodField((z) => z.literal([1, 2, 3, 4, 6, 8, 10, 12, 15]).optional())
  upcomingCycleCount?: number;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Assign on start. Omit while cycleLockToActive is enabled.',
  })
  @ZodField((z) => z.boolean().optional())
  cycleIssueAutoAssignStarted?: boolean;

  @Field(() => Boolean, {
    nullable: true,
    description:
      'Assign on completion, bringing future work into the current cycle.',
  })
  @ZodField((z) => z.boolean().optional())
  cycleIssueAutoAssignCompleted?: boolean;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Require Unstarted and Started issues to belong to a cycle.',
  })
  @ZodField((z) => z.boolean().optional())
  cycleLockToActive?: boolean;

  @Field(() => Boolean, {
    nullable: true,
    description:
      'When enabling cycleLockToActive, omit to leave existing issues unchanged, pass true to move unscheduled active issues to Backlog or false to schedule them.',
  })
  @ZodField((z) => z.boolean().optional())
  moveUnscheduledToBacklog?: boolean;
}
