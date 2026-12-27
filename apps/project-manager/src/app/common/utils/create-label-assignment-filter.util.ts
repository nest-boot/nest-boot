import { GraphQLError } from 'graphql';

import { uuidIdSchema } from '../schemas/uuid-id.schema.js';

/**
 * Translates `label_id` and `label_group_id` comparisons into MikroORM `$some`/`$none` filters over `labels`.
 * @param args - Parsed comparison operator and operand value for `label_id`.
 * @param args.field - The public label filter field name.
 * @param args.operator - The comparison operator from the connection.
 * @param args.value - A UUID, null, or a list of those operands.
 * @returns A MikroORM filter condition over label assignments.
 */
export function createLabelAssignmentFilter({
  field,
  operator,
  value,
}: {
  field: string;
  operator: string;
  value: unknown;
}) {
  const grouped = field === 'label_group_id';
  const key = grouped ? 'parent' : 'id';
  const anyMatch = grouped ? { parent: { $ne: null } } : {};
  const assertUuidValue = (candidate: unknown): string | null => {
    if (candidate === null) {
      return null;
    }
    if (
      typeof candidate !== 'string' ||
      !uuidIdSchema.safeParse(candidate).success
    ) {
      throw new GraphQLError('Invalid label ID', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return candidate;
  };

  if (operator === '$eq') {
    const id = assertUuidValue(value);
    return id === null
      ? { labels: { $none: anyMatch } }
      : { labels: { $some: { [key]: id } } };
  }

  if (operator === '$ne') {
    const id = assertUuidValue(value);
    return id === null
      ? { labels: { $some: anyMatch } }
      : { labels: { $none: { [key]: id } } };
  }

  if (operator === '$in' || operator === '$nin') {
    if (!Array.isArray(value)) {
      throw new GraphQLError('Invalid label ID', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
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
          labels: { $some: { [key]: { $in: uniqueIds } } },
        };
      }
      if (uniqueIds.length === 0) {
        return { labels: { $none: anyMatch } };
      }
      return {
        $or: [
          {
            labels: { $some: { [key]: { $in: uniqueIds } } },
          },
          { labels: { $none: anyMatch } },
        ],
      };
    }

    if (!hasNull) {
      return {
        labels: { $none: { [key]: { $in: uniqueIds } } },
      };
    }
    if (uniqueIds.length === 0) {
      return { labels: { $some: anyMatch } };
    }
    return {
      $and: [
        { labels: { $some: anyMatch } },
        { labels: { $none: { [key]: { $in: uniqueIds } } } },
      ],
    };
  }

  throw new GraphQLError(`Unsupported ${field} operator: ${operator}`, {
    extensions: { code: 'BAD_USER_INPUT' },
  });
}
