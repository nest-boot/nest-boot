import { describeEnumType } from '@nest-boot/graphql';

export enum IssueSuggestionReferenceType {
  ISSUE = 'ISSUE',
  PROJECT = 'PROJECT',
  WORKSPACE_MEMBER = 'WORKSPACE_MEMBER',
}

describeEnumType(IssueSuggestionReferenceType, {
  name: 'IssueSuggestionReferenceType',
  description: 'Issue suggestion reference type.',
  valuesMap: {
    ISSUE: { description: 'An issue cited as evidence.' },
    PROJECT: { description: 'A project cited as evidence.' },
    WORKSPACE_MEMBER: { description: 'A member cited as evidence.' },
  },
});
