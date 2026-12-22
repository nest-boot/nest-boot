import { describeEnumType } from '@nest-boot/graphql';

export enum IssueTriageView {
  READY = 'READY',
  SNOOZED = 'SNOOZED',
}

describeEnumType(IssueTriageView, {
  name: 'IssueTriageView',
  description: 'A workspace triage inbox view evaluated at query time.',
  valuesMap: {
    READY: {
      description: 'Issues awaiting review, including expired snoozes.',
    },
    SNOOZED: { description: 'Issues snoozed until a future time.' },
  },
});
