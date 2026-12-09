import {
  calendarDateSchema,
  GraphQLBadUserInputError,
} from '@nest-boot/graphql';

import { extractQueryFieldValues } from '@/app/common/utils/extract-query-field-values.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

const ISSUE_STATUS_TYPES = new Set<string>(Object.values(IssueStatusType));
const QUERY_VALIDATED_FIELDS = new Set<string>([
  'status_type',
  'number',
  'priority',
  'estimate',
  'due_date',
]);
const MIN_POSTGRES_INT4 = -2_147_483_648;
const MAX_POSTGRES_INT4 = 2_147_483_647;

/**
 * Validates calendar date, status type, and PostgreSQL int4 clauses in issue search.
 * @param query - Normalized `search-syntax` query string.
 */
export function assertValidIssueQueryClauses(query: string): void {
  const clauses = extractQueryFieldValues(query, QUERY_VALIDATED_FIELDS);
  for (const { field, value, quoted } of clauses) {
    if (field === 'status_type') {
      if ((quoted || value !== 'null') && !ISSUE_STATUS_TYPES.has(value)) {
        throw new GraphQLBadUserInputError('Invalid issue status type filter');
      }
      continue;
    }
    if (!quoted && value === 'null') {
      continue;
    }
    if (field === 'due_date') {
      if (!calendarDateSchema.safeParse(value).success) {
        throw new GraphQLBadUserInputError(
          'Due date filters must use YYYY-MM-DD',
        );
      }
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
