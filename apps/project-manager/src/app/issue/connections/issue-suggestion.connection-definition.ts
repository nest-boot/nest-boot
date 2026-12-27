import { ConnectionBuilder } from '@nest-boot/graphql-connection';

import { IssueSuggestion } from '../entities/issue-suggestion.entity.js';

export const issueSuggestionConnectionDefinition = new ConnectionBuilder(
  IssueSuggestion,
)
  .addField({ field: 'score', type: 'number', sortable: true })
  .build();
