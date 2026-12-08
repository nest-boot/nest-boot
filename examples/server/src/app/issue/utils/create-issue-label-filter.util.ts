import type { FilterQuery } from '@mikro-orm/core';
import { GraphQLBadUserInputError } from '@nest-boot/graphql';
import type { ReplacementFunctionFieldOptions } from '@nest-boot/graphql-connection';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import type { Issue } from '../entities/issue.entity.js';

type IssueLabelFilterBaseArgs = Parameters<
  NonNullable<
    ReplacementFunctionFieldOptions<
      Issue,
      'string',
      never,
      'label_id'
    >['replacement']
  >
>[0];

type IssueLabelFilterArgs = Omit<IssueLabelFilterBaseArgs, 'value'> & {
  value: IssueLabelFilterBaseArgs['value'] | (string | null)[];
};

/**
 * Translates `IssueFilter.label_id` comparisons into MikroORM `$some`/`$none` filters over `labelAssignments`.
 * @param args - Parsed comparison operator and operand value for `label_id`.
 * @returns A MikroORM filter condition for `Issue`.
 */
export function createIssueLabelFilter(
  args: IssueLabelFilterArgs,
): FilterQuery<Issue> {
  const { operator, value } = args;
  const assertUuidValue = (candidate: unknown): string | null => {
    if (candidate === null) {
      return null;
    }
    if (
      typeof candidate !== 'string' ||
      !uuidIdSchema.safeParse(candidate).success
    ) {
      throw new GraphQLBadUserInputError('Invalid label ID');
    }
    return candidate;
  };

  if (operator === '$eq') {
    const id = assertUuidValue(value);
    return id === null
      ? { labelAssignments: { $none: {} } }
      : { labelAssignments: { $some: { label: { id } } } };
  }

  if (operator === '$ne') {
    const id = assertUuidValue(value);
    return id === null
      ? { labelAssignments: { $some: {} } }
      : { labelAssignments: { $none: { label: { id } } } };
  }

  if (operator === '$in' || operator === '$nin') {
    if (!Array.isArray(value)) {
      throw new GraphQLBadUserInputError('Invalid label ID');
    }
    const ids: string[] = [];
    let hasNull = false;
    for (const item of value) {
      const id = assertUuidValue(item);
      if (id === null) {
        hasNull = true;
      } else {
        ids.push(id);
      }
    }
    const uniqueIds = [...new Set(ids)];

    if (operator === '$in') {
      if (!hasNull) {
        return {
          labelAssignments: { $some: { label: { id: { $in: uniqueIds } } } },
        };
      }
      if (uniqueIds.length === 0) {
        return { labelAssignments: { $none: {} } };
      }
      return {
        $or: [
          {
            labelAssignments: { $some: { label: { id: { $in: uniqueIds } } } },
          },
          { labelAssignments: { $none: {} } },
        ],
      };
    }

    if (!hasNull) {
      return {
        labelAssignments: { $none: { label: { id: { $in: uniqueIds } } } },
      };
    }
    if (uniqueIds.length === 0) {
      return { labelAssignments: { $some: {} } };
    }
    return {
      $and: [
        { labelAssignments: { $some: {} } },
        { labelAssignments: { $none: { label: { id: { $in: uniqueIds } } } } },
      ],
    };
  }

  throw new GraphQLBadUserInputError(
    `Unsupported label_id operator: ${operator}`,
  );
}
