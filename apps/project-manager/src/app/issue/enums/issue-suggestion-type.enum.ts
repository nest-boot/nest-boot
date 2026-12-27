import { describeEnumType } from '@nest-boot/graphql';

export enum IssueSuggestionType {
  ASSIGNEE = 'ASSIGNEE',
  PROJECT = 'PROJECT',
  LABEL = 'LABEL',
  RELATED_ISSUE = 'RELATED_ISSUE',
  SIMILAR_ISSUE = 'SIMILAR_ISSUE',
}

describeEnumType(IssueSuggestionType, {
  name: 'IssueSuggestionType',
  description: 'Issue suggestion type.',
  valuesMap: {
    ASSIGNEE: { description: 'Assign a workspace member.' },
    PROJECT: { description: 'Add the issue to a project.' },
    LABEL: { description: 'Add an issue label.' },
    RELATED_ISSUE: { description: 'Link a related issue.' },
    SIMILAR_ISSUE: {
      description:
        'Mark the reviewed issue as a duplicate of the suggested original.',
    },
  },
});
