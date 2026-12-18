import type { GraphQLEnumOptions } from '@nest-boot/graphql';

export enum IssueStatusType {
  TRIAGE = 'TRIAGE',
  BACKLOG = 'BACKLOG',
  UNSTARTED = 'UNSTARTED',
  STARTED = 'STARTED',
  COMPLETED = 'COMPLETED',
  CANCELED = 'CANCELED',
  DUPLICATE = 'DUPLICATE',
}

/** GraphQL documentation for IssueStatusType. */
export const issueStatusTypeEnum = {
  type: IssueStatusType,
  name: 'IssueStatusType',
  description:
    'The lifecycle category of an issue status, determining how issue timestamps and duplicate relations behave.',
  valuesMap: {
    TRIAGE: {
      description:
        'Incoming intake category for newly reported issues awaiting review before entering the backlog or active queue.',
    },
    BACKLOG: {
      description:
        'Deferred open category for accepted issues that are not yet scheduled for active work.',
    },
    UNSTARTED: {
      description:
        'Planned open category for issues ready to be picked up next; clears `startedAt`, `completedAt`, and `canceledAt`.',
    },
    STARTED: {
      description:
        'Active in-progress category; records `startedAt` when an issue first enters it and clears `completedAt` and `canceledAt`.',
    },
    COMPLETED: {
      description:
        'Closed finished category for resolved work; records `completedAt` (and `startedAt` if not already set) and clears `canceledAt`.',
    },
    CANCELED: {
      description:
        'Closed category for work that will not be completed; records `canceledAt` and clears `completedAt`.',
    },
    DUPLICATE: {
      description:
        'Closed category for issues marked as duplicates of another issue; records `canceledAt` and clears `completedAt`.',
    },
  },
} satisfies GraphQLEnumOptions;
