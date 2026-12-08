import { GraphQLBadUserInputError } from '@nest-boot/graphql';

import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';
import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';

const WORKFLOW_STATE_TYPES = new Set<string>(Object.values(WorkflowStateType));
const QUERY_VALIDATED_FIELDS = new Set<string>([
  'state_type',
  'number',
  'priority',
  'estimate',
]);
const MIN_POSTGRES_INT4 = -2_147_483_648;
const MAX_POSTGRES_INT4 = 2_147_483_647;

/**
 * Validates `state_type` and PostgreSQL int4 query clauses in an issue search expression.
 * @param query - Normalized `search-syntax` query string.
 */
export function assertValidIssueQueryClauses(query: string): void {
  const clauses = extractQueryFieldValues(query, QUERY_VALIDATED_FIELDS);
  for (const { field, value, quoted } of clauses) {
    if (field === 'state_type') {
      if ((quoted || value !== 'null') && !WORKFLOW_STATE_TYPES.has(value)) {
        throw new GraphQLBadUserInputError(
          'Invalid workflow state type filter',
        );
      }
      continue;
    }
    if (!quoted && value === 'null') {
      continue;
    }
    const parsed = Number(value);
    if (
      !value.trim() ||
      !Number.isSafeInteger(parsed) ||
      parsed < MIN_POSTGRES_INT4 ||
      parsed > MAX_POSTGRES_INT4
    ) {
      throw new GraphQLBadUserInputError(
        `Integer filter out of range for ${field}`,
      );
    }
  }
}
