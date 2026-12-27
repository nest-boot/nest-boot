import { describeEnumType } from '@nest-boot/graphql';

export enum IssueSuggestionStatus {
  ACTIVE = 'ACTIVE',
  ACCEPTED = 'ACCEPTED',
  DISMISSED = 'DISMISSED',
  STALE = 'STALE',
}

describeEnumType(IssueSuggestionStatus, {
  name: 'IssueSuggestionStatus',
  description: 'Issue suggestion status.',
  valuesMap: {
    ACTIVE: { description: 'Awaiting review.' },
    ACCEPTED: { description: 'Applied to the issue.' },
    DISMISSED: { description: 'Dismissed by a reviewer.' },
    STALE: { description: 'Superseded or no longer applicable.' },
  },
});
