import { Field, ID, InputType, PartialType } from '@nest-boot/graphql';
import { ZodField, ZodPartialType } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { IssueCreateInput } from './issue-create.input.js';

@InputType({
  description:
    'The changes to apply to an existing active issue. Omit a field to keep its current value; pass null on nullable associations or attributes (`description`, `projectId`, `cycleId`, `parentId`, `assigneeId`, `dueDate`, `estimate`, `priority`) to clear them.',
})
export class IssueUpdateInput extends ZodPartialType(
  IssueCreateInput,
  PartialType,
) {
  @Field(() => [ID], {
    nullable: true,
    description:
      'Workspace issue label IDs to remove. Up to 100 labels can be assigned.',
  })
  @ZodField(uuidIdSchema.array().max(100).optional())
  labelIdsToRemove?: string[];
}
