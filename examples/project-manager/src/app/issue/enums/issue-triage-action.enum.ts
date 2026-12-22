import { describeEnumType } from '@nest-boot/graphql';

export enum IssueTriageAction {
  ACCEPT = 'ACCEPT',
  DECLINE = 'DECLINE',
  SNOOZE = 'SNOOZE',
  UNSNOOZE = 'UNSNOOZE',
  DUPLICATE = 'DUPLICATE',
}

describeEnumType(IssueTriageAction, {
  name: 'IssueTriageAction',
  description: 'A decision on an active issue in the workspace triage inbox.',
  valuesMap: {
    ACCEPT: {
      description: 'Move to the first active backlog or unstarted status.',
    },
    DECLINE: { description: 'Move to the first active canceled status.' },
    SNOOZE: { description: 'Hide from the ready queue until a future time.' },
    UNSNOOZE: { description: 'Return to the ready queue immediately.' },
    DUPLICATE: {
      description:
        'Link to an original issue and move to duplicate or canceled.',
    },
  },
});
