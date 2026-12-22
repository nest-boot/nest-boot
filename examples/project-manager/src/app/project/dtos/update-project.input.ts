import { Field, ID, InputType, PartialType } from '@nest-boot/graphql';
import { ZodField, ZodPartialType } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

import { CreateProjectInput } from './create-project.input.js';

@InputType({
  description:
    'Updates an active project. Omitted fields stay unchanged. Clearing or changing the leader keeps the previous leader as a member unless explicitly removed.',
})
export class UpdateProjectInput extends ZodPartialType(
  CreateProjectInput,
  PartialType,
) {
  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- This list contains GraphQL IDs even though the field ends in a verb.
  @Field(() => [ID], {
    nullable: true,
    description:
      'Up to 100 workspace member IDs to remove. Cannot include the resulting leader or a member being added.',
  })
  @ZodField(uuidIdSchema.array().max(100).optional())
  memberIdsToRemove?: string[];

  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- This list contains GraphQL IDs even though the field ends in a verb.
  @Field(() => [ID], {
    nullable: true,
    description:
      'Workspace project label IDs to remove. Up to 100 labels can be assigned.',
  })
  @ZodField(uuidIdSchema.array().max(100).optional())
  labelIdsToRemove?: string[];
}
