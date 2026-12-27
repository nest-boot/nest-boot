import { describeEnumType } from '@nest-boot/graphql';

export enum IssueSuggestionMode {
  DISABLED = 'DISABLED',
  SUGGEST = 'SUGGEST',
  AUTO_APPLY = 'AUTO_APPLY',
}

describeEnumType(IssueSuggestionMode, {
  name: 'IssueSuggestionMode',
  description: 'How a workspace handles one kind of triage suggestion.',
  valuesMap: {
    DISABLED: { description: 'Skip this type during review.' },
    SUGGEST: { description: 'Wait for a reviewer to accept or dismiss.' },
    AUTO_APPLY: { description: 'Apply eligible changes during review.' },
  },
});
